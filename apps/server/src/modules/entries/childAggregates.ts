import { and, eq, inArray, ne, sql, type SQL } from "drizzle-orm";
import { type ChildAggregate, childAggregatesOf, dataSchema, OBJECT_KIND } from "@simitless/core";
import type { FieldError, PluginRegistry } from "@simitless/plugin-sdk";
import type { DataDb } from "../../db/routing";
import { resolveScopeZone } from "../requestZone";
import { entryTableFor } from "./entryTable";
import { matchesFilterTree } from "./evaluateFilter";
import { fromStorage, storageKeyOf } from "./storageEncoding";
import type { DataTx } from "./unique";
import type { FieldRow } from "./validate";
import { numericExpr } from "./valueExpr";

/**
 * Aggregate rules — the invariant a GROUP of children must satisfy, where
 * `constraints.ts` is about one record at a time.
 *
 * The canonical case is double-entry: "the debits of this journal entry's
 * lines equal its credits". That invariant is necessarily false *while the
 * entry is being typed in*, which shapes everything here:
 *
 * - a rule may carry `when`, a filter on the PARENT record, so the maker can
 *   say "enforced once Status is posted" — free while drafting, checked at
 *   the moment of posting, and protected ever after;
 * - the check runs at THREE moments, because the group can change at three:
 *   a child is written, a child is deleted, or the parent itself moves into
 *   (or is created inside) the guarded state;
 * - a cascade delete of the parent is exempt, for `constraints.ts`'s reason:
 *   a rule about a parent's children says nothing about a parent that is
 *   going away.
 *
 * ## Atomicity
 *
 * Two concurrent line inserts can each leave the group balanced *by its own
 * reading* and unbalanced together. The callers that write inside a
 * transaction therefore pass the `tx`, and this module takes a
 * transaction-scoped advisory lock keyed on (childTypeId, parentId) BEFORE
 * summing — the `unique.ts` pattern, one group at a time instead of one value
 * at a time. Callers without a transaction get the same check best-effort,
 * which is the same honesty `uniqueConstraintErrors` offers them.
 *
 * ## Exactness
 *
 * Both sums happen in Postgres `numeric`, and the pending write's own value
 * joins the sum as a numeric literal rather than being added in JS — money
 * must not pick up binary-float dust on the way to an equality check. The
 * final comparison parses the two decimal strings into JS numbers, which is
 * exact for anything shaped like money (the sums would have to disagree by
 * less than one part in 2^53 to fool it).
 */

const { types } = dataSchema;

/** Everything needed to evaluate one sub-table's aggregate rules. */
export interface AggregateScope {
  childTypeId: string;
  childName: string;
  rules: ChildAggregate[];
  childFields: FieldRow[];
  parentTypeId: string;
  parentFields: FieldRow[];
  zone: string;
}

async function fieldRowsOf(
  db: DataDb | DataTx,
  workspaceId: string,
  typeId: string,
): Promise<FieldRow[]> {
  return db
    .select({
      id: types.id,
      kind: types.kind,
      name: types.name,
      config: types.config,
      storageKey: types.storageKey,
    })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.parentId, typeId)));
}

/**
 * The scope for writes to a SUB-TABLE row, or null when the table has no
 * aggregate rules — the common case, decided by one primary-key read.
 */
export async function childAggregateScopeOf(
  db: DataDb | DataTx,
  workspaceId: string,
  childTypeId: string,
): Promise<AggregateScope | null> {
  const [row] = await db
    .select({ name: types.name, config: types.config, parentId: types.parentId })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.id, childTypeId)))
    .limit(1);
  const rules = childAggregatesOf(row?.config);
  if (!row || rules.length === 0 || !row.parentId) return null;
  const [childFields, parentFields] = await Promise.all([
    fieldRowsOf(db, workspaceId, childTypeId),
    fieldRowsOf(db, workspaceId, row.parentId),
  ]);
  return {
    childTypeId,
    childName: row.name,
    rules,
    childFields,
    parentTypeId: row.parentId,
    parentFields,
    zone: await resolveScopeZone(workspaceId),
  };
}

/**
 * The scopes for writes to a PARENT record: every sub-table directly under it
 * that carries rules. Empty for the overwhelmingly common table.
 */
export async function parentAggregateScopesOf(
  db: DataDb | DataTx,
  workspaceId: string,
  parentTypeId: string,
): Promise<AggregateScope[]> {
  const children = await db
    .select({ id: types.id, name: types.name, config: types.config })
    .from(types)
    .where(
      and(
        eq(types.workspaceId, workspaceId),
        eq(types.parentId, parentTypeId),
        eq(types.kind, OBJECT_KIND),
      ),
    );
  const withRules = children
    .map((child) => ({ ...child, rules: childAggregatesOf(child.config) }))
    .filter((child) => child.rules.length > 0);
  if (withRules.length === 0) return [];

  const parentFields = await fieldRowsOf(db, workspaceId, parentTypeId);
  const zone = await resolveScopeZone(workspaceId);
  return Promise.all(
    withRules.map(async (child) => ({
      childTypeId: child.id,
      childName: child.name,
      rules: child.rules,
      childFields: await fieldRowsOf(db, workspaceId, child.id),
      parentTypeId,
      parentFields,
      zone,
    })),
  );
}

const fieldOf = (fields: FieldRow[], id: string): FieldRow | undefined =>
  fields.find((field) => field.id === id);

const OP_WORDING: Record<ChildAggregate["op"], string> = {
  eq: "must equal",
  lte: "must not exceed",
  gte: "must be at least",
};

/**
 * The refusal a broken rule produces, or null when the sums satisfy it.
 *
 * Pure, so the wording — the part a bookkeeper actually reads at the moment
 * of posting — is unit-testable without a database. Sums arrive as the
 * decimal strings Postgres produced.
 */
export function aggregateRefusal(
  rule: ChildAggregate,
  names: { sumField: string; against: string; childName: string },
  leftSum: string,
  rightSum: string,
): string | null {
  const left = Number(leftSum);
  const right = Number(rightSum);
  const holds =
    rule.op === "eq" ? left === right : rule.op === "lte" ? left <= right : left >= right;
  if (holds) return null;
  const custom = rule.message?.trim();
  if (custom) return custom;
  const named = rule.name?.trim();
  const wording = `sum of "${names.sumField}" (${leftSum}) ${OP_WORDING[rule.op]} ${names.against} (${rightSum}) across "${names.childName}"`;
  return named ? `"${named}": ${wording}` : wording;
}

/** How a pending write changes the group a rule sums over. */
export interface GroupChange {
  /** Row being written; excluded from the stored sum (its new value joins instead). */
  excludeEntryId?: string;
  /** The written row's full merged data — absent for deletes. */
  pendingData?: Record<string, unknown>;
  /** Rows being deleted; excluded from the stored sum. */
  removeEntryIds?: string[];
  /**
   * Pre-summed pending contributions per field, as decimal strings — the
   * import path's shape, where a whole batch of rows joins one group at once.
   * Takes precedence over `pendingData` for the fields it names.
   */
  pendingSums?: Record<string, string>;
}

/** The pending write's own contribution to a summed field, as a SQL literal. */
function pendingLiteral(pendingData: Record<string, unknown> | undefined, fieldId: string) {
  const value = Number(pendingData?.[fieldId]);
  // A non-numeric value in a numeric field was already refused by field
  // validation; anything else non-numeric (empty, a text field) sums as 0,
  // exactly as the SQL side's guarded cast treats stored junk.
  return Number.isFinite(value) ? String(value) : "0";
}

/**
 * Evaluate one scope's rules for one parent's group. MUST run inside the
 * write's own `tx` to be race-free (the advisory lock serialises concurrent
 * writers of the same group); a plain `db` gives the best-effort reading.
 */
async function groupErrors(
  db: DataDb | DataTx,
  workspaceId: string,
  scope: AggregateScope,
  parentId: string,
  parentData: Record<string, unknown>,
  change: GroupChange,
  registry: PluginRegistry,
): Promise<FieldError[]> {
  const active = scope.rules.filter(
    (rule) =>
      !rule.when ||
      matchesFilterTree(scope.parentFields, rule.when, parentData, registry, scope.zone).matches,
  );
  if (active.length === 0) return [];

  // One group, one writer at a time — otherwise two concurrent line inserts
  // each read a balanced group and commit an unbalanced one.
  const lockKey = `agg:${scope.childTypeId}:${parentId}`;
  await db.execute(sql`select pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`);

  const table = entryTableFor(scope.childTypeId);
  const errors: FieldError[] = [];
  for (const rule of active) {
    const sumField = fieldOf(scope.childFields, rule.sumFieldId);
    if (!sumField) continue; // the field the rule names was deleted — rule is inert

    const conditions = [eq(table.workspaceId, workspaceId), eq(table.parentId, parentId)];
    if (change.excludeEntryId) conditions.push(ne(table.id, change.excludeEntryId));
    if (change.removeEntryIds?.length)
      conditions.push(sql`not ${inArray(table.id, change.removeEntryIds)}`);

    const pendingOf = (fieldId: string) =>
      change.pendingSums?.[fieldId] ?? pendingLiteral(change.pendingData, fieldId);
    const leftExpr = sql`coalesce(sum(${numericExpr(storageKeyOf(sumField))}), 0) + ${pendingOf(rule.sumFieldId)}::numeric`;

    let rightExpr: SQL;
    let againstName: string;
    if (rule.against.kind === "sum") {
      const againstField = fieldOf(scope.childFields, rule.against.fieldId);
      if (!againstField) continue;
      rightExpr = sql`coalesce(sum(${numericExpr(storageKeyOf(againstField))}), 0) + ${pendingOf(rule.against.fieldId)}::numeric`;
      againstName = `sum of "${againstField.name}"`;
    } else if (rule.against.kind === "const") {
      rightExpr = sql`${String(rule.against.value)}::numeric`;
      againstName = String(rule.against.value);
    } else {
      const parentField = fieldOf(scope.parentFields, rule.against.fieldId);
      if (!parentField) continue;
      const value = Number(parentData[rule.against.fieldId]);
      rightExpr = sql`${Number.isFinite(value) ? String(value) : "0"}::numeric`;
      againstName = `"${parentField.name}"`;
    }

    const [sums] = (await db
      .select({
        left: sql<string>`(${leftExpr})::text`,
        right: sql<string>`(${rightExpr})::text`,
      })
      .from(table)
      .where(and(...conditions))) as { left: string; right: string }[];
    if (!sums) continue;

    const refusal = aggregateRefusal(
      rule,
      { sumField: sumField.name, against: againstName, childName: scope.childName },
      sums.left,
      sums.right,
    );
    if (refusal) errors.push({ fieldId: rule.sumFieldId, message: refusal });
  }
  return errors;
}

/** Load one parent record's data, decoded to field ids. */
async function parentDataOf(
  db: DataDb | DataTx,
  workspaceId: string,
  scope: AggregateScope,
  parentId: string,
): Promise<Record<string, unknown> | null> {
  const table = entryTableFor(scope.parentTypeId);
  const [row] = await db
    .select({ data: table.data })
    .from(table)
    .where(and(eq(table.workspaceId, workspaceId), eq(table.id, parentId)))
    .limit(1);
  return row ? fromStorage(scope.parentFields, row.data) : null;
}

/** What `aggregateRuleErrors` needs to know about the write it is guarding. */
export interface EntryWrite {
  typeId: string;
  /** null on create. */
  entryId: string | null;
  /** The row's parent record — null for a top-level table's rows. */
  parentId: string | null;
  /** The FULL merged record data (same contract as `constraintErrors`). */
  data: Record<string, unknown>;
}

/**
 * Every aggregate refusal this write earns, in both of the roles one write
 * can play:
 *
 * - as a CHILD, it changes a group's sums — checked against its own
 *   sub-table's rules whenever the parent currently matches `when`;
 * - as a PARENT, it may move INTO `when` (posting) — checked against every
 *   ruled sub-table under it, including on create, where an empty group must
 *   already satisfy the rules it is born under.
 *
 * Call it after `validateEntryData`, inside the write's transaction where
 * there is one. Tables with no rules anywhere near them pay one indexed read.
 */
export async function aggregateRuleErrors(
  db: DataDb | DataTx,
  workspaceId: string,
  write: EntryWrite,
  registry: PluginRegistry,
): Promise<FieldError[]> {
  const errors: FieldError[] = [];

  if (write.parentId) {
    const scope = await childAggregateScopeOf(db, workspaceId, write.typeId);
    if (scope) {
      const parentData = await parentDataOf(db, workspaceId, scope, write.parentId);
      if (parentData) {
        errors.push(
          ...(await groupErrors(
            db,
            workspaceId,
            scope,
            write.parentId,
            parentData,
            {
              excludeEntryId: write.entryId ?? undefined,
              pendingData: write.data,
            },
            registry,
          )),
        );
      }
    }
  }

  const parentScopes = await parentAggregateScopesOf(db, workspaceId, write.typeId);
  for (const scope of parentScopes) {
    if (write.entryId) {
      errors.push(
        ...(await groupErrors(db, workspaceId, scope, write.entryId, write.data, {}, registry)),
      );
    } else {
      // A brand-new parent has no children; its sums are exactly the pending
      // literals (0). Evaluated through the same path so `eq` against a
      // parent field refuses creating a record already "posted" at a nonzero
      // total with nothing underneath it.
      errors.push(
        ...(await groupErrors(
          db,
          workspaceId,
          scope,
          // No row can carry this id, so the SQL sums an empty group.
          "rec_none",
          write.data,
          {},
          registry,
        )),
      );
    }
  }

  return errors;
}

/**
 * The refusal deleting these children would earn, or null. `removing` is
 * keyed by parent id, `removeChildrenRefusal`'s shape, because a bulk delete
 * can take lines from several groups and each group balances alone. Cascades
 * are exempt at the call site, like cardinality's.
 */
export async function deleteAggregateErrors(
  db: DataDb | DataTx,
  workspaceId: string,
  childTypeId: string,
  removing: Map<string, string[]>,
  registry: PluginRegistry,
): Promise<string | null> {
  if (removing.size === 0) return null;
  const scope = await childAggregateScopeOf(db, workspaceId, childTypeId);
  if (!scope) return null;
  for (const [parentId, entryIds] of removing) {
    const parentData = await parentDataOf(db, workspaceId, scope, parentId);
    if (!parentData) continue; // parent already gone — a cascade in progress
    const errors = await groupErrors(
      db,
      workspaceId,
      scope,
      parentId,
      parentData,
      {
        removeEntryIds: entryIds,
      },
      registry,
    );
    if (errors.length > 0) return errors[0]?.message ?? null;
  }
  return null;
}

/**
 * The refusal importing a batch of child rows would earn, or null. `groups`
 * is keyed by parent id, each value the pending rows joining that group —
 * checked once per group, because a group invariant is not attributable to
 * any single row of the batch.
 *
 * The batch's own contribution is summed in JS (a batch is not in the
 * database to sum). Exact for anything shaped like money; a pathological
 * import mixing 15-decimal values could in principle drift within 1e-9,
 * which is noted rather than defended against.
 */
export async function batchAggregateErrors(
  db: DataDb | DataTx,
  workspaceId: string,
  childTypeId: string,
  groups: Map<string, Record<string, unknown>[]>,
  registry: PluginRegistry,
): Promise<string | null> {
  if (groups.size === 0) return null;
  const scope = await childAggregateScopeOf(db, workspaceId, childTypeId);
  if (!scope) return null;

  const summedFieldIds = new Set<string>();
  for (const rule of scope.rules) {
    summedFieldIds.add(rule.sumFieldId);
    if (rule.against.kind === "sum") summedFieldIds.add(rule.against.fieldId);
  }

  for (const [parentId, rows] of groups) {
    const parentData = await parentDataOf(db, workspaceId, scope, parentId);
    if (!parentData) continue;
    const pendingSums: Record<string, string> = {};
    for (const fieldId of summedFieldIds) {
      let total = 0;
      for (const row of rows) {
        const value = Number(row[fieldId]);
        if (Number.isFinite(value)) total += value;
      }
      pendingSums[fieldId] = String(total);
    }
    const errors = await groupErrors(
      db,
      workspaceId,
      scope,
      parentId,
      parentData,
      { pendingSums },
      registry,
    );
    if (errors.length > 0) return errors[0]?.message ?? null;
  }
  return null;
}
