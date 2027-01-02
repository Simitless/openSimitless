import { and, eq } from "drizzle-orm";
import { dataSchema, type PeriodLock, periodLockOf, type StoredData } from "@simitless/core";
import type { FieldError } from "@simitless/plugin-sdk";
import { instantToWall, parseStoredInstant } from "@simitless/plugin-sdk";
import type { DataDb } from "../../db/routing";
import { resolveScopeZone } from "../requestZone";
import { entryTableFor } from "./entryTable";
import { zoneForField } from "./filterOps";
import { issuedDeleteRefusal, issuedErrors, issuedParentRefusal } from "./issued";
import { fromStorage } from "./storageEncoding";
import type { DataTx } from "./unique";
import type { FieldRow } from "./validate";

/**
 * Period locking — "entries dated on or before March 31 are settled".
 *
 * M41's app lock is all-or-nothing; accounting closes MONTHS. A table's
 * `periodLock` names a date field and a closing day, and then three things
 * are refused, each for a distinct reason:
 *
 * - **editing or deleting a record dated in the closed period** — the ledger
 *   is settled;
 * - **dating a record INTO the closed period** — a create, or an edit moving
 *   the date back — because a backdated row rewrites a total somebody has
 *   already reported. The STORED date decides whether a record is frozen
 *   (otherwise moving the date forward would be the one edit that unfreezes
 *   it, which is exactly the edit the lock exists to stop);
 * - **any write to a sub-table row whose PARENT is dated in the closed
 *   period** — a journal entry's lines settle with the entry. Same shape as
 *   `childAggregates`' parent guard, and the same reason the parent record
 *   is loaded rather than trusted.
 *
 * Days are read in the WORKSPACE zone (`resolveScopeZone`'s reasoning): where
 * the month ends is the maker's clock, not each writer's request header. A
 * field pinned to a zone is read in its pin instead, as a filter on it is.
 * Cascade deletes are exempt like every other group rule — and a frozen
 * parent cannot be deleted in the first place, so a cascade never reaches
 * frozen lines through an open door.
 *
 * A record with no parseable date is in no period and is never frozen —
 * consistent with how filters read unparseable values (NULL, matching
 * nothing). The lock is about settled books, not about forcing dates.
 */

const { types } = dataSchema;

const DATE_KINDS = new Set(["date", "datetime"]);

/**
 * The day (YYYY-MM-DD) a record's period field names, or null.
 *
 * A date & time is read in the field's pinned zone when it has one, and in
 * `zone` (the workspace's) otherwise: `zoneForField`, the rule a filter on the
 * same column already follows (#401). A column pinned to Tokyo means Tokyo for
 * everybody, so a posting at 01:00 on 1 April there is in April, and the lock
 * used to call it March because the workspace is in Vancouver. The record
 * then looked open to every filter and frozen to every write.
 */
export function dayOf(field: FieldRow | undefined, value: unknown, zone: string): string | null {
  if (!field || !DATE_KINDS.has(field.kind)) return null;
  if (typeof value !== "string" || value.length < 10) return null;
  if (field.kind === "date") {
    return /^\d{4}-\d{2}-\d{2}$/.test(value.slice(0, 10)) ? value.slice(0, 10) : null;
  }
  const own = zoneForField(field, zone);
  const instant = parseStoredInstant(value, own);
  return instant ? instantToWall(instant, own).slice(0, 10) : null;
}

/**
 * The refusal wording, pure and unit-testable. `storedDay` is where the
 * record IS; `incomingDay` is where the write would put it.
 */
export function periodRefusal(
  lock: PeriodLock,
  tableName: string,
  days: { storedDay?: string | null; incomingDay?: string | null; childOfDay?: string | null },
): string | null {
  if (days.childOfDay && days.childOfDay <= lock.until)
    return `"${tableName}" is closed through ${lock.until} — this row belongs to a record dated ${days.childOfDay}`;
  if (days.storedDay && days.storedDay <= lock.until)
    return `"${tableName}" is closed through ${lock.until} — this record is dated ${days.storedDay}`;
  if (days.incomingDay && days.incomingDay <= lock.until)
    return `"${tableName}" is closed through ${lock.until} — cannot date a record into the closed period`;
  return null;
}

interface LockScope {
  lock: PeriodLock;
  tableName: string;
  fields: FieldRow[];
  zone: string;
}

/** One PK read; null for the overwhelmingly common unlocked table. */
async function lockScopeOf(
  db: DataDb | DataTx,
  workspaceId: string,
  typeId: string,
): Promise<LockScope | null> {
  const [row] = await db
    .select({ name: types.name, config: types.config })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
    .limit(1);
  const lock = periodLockOf(row?.config);
  if (!row || !lock) return null;
  const fields = (await db
    .select({
      id: types.id,
      kind: types.kind,
      name: types.name,
      config: types.config,
      storageKey: types.storageKey,
    })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.parentId, typeId)))) as FieldRow[];
  return { lock, tableName: row.name, fields, zone: await resolveScopeZone(workspaceId) };
}

/** The parent table's lock scope for a sub-table's rows, or null. */
async function parentLockScopeOf(
  db: DataDb | DataTx,
  workspaceId: string,
  childTypeId: string,
): Promise<{ scope: LockScope; parentTypeId: string } | null> {
  const [child] = await db
    .select({ parentId: types.parentId })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.id, childTypeId)))
    .limit(1);
  if (!child?.parentId) return null;
  const scope = await lockScopeOf(db, workspaceId, child.parentId);
  return scope ? { scope, parentTypeId: child.parentId } : null;
}

/** The frozen day of one parent record, or null when it is not frozen. */
async function frozenParentDay(
  db: DataDb | DataTx,
  workspaceId: string,
  scope: LockScope,
  parentTypeId: string,
  parentId: string,
): Promise<string | null> {
  const table = entryTableFor(parentTypeId);
  const [row] = await db
    .select({ data: table.data })
    .from(table)
    .where(and(eq(table.workspaceId, workspaceId), eq(table.id, parentId)))
    .limit(1);
  if (!row) return null;
  const data = fromStorage(scope.fields, row.data);
  const day = dayOf(
    scope.fields.find((field) => field.id === scope.lock.fieldId),
    data[scope.lock.fieldId],
    scope.zone,
  );
  return day && day <= scope.lock.until ? day : null;
}

/**
 * What the check needs to know about a create/update.
 *
 * The three below also ask whether the record is *issued* (B179, `issued.ts`):
 * the other way one is settled, and the same paths have to be told. For an
 * issued record `periodLockErrors` puts its computed fields back in `data`.
 */
export interface PeriodWrite {
  typeId: string;
  /** null on create. */
  entryId: string | null;
  parentId: string | null;
  /** The record as the write would leave it (merged). */
  data: Record<string, unknown>;
  /** The record as stored, decoded — pass it wherever the site has it. */
  storedData?: Record<string, unknown>;
  /** B179 — this write issues the record. */
  issuing?: boolean;
  /** B179 — this write changes its translations. */
  translates?: boolean;
}

/** Every period refusal a create/update earns. Call beside the record rules. */
export async function periodLockErrors(
  db: DataDb | DataTx,
  workspaceId: string,
  write: PeriodWrite,
): Promise<FieldError[]> {
  const errors: FieldError[] = await issuedErrors(db, workspaceId, write);

  const own = await lockScopeOf(db, workspaceId, write.typeId);
  if (own) {
    const field = own.fields.find((candidate) => candidate.id === own.lock.fieldId);
    const refusal = periodRefusal(own.lock, own.tableName, {
      storedDay: write.storedData
        ? dayOf(field, write.storedData[own.lock.fieldId], own.zone)
        : null,
      incomingDay: dayOf(field, write.data[own.lock.fieldId], own.zone),
    });
    if (refusal) errors.push({ fieldId: own.lock.fieldId, message: refusal });
  }

  if (write.parentId) {
    const parent = await parentLockScopeOf(db, workspaceId, write.typeId);
    if (parent) {
      const day = await frozenParentDay(
        db,
        workspaceId,
        parent.scope,
        parent.parentTypeId,
        write.parentId,
      );
      const refusal = day
        ? periodRefusal(parent.scope.lock, parent.scope.tableName, { childOfDay: day })
        : null;
      if (refusal) errors.push({ message: refusal });
    }
  }

  return errors;
}

/**
 * The refusal deleting these rows would earn, or null. Direct deletes only —
 * the call sites exempt cascades, and a frozen parent cannot be deleted, so
 * a cascade never reaches frozen lines through an open door.
 */
export async function periodDeleteRefusal(
  db: DataDb | DataTx,
  workspaceId: string,
  typeId: string,
  rows: { data: StoredData; parentId: string | null }[],
): Promise<string | null> {
  if (rows.length === 0) return null;
  const issued = await issuedDeleteRefusal(db, workspaceId, typeId, rows);
  if (issued) return issued;

  const own = await lockScopeOf(db, workspaceId, typeId);
  if (own) {
    const field = own.fields.find((candidate) => candidate.id === own.lock.fieldId);
    for (const row of rows) {
      const day = dayOf(field, fromStorage(own.fields, row.data)[own.lock.fieldId], own.zone);
      const refusal = periodRefusal(own.lock, own.tableName, { storedDay: day });
      if (refusal) return refusal;
    }
  }

  const parent = await parentLockScopeOf(db, workspaceId, typeId);
  if (parent) {
    // One lookup per distinct parent, not per row.
    const parentIds = [...new Set(rows.map((row) => row.parentId).filter(Boolean))] as string[];
    for (const parentId of parentIds) {
      const day = await frozenParentDay(
        db,
        workspaceId,
        parent.scope,
        parent.parentTypeId,
        parentId,
      );
      if (day) return periodRefusal(parent.scope.lock, parent.scope.tableName, { childOfDay: day });
    }
  }

  return null;
}

/**
 * The refusal importing these decoded rows would earn, or null — the batch
 * shape, loading each lock scope once rather than once per row.
 */
export async function periodImportRefusal(
  db: DataDb | DataTx,
  workspaceId: string,
  typeId: string,
  rows: { data: Record<string, unknown>; parentId: string | null }[],
): Promise<string | null> {
  if (rows.length === 0) return null;
  // Rows that bring a number are let in: a file is how the invoices of the
  // software before this one arrive, and the series goes on from them.
  const issued = await issuedParentRefusal(
    db,
    workspaceId,
    typeId,
    rows.map((row) => row.parentId),
  );
  if (issued) return issued;

  const own = await lockScopeOf(db, workspaceId, typeId);
  if (own) {
    const field = own.fields.find((candidate) => candidate.id === own.lock.fieldId);
    for (const row of rows) {
      const refusal = periodRefusal(own.lock, own.tableName, {
        incomingDay: dayOf(field, row.data[own.lock.fieldId], own.zone),
      });
      if (refusal) return refusal;
    }
  }

  const parent = await parentLockScopeOf(db, workspaceId, typeId);
  if (parent) {
    const parentIds = [...new Set(rows.map((row) => row.parentId).filter(Boolean))] as string[];
    for (const parentId of parentIds) {
      const day = await frozenParentDay(
        db,
        workspaceId,
        parent.scope,
        parent.parentTypeId,
        parentId,
      );
      if (day) return periodRefusal(parent.scope.lock, parent.scope.tableName, { childOfDay: day });
    }
  }
  return null;
}
