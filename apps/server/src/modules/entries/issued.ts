import { isDeepStrictEqual } from "node:util";
import { dataSchema, type Issuing, issuingOf, type StoredData } from "@simitless/core";
import type { FieldError } from "@simitless/plugin-sdk";
import { and, desc, eq, inArray, isNotNull, like, sql } from "drizzle-orm";
import type { DataDb } from "../../db/routing";
import { entryTableFor } from "./entryTable";
import { fromStorage, storageKeyOf } from "./storageEncoding";
import type { DataTx } from "./unique";
import type { FieldRow } from "./validate";
import { keyLiteral } from "./valueExpr";

/**
 * B179 — records that are issued, and what may still happen to one.
 *
 * A record that has its number is issued. From then on only the fields its
 * table leaves open may change, it cannot be deleted, and the rows of its
 * sub-tables are as fixed as it is. What was wrong is corrected by another
 * record (a credit note), which is how whoever received the first one learns
 * of it.
 *
 * The refusals are asked for by `periodLock.ts` and not by each route: every
 * path that writes a record already calls it, and a test says so.
 *
 * ## What a formula is then
 *
 * A computed field that is not open is a copy, taken when the record was
 * issued: the customer's address as it was that day, the total as it was
 * printed. So working a record out again leaves it alone (`keepIssued`).
 *
 * ## Numbers
 *
 * The next number is one more than the highest in its series, read under a
 * lock in the transaction that writes it. A counter beside the table, as
 * `sequence.ts` keeps, leaves a gap when the write after it fails; here there
 * is nothing to hand back. Nor is a number given twice, since a record that
 * has one cannot be deleted.
 */

const { types } = dataSchema;
type Db = DataDb | DataTx;

/** The number a record was issued under, or null when it has not been. */
export function issuedNumber(issuing: Issuing, data: Record<string, unknown>): string | null {
  const number = data[issuing.numberFieldId];
  return typeof number === "string" && number !== "" ? number : null;
}

/** "F{year}-" on 2027-03-09 → "F2027-". */
export function seriesOf(issuing: Issuing, day: string): string {
  return issuing.prefix.replaceAll("{year}", day.slice(0, 4));
}

/** One after `last`, the highest there is in the series. */
export function nextNumber(issuing: Issuing, series: string, last: number | null): string {
  const value = last === null ? issuing.start : last + 1;
  return `${series}${String(value).padStart(issuing.pad, "0")}`;
}

/** The fields of an issued record that differ, except the ones left open. */
export function changedWhenIssued(
  issuing: Issuing,
  stored: Record<string, unknown>,
  data: Record<string, unknown>,
): string[] {
  const open = new Set<string>(issuing.open);
  return [...new Set([...Object.keys(stored), ...Object.keys(data)])].filter(
    (id) => !open.has(id) && !isDeepStrictEqual(stored[id] ?? null, data[id] ?? null),
  );
}

/** A record worked out again, with what it was issued with put back. */
export function keepIssued(
  issuing: Issuing | null,
  stored: Record<string, unknown>,
  recomputed: Record<string, unknown>,
): Record<string, unknown> {
  if (!issuing || issuedNumber(issuing, stored) === null) return recomputed;
  const kept = { ...recomputed };
  for (const id of changedWhenIssued(issuing, stored, recomputed)) {
    if (stored[id] === undefined) delete kept[id];
    else kept[id] = stored[id];
  }
  return kept;
}

interface TableRule {
  id: string;
  name: string;
  parentId: string | null;
  issuing: Issuing | null;
}

async function ruleOf(db: Db, workspaceId: string, typeId: string): Promise<TableRule | null> {
  const [row] = await db
    .select({ name: types.name, parentId: types.parentId, config: types.config })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
    .limit(1);
  return row
    ? { id: typeId, name: row.name, parentId: row.parentId, issuing: issuingOf(row.config) }
    : null;
}

export async function issuingOfTable(
  db: Db,
  workspaceId: string,
  typeId: string,
): Promise<Issuing | null> {
  return (await ruleOf(db, workspaceId, typeId))?.issuing ?? null;
}

async function fieldsOf(db: Db, workspaceId: string, typeId: string): Promise<FieldRow[]> {
  return (await db
    .select({
      id: types.id,
      kind: types.kind,
      name: types.name,
      config: types.config,
      storageKey: types.storageKey,
    })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.parentId, typeId)))) as FieldRow[];
}

/** Of these records, or of all of the table's, one that is issued: its number. */
export async function issuedAmong(
  db: Db,
  workspaceId: string,
  typeId: string,
  issuing: Issuing,
  ids?: string[],
): Promise<string | null> {
  if (ids?.length === 0) return null;
  const field = (await fieldsOf(db, workspaceId, typeId)).find(
    (candidate) => candidate.id === issuing.numberFieldId,
  );
  if (!field) return null;
  const table = entryTableFor(typeId);
  const number = sql<string>`${table.data}->>${keyLiteral(storageKeyOf(field))}`;
  const [row] = await db
    .select({ number })
    .from(table)
    .where(
      and(
        eq(table.workspaceId, workspaceId),
        ids ? inArray(table.id, ids) : undefined,
        sql`${number} <> ''`,
      ),
    )
    .limit(1)
    // A row being issued now is waited for, and a row read here stays as it
    // was read until this transaction is over.
    .for("share");
  return row?.number ?? null;
}

const belongsTo = (number: string) =>
  `this row belongs to ${number}, which is issued and can no longer change`;

/** The refusal for rows whose parent is issued, whatever is being done to them. */
export async function issuedParentRefusal(
  db: Db,
  workspaceId: string,
  typeId: string,
  parentIds: (string | null)[],
): Promise<string | null> {
  const ids = [...new Set(parentIds.filter((id) => id !== null))];
  if (ids.length === 0) return null;
  const own = await ruleOf(db, workspaceId, typeId);
  if (!own?.parentId) return null;
  const issuing = await issuingOfTable(db, workspaceId, own.parentId);
  const number = issuing ? await issuedAmong(db, workspaceId, own.parentId, issuing, ids) : null;
  return number ? belongsTo(number) : null;
}

/**
 * What a create or an update is refused for.
 *
 * It also puts the computed fields of an issued record back in `data`, which
 * is what the caller goes on to store: a customer who has moved since must not
 * make it impossible to note that the invoice was paid.
 */
export async function issuedErrors(
  db: Db,
  workspaceId: string,
  write: {
    typeId: string;
    parentId: string | null;
    data: Record<string, unknown>;
    storedData?: Record<string, unknown>;
    /** This write is the issuing itself (`issue.ts`). */
    issuing?: boolean;
    /** It changes the record's translations too. */
    translates?: boolean;
  },
): Promise<FieldError[]> {
  const errors: FieldError[] = [];
  const own = await ruleOf(db, workspaceId, write.typeId);
  if (own?.issuing) {
    const { issuing } = own;
    const number = write.storedData ? issuedNumber(issuing, write.storedData) : null;
    if (write.storedData && number !== null) {
      const fields = await fieldsOf(db, workspaceId, write.typeId);
      if (write.translates)
        errors.push({ message: `${number} is issued and cannot be translated` });
      for (const id of changedWhenIssued(issuing, write.storedData, write.data)) {
        const field = fields.find((candidate) => candidate.id === id);
        if (field?.kind === "calculation") {
          if (write.storedData[id] === undefined) delete write.data[id];
          else write.data[id] = write.storedData[id];
        } else
          errors.push({
            fieldId: id,
            message: `${number} is issued: "${field?.name ?? id}" can no longer change`,
          });
      }
    } else if (!write.issuing && issuedNumber(issuing, write.data) !== null)
      errors.push({
        fieldId: issuing.numberFieldId,
        message: `a number in "${own.name}" is given when the record is issued`,
      });
  }
  const belongs = write.parentId
    ? await issuedParentRefusal(db, workspaceId, write.typeId, [write.parentId])
    : null;
  if (belongs) errors.push({ message: belongs });
  return errors;
}

/** What deleting these rows is refused for. */
export async function issuedDeleteRefusal(
  db: Db,
  workspaceId: string,
  typeId: string,
  rows: { data: StoredData; parentId: string | null }[],
): Promise<string | null> {
  const issuing = await issuingOfTable(db, workspaceId, typeId);
  if (issuing) {
    const fields = await fieldsOf(db, workspaceId, typeId);
    for (const row of rows) {
      const number = issuedNumber(issuing, fromStorage(fields, row.data));
      if (number) return `${number} is issued and cannot be deleted`;
    }
  }
  return issuedParentRefusal(
    db,
    workspaceId,
    typeId,
    rows.map((row) => row.parentId),
  );
}

/**
 * What changing one field of these records is refused for, on the paths that
 * set a single key rather than write a record: a vote, a drag in a list, an
 * answer from an enrichment service.
 */
export async function issuedTouchRefusal(
  db: Db,
  workspaceId: string,
  typeId: string,
  fieldId: string,
  ids: string[],
): Promise<string | null> {
  const own = await ruleOf(db, workspaceId, typeId);
  if (own?.issuing && !(own.issuing.open as string[]).includes(fieldId)) {
    const number = await issuedAmong(db, workspaceId, typeId, own.issuing, ids);
    if (number) return `${number} is issued and can no longer change`;
  }
  if (!own?.parentId) return null;
  const table = entryTableFor(typeId);
  const rows = await db
    .select({ parentId: table.parentId })
    .from(table)
    .where(and(eq(table.workspaceId, workspaceId), inArray(table.id, ids)));
  return issuedParentRefusal(
    db,
    workspaceId,
    typeId,
    rows.map((row) => row.parentId),
  );
}

/**
 * What removing or converting a field is refused for: issued records hold
 * values in it, or hold the rows that do. A maker who means it takes the
 * table's rule off first, which the configuration history keeps.
 */
export async function issuedFieldRefusal(
  db: Db,
  workspaceId: string,
  field: { id: string; name: string; parentId: string | null },
): Promise<string | null> {
  for (let tableId = field.parentId; tableId !== null; ) {
    const table = await ruleOf(db, workspaceId, tableId);
    if (table?.issuing && !(table.issuing.open as string[]).includes(field.id)) {
      const number = await issuedAmong(db, workspaceId, tableId, table.issuing);
      if (number) return `"${field.name}" is part of ${number}, which is issued`;
    }
    tableId = table?.parentId ?? null;
  }
  return null;
}

/** The last number of a series, and the last day anything was issued on. */
export async function lastIssued(
  tx: DataTx,
  workspaceId: string,
  typeId: string,
  issuing: Issuing,
  fields: FieldRow[],
  series: string,
): Promise<{ number: number | null; day: string | null }> {
  const table = entryTableFor(typeId);
  const textOf = (id: string | undefined) => {
    const field = fields.find((candidate) => candidate.id === id);
    return field ? sql<string>`${table.data}->>${keyLiteral(storageKeyOf(field))}` : null;
  };
  const number = textOf(issuing.numberFieldId);
  if (!number) return { number: null, day: null };
  const mine = eq(table.workspaceId, workspaceId);
  // What follows the series, when it is digits and nothing else: "F2027-"
  // must not count "F2027-A-12", nor fail on it.
  const value = sql<string>`substring(${number} from ${series.length + 1}::int)`;
  const counted = sql<string>`case when ${value} ~ '^[0-9]{1,15}$' then (${value})::bigint end`;
  const [top] = await tx
    .select({ counted })
    .from(table)
    .where(and(mine, like(number, `${series.replace(/[\\%_]/g, "\\$&")}%`), isNotNull(counted)))
    .orderBy(desc(counted))
    .limit(1);
  const day = textOf(issuing.dateFieldId);
  const [latest] = day
    ? await tx
        .select({ day })
        .from(table)
        .where(and(mine, sql`${number} <> ''`, isNotNull(day)))
        .orderBy(desc(day))
        .limit(1)
    : [];
  return { number: top ? Number(top.counted) : null, day: latest?.day ?? null };
}
