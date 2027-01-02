import { issuingOf } from "@simitless/core";
import { instantToWall, type PluginRegistry } from "@simitless/plugin-sdk";
import { and, eq, sql } from "drizzle-orm";
import type { DataDb } from "../../db/routing";
import { resolveScopeZone } from "../requestZone";
import { aggregateRuleErrors } from "./childAggregates";
import { needsComputeContext, resolveComputeContext } from "./computeContext";
import { writeRulesOf } from "./constraints";
import { entryTableFor } from "./entryTable";
import { issuedNumber, lastIssued, nextNumber, seriesOf } from "./issued";
import { fieldsOfType, typeConfigOf } from "./labelEntries";
import { periodLockErrors } from "./periodLock";
import { prepareEntryData } from "./prepare";
import { fromStorage, toStorage } from "./storageEncoding";
import { enforceUniqueInTx } from "./unique";
import { type FieldError, type FieldRow, validateEntryData } from "./validate";
import type { StoredRow } from "./wire";

export type IssueResult =
  | { ok: true; number: string; row: StoredRow; fields: FieldRow[]; before: StoredRow["data"] }
  | { ok: false; code: 400 | 404 | 422; errors: FieldError[] };

/**
 * B179 — issue a record: give it the next number of its series and fix it.
 *
 * All of it in one transaction, with the table's numbers held by one lock. Two
 * people issuing at once get two numbers that follow each other, and a record
 * that is refused has used none.
 *
 * It is worked out once more first. What it reads in other records (the
 * customer's address, the seller's) is from now on what it says.
 */
export async function issueRecord(
  db: DataDb,
  registry: PluginRegistry,
  target: {
    workspaceId: string;
    appId: string;
    typeId: string;
    entryId: string;
    userId: string | null;
    now?: Date;
  },
): Promise<IssueResult> {
  const { workspaceId, appId, typeId, entryId } = target;
  const refused = (
    message: string,
    fieldId?: string,
    code: 400 | 404 | 422 = 422,
  ): IssueResult => ({
    ok: false,
    code,
    errors: [{ fieldId, message }],
  });
  const issuing = issuingOf(await typeConfigOf(db, workspaceId, typeId));
  if (!issuing) return refused("records of this table are not issued", undefined, 400);
  const fields = await fieldsOfType(db, workspaceId, typeId);
  if (!fields.some((field) => field.id === issuing.numberFieldId))
    return refused("the field for the number no longer exists", undefined, 400);
  const zone = await resolveScopeZone(workspaceId);
  const today = instantToWall(target.now ?? new Date(), zone).slice(0, 10);
  // All of them, this once: `issuing` is what has an issued record let off.
  const rules = { ...(await writeRulesOf(db, workspaceId, typeId)), issuing: null };
  const table = entryTableFor(typeId);
  const mine = and(
    eq(table.workspaceId, workspaceId),
    eq(table.appId, appId),
    eq(table.id, entryId),
  );

  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`issue:${workspaceId}:${typeId}`}, 0))`,
    );
    const [existing] = await tx.select().from(table).where(mine).limit(1).for("update");
    if (!existing) return refused("entry not found", undefined, 404);
    const stored = fromStorage(fields, existing.data);
    const already = issuedNumber(issuing, stored);
    if (already) return refused(`this record is already issued, as ${already}`);

    const { dateFieldId } = issuing;
    const given = dateFieldId ? stored[dateFieldId] : undefined;
    const day = typeof given === "string" && given ? given.slice(0, 10) : today;
    const series = seriesOf(issuing, day);
    const last = await lastIssued(tx, workspaceId, typeId, issuing, fields, series);
    // Numbers and dates go up together: that is what a series is read for.
    if (day > today)
      return refused(`cannot be issued on ${day}: that day has not come`, dateFieldId);
    if (last.day && day < last.day.slice(0, 10))
      return refused(
        `cannot be issued on ${day}: the last one was issued on ${last.day.slice(0, 10)}`,
        dateFieldId,
      );
    const number = nextNumber(issuing, series, last.number);

    const draft = {
      ...stored,
      [issuing.numberFieldId]: number,
      ...(dateFieldId ? { [dateFieldId]: day } : {}),
    };
    const data = prepareEntryData(fields, draft, registry, {
      isCreate: false,
      zone,
      workspaceZone: zone,
      computeContext: needsComputeContext(fields)
        ? await resolveComputeContext(db, workspaceId, typeId, fields, draft, existing.parentId, {
            entryId,
            appId,
          })
        : undefined,
    });
    const write = { typeId, entryId, parentId: existing.parentId, data };
    for (const check of [
      async () => validateEntryData(fields, data, registry, rules),
      () => enforceUniqueInTx(tx, workspaceId, typeId, fields, data, entryId),
      () => aggregateRuleErrors(tx, workspaceId, write, registry),
      () => periodLockErrors(tx, workspaceId, { ...write, storedData: stored, issuing: true }),
    ]) {
      const errors = await check();
      if (errors.length > 0) return { ok: false, code: 422, errors };
    }
    const [row] = await tx
      .update(table)
      .set({ data: toStorage(fields, data), updatedBy: target.userId, updatedAt: new Date() })
      .where(mine)
      .returning();
    if (!row) return refused("entry not found", undefined, 404);
    return { ok: true, number, row, fields, before: existing.data };
  });
}
