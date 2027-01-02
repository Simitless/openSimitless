import { and, eq } from "drizzle-orm";
import {
  childCountOf,
  constraintsOf,
  type DataConstraint,
  dataSchema,
  type Issuing,
  issuingOf,
} from "@simitless/core";
import type { FieldError, PluginRegistry } from "@simitless/plugin-sdk";
import type { DataDb } from "../../db/routing";
import { resolveScopeZone } from "../requestZone";
import { entryTableFor } from "./entryTable";
import { matchesFilterTree } from "./evaluateFilter";
import { filterFieldIds } from "./filters";
import { issuedNumber } from "./issued";
import type { FieldRow } from "./validate";

/**
 * valFilt — the rules a *record* must satisfy, as opposed to the rules a
 * *value* must satisfy.
 *
 * A field's config can say "this must be an email"; nothing until now could say
 * "if Status is Closed, Closed Date must not be empty". That is the whole of
 * legacy's `appTypeDataConstraints`, and the reason it took this long is stated
 * in the roadmap's design note: a constraint validates a record on write, when
 * the record is not in the database yet, and the only filter machinery here
 * compiled to SQL. `evaluateFilter.ts` closes that, and `filterOps.ts` is why
 * the two readings of a filter can be trusted to agree.
 *
 * ## Why this is checked in the same breath as the field rules
 *
 * `validateEntryData` takes these as a required argument rather than offering
 * them. There are eleven write paths into a record — the API, the guest form,
 * the portal, a create link, an import, a connector sync, an inbound webhook, a
 * workflow, a collaborative cell edit — and a constraint that eight of them
 * enforce is not a constraint. Making it a parameter means the compiler asks
 * every one of them the question, including the next one somebody adds.
 */

const { types } = dataSchema;

/** What a write has to satisfy beyond its own field configs. */
export interface WriteRules {
  constraints: DataConstraint[];
  /**
   * The zone the rules are read in.
   *
   * The workspace's, never the writer's — deliberately, and for the reason
   * `resolveScopeZone` gives: a saved rule is the maker's, and letting the
   * request's own header decide where a day boundary falls would let a client
   * pick which rules apply to it.
   */
  zone: string;
  /**
   * The table's rule for issued records (B179). A record that is issued was
   * checked when it was, and what that rested on no longer changes. Worked out
   * again today, "no more than is left of the invoice" would be broken by the
   * very credit note it let through, and a note could not be added to it.
   */
  issuing?: Issuing | null;
}

/** No rules — for a write to something that is not a table (a page body). */
export const NO_RULES: WriteRules = { constraints: [], zone: "UTC" };

/**
 * Load a table's rules. One primary-key read, and skipped entirely for the
 * common case of a table with no constraints configured.
 */
export async function writeRulesOf(
  db: DataDb,
  workspaceId: string,
  typeId: string,
): Promise<WriteRules> {
  const [row] = await db
    .select({ config: types.config })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
    .limit(1);
  const constraints = constraintsOf(row?.config);
  if (constraints.length === 0) return NO_RULES;
  return {
    constraints,
    zone: await resolveScopeZone(workspaceId),
    issuing: issuingOf(row?.config),
  };
}

/** The wording a refused write carries when the maker wrote none of their own. */
function defaultMessage(constraint: DataConstraint): string {
  const named = constraint.name?.trim();
  if (named) return `"${named}" is not satisfied`;
  return constraint.when && constraint.when.conditions.length > 0
    ? "this record does not satisfy a rule on this table"
    : "this record does not satisfy a required rule";
}

/**
 * Which rules this record breaks.
 *
 * `data` is the WHOLE record — merged, prepared and computed — because a
 * cross-field rule is a statement about the record and not about the write. An
 * update that touches one cell can break a rule about another one, and a check
 * that only saw the patch would miss exactly that.
 */
export function constraintErrors(
  fields: FieldRow[],
  data: Record<string, unknown>,
  rules: WriteRules,
  registry: PluginRegistry,
): FieldError[] {
  const errors: FieldError[] = [];
  const { issuing } = rules;
  const issued = issuing && issuedNumber(issuing, data) !== null;
  for (const constraint of rules.constraints) {
    const settled =
      issued &&
      !filterFieldIds(constraint.must).some((id) => (issuing.open as string[]).includes(id));
    if (settled) continue;
    const applies =
      !constraint.when ||
      matchesFilterTree(fields, constraint.when, data, registry, rules.zone).matches;
    if (!applies) continue;
    if (matchesFilterTree(fields, constraint.must, data, registry, rules.zone).matches) continue;
    errors.push({
      // Attributed to the first field the *requirement* names, so the form
      // marks the cell the writer has to change rather than the one that made
      // the rule apply.
      fieldId: filterFieldIds(constraint.must)[0],
      message: constraint.message?.trim() || defaultMessage(constraint),
    });
  }
  return errors;
}

/**
 * Cardinality on a relation — legacy `appTypeObjectConstraints`.
 *
 * The two bounds are enforced at the two moments the count can change, and
 * they are not symmetrical:
 *
 * - **`max` on the create** that would exceed it. Straightforward.
 * - **`min` on the delete** that would drop below it — *not* on create, which
 *   is the tempting reading and is unimplementable: a record exists before its
 *   children do, so "an order needs at least one line" would refuse every
 *   order ever created. The delete is the only other moment where refusing
 *   means something, and it is the one that protects the invariant people
 *   actually want ("you cannot empty this out").
 *
 * A cascade is exempt on purpose. Deleting the parent takes its children with
 * it, and a rule about how many children a parent has says nothing about a
 * parent that is going away.
 */
export interface SubTable {
  id: string;
  name: string;
  config: unknown;
}

/** How many children `parentId` has in this sub-table. */
async function countChildren(
  db: DataDb,
  workspaceId: string,
  childTypeId: string,
  parentId: string,
): Promise<number> {
  const table = entryTableFor(childTypeId);
  const rows = await db
    .select({ id: table.id })
    .from(table)
    .where(and(eq(table.workspaceId, workspaceId), eq(table.parentId, parentId)));
  return rows.length;
}

const plural = (n: number): string => (n === 1 ? "record" : "records");

/** Why one more child cannot be added here, or null when there is room. */
export async function addChildRefusal(
  db: DataDb,
  workspaceId: string,
  child: SubTable,
  parentId: string,
): Promise<string | null> {
  const bounds = childCountOf(child.config);
  if (!bounds || bounds.max === undefined) return null;
  const count = await countChildren(db, workspaceId, child.id, parentId);
  return count >= bounds.max
    ? `"${child.name}" allows at most ${bounds.max} ${plural(bounds.max)} per parent`
    : null;
}

/**
 * Why these children cannot be removed, or null when every affected parent
 * stays above its floor.
 *
 * `removing` is keyed by parent id and counted, because a bulk delete can take
 * rows from several parents at once and each one has to be checked against its
 * own remaining count.
 */
export async function removeChildrenRefusal(
  db: DataDb,
  workspaceId: string,
  child: SubTable,
  removing: Map<string, number>,
): Promise<string | null> {
  const bounds = childCountOf(child.config);
  if (!bounds || bounds.min === undefined || removing.size === 0) return null;
  for (const [parentId, count] of removing) {
    const existing = await countChildren(db, workspaceId, child.id, parentId);
    if (existing - count < bounds.min)
      return `"${child.name}" requires at least ${bounds.min} ${plural(bounds.min)} per parent`;
  }
  return null;
}
