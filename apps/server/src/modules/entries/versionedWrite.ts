import { type SQL, sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";

/**
 * Writing a record back without taking back somebody else's edit.
 *
 * Every write to a record here is read-merge-write: read the record, lay the
 * change over it, run the checks against the result (validation, access,
 * computed fields — a dozen awaits), and write **the whole record** back.
 * Two writers that overlap in that gap each write the other's field back as
 * they read it. Both succeed, and the later one has silently undone the
 * earlier.
 *
 * It was found on the edit route (B93), where autosave made it a matter of
 * time: two people in one record, each saving on a pause in typing. It is
 * just as true of everything else that rewrites a record — the portal, a
 * bulk update, an inbound webhook, a workflow step, a background
 * recalculation — and any of those can overlap with an autosave (B95).
 *
 * ## The row's version
 *
 * `xmin` is the id of the transaction that last wrote the row; Postgres
 * keeps it on every row for its own purposes. Read it with the record
 * (`rowVersion`), make it a condition of the `UPDATE` (`atVersion`), and the
 * write lands only on the row that was read. Under READ COMMITTED an `UPDATE`
 * that had to wait for another writer re-checks its `WHERE` against the row
 * that writer left, so the condition cannot be slipped past.
 *
 * When it does not land, nothing has been written, and the whole write is
 * done again from the read (`redoWhileChanged`) — all of it, because the
 * checks have to see the record the other writer left.
 *
 * ## What it is not
 *
 * - **A row lock held across the write.** The checks read through the pool,
 *   not on one connection, so a lock would mean a transaction held open — a
 *   connection — per write in flight.
 * - **`updated_at`.** It is set from this process's clock in milliseconds,
 *   and "the same millisecond" is what two overlapping writes are.
 * - **A merge in SQL** (`data || patch`). It would keep both fields and skip
 *   validating the record that results.
 *
 * A write that changes one key and needs no validation of the rest — a vote
 * tally, an enrichment result — is the exception, and is better as what it
 * is: a `jsonb_set` on that key.
 */

/**
 * How many times a write is redone when the record changed under it. Each
 * round of overlapping writes lets exactly one through, so the unluckiest of
 * N simultaneous writers needs N attempts. Ten is more than write one record
 * in the same few milliseconds; past it the write is given up, not retried
 * forever.
 */
export const WRITE_ATTEMPTS = 10;

/** What an attempt answers when the row was written between its read and its write. */
export const CHANGED_MEANWHILE: unique symbol = Symbol("changed meanwhile");
export type ChangedMeanwhile = typeof CHANGED_MEANWHILE;

/** The row's version, as a column to select beside the record. */
export function rowVersion(table: PgTable): SQL<string> {
  return sql<string>`${table}.xmin::text`;
}

/** The condition that makes an `UPDATE` land only on the version that was read. */
export function atVersion(table: PgTable, version: string): SQL {
  return sql`${table}.xmin::text = ${version}`;
}

/**
 * Run `attempt` until it stops answering `CHANGED_MEANWHILE`, or the
 * attempts run out — in which case that is what is returned, and the caller
 * decides what giving up means on its path (a 409, a skipped row, a logged
 * warning).
 *
 * `attempt` must do its own read: the point of a second attempt is to see
 * what the first one did not.
 */
export async function redoWhileChanged<Result>(
  attempt: (attemptNumber: number) => Promise<Result | ChangedMeanwhile>,
  attempts = WRITE_ATTEMPTS,
): Promise<Result | ChangedMeanwhile> {
  for (let attemptNumber = 0; attemptNumber < attempts; attemptNumber += 1) {
    const result = await attempt(attemptNumber);
    if (result !== CHANGED_MEANWHILE) return result;
  }
  return CHANGED_MEANWHILE;
}
