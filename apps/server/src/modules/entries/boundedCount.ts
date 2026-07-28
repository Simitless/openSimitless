import { and, sql, type SQL } from "drizzle-orm";
import type { DataDb } from "../../db/routing";
import { entryTableFor } from "./entryTable";

/**
 * How many matches the paginator will count exactly before giving up and
 * saying "more than this". Chosen well above any page a person will actually
 * reach, and well below the point where counting costs real time.
 */
export const COUNT_CAP = 10_000;

export interface CountedTotal {
  /** Matches found, capped at {@link COUNT_CAP}. */
  total: number;
  /** False when the cap was hit and the true total is higher. */
  exact: boolean;
}

/**
 * The record count behind a filtered list, bounded.
 *
 * A plain `count(*)` has to visit every matching row, and no index removes
 * that: measured on 2M rows, a filtered count took 189 ms with no index and
 * 192 ms with one (docs/DESIGN-STORAGE.md §2). It was also charged to every
 * list request that asks for a total, which is most of them — so a big table
 * paid a fifth of a second to render a number a person reads as "lots".
 *
 * Counting inside a `LIMIT` subquery lets Postgres stop early: the work is
 * bounded by the cap rather than by how much data the workspace holds. Past
 * the cap the answer becomes "10,000+", which is what the UI should have been
 * showing anyway — nobody paginates to row 47,000.
 */
export async function boundedCount(
  db: DataDb,
  typeId: string,
  conditions: SQL[],
): Promise<CountedTotal> {
  const rows = await db.select({ count: sql<number>`count(*)::int` }).from(
    db
      .select({ one: sql`1` })
      .from(entryTableFor(typeId))
      .where(and(...conditions))
      .limit(COUNT_CAP + 1)
      .as("capped"),
  );
  const counted = rows[0]?.count ?? 0;
  return counted > COUNT_CAP ? { total: COUNT_CAP, exact: false } : { total: counted, exact: true };
}
