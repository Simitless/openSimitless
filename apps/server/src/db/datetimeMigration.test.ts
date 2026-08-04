import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { wallToInstant } from "@simitless/plugin-sdk";
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";

/**
 * B35's migration, run against a real Postgres.
 *
 * The conversion it performs is the one thing in this milestone that cannot be
 * undone: it rewrites stored history in place, and a value converted against
 * the wrong rule is indistinguishable from correct data afterwards. So the
 * rules are asserted here rather than eyeballed once — in particular that the
 * migration and `wallToInstant` resolve the two DST days identically, which
 * Postgres's own `AT TIME ZONE` does *not* do for the hour that repeats.
 */

const migrationFile = path.join(
  fileURLToPath(new URL("./migrations", import.meta.url)),
  "data",
  "0033_datetime_utc_instants.sql",
);

const url =
  process.env.CONTROL_DATABASE_URL ??
  "postgres://simitless:simitless@localhost:5433/simitless_control";

/** Skip rather than fail where no database is reachable (no Docker locally). */
async function databaseReachable(): Promise<boolean> {
  const probe = postgres(url, { max: 1, connect_timeout: 3, onnotice: () => {} });
  try {
    await probe`SELECT 1`;
    return true;
  } catch {
    return false;
  } finally {
    await probe.end({ timeout: 1 });
  }
}

const reachable = await databaseReachable();
const admin = reachable ? postgres(url, { max: 1, onnotice: () => {} }) : null;

afterAll(async () => {
  await admin?.end({ timeout: 5 });
});

describe.skipIf(!reachable)("0033 — naive datetimes become UTC instants", () => {
  /**
   * Build a throwaway schema holding the two tables the migration reads (the
   * field catalogue) and writes (one type's entries), run the migration in the
   * assumed zone, and hand back the converted rows.
   */
  async function migrate(
    rows: Record<string, unknown>[],
    assumedZone?: string,
  ): Promise<Record<string, Record<string, unknown>>> {
    const body = await readFile(migrationFile, "utf8");
    const schema = `b35_test_${Math.abs(Date.now() % 100000)}_${process.pid}`;
    const sql = postgres(url, { max: 1, onnotice: () => {} });
    try {
      await sql.unsafe(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      await sql.unsafe(`CREATE SCHEMA ${schema}`);
      await sql.unsafe(`SET search_path TO ${schema}`);
      await sql.unsafe(`
        CREATE TABLE types (
          id text PRIMARY KEY, parent_id text, kind text NOT NULL, storage_key text
        );
        INSERT INTO types VALUES
          ('t', NULL, 'object', NULL),
          ('f_when', 't', 'datetime', 'a'),
          ('f_span', 't', 'startend', 'b'),
          ('f_day',  't', 'date',     'c'),
          ('f_nokey','t', 'datetime', NULL);
        CREATE TABLE ent_t (id text PRIMARY KEY, data jsonb NOT NULL DEFAULT '{}');
      `);
      for (const [index, data] of rows.entries()) {
        await sql`INSERT INTO ent_t (id, data) VALUES (${`r${index}`}, ${sql.json(
          data as Parameters<typeof sql.json>[0],
        )})`;
      }
      if (assumedZone) {
        await sql.unsafe(`SET simitless.legacy_datetime_zone = '${assumedZone}'`);
      }
      await sql.unsafe(body);
      const out = await sql<{ id: string; data: Record<string, unknown> }[]>`
        SELECT id, data FROM ent_t ORDER BY id`;
      return Object.fromEntries(out.map((row) => [row.id, row.data]));
    } finally {
      await sql.unsafe(`DROP SCHEMA IF EXISTS ${schema} CASCADE`).catch(() => {});
      await sql.end({ timeout: 5 });
    }
  }

  it("reads a naive wall clock in the configured zone", async () => {
    const result = await migrate(
      [{ a: "2026-08-04T14:00" }, { a: "2026-01-04T14:00" }],
      "Europe/Paris",
    );
    // Summer is +02:00 and winter +01:00 — the offset is a property of the
    // instant, not of the zone, and a fixed offset would get one of these wrong.
    expect(result.r0?.a).toBe("2026-08-04T12:00:00.000Z");
    expect(result.r1?.a).toBe("2026-01-04T13:00:00.000Z");
  });

  it("defaults to UTC, which moves nobody's data", async () => {
    // The digits are preserved exactly. An operator who does not know which
    // zone their users typed in must not have a guess applied on their behalf.
    const result = await migrate([{ a: "2026-08-04T14:00" }]);
    expect(result.r0?.a).toBe("2026-08-04T14:00:00.000Z");
  });

  it("agrees with wallToInstant on both DST days", async () => {
    // The point of the hand-written helper in the migration. Postgres's own
    // `AT TIME ZONE` resolves the repeated hour to the *second* occurrence;
    // the application resolves it to the first, and the two must not differ.
    const gap = "2026-03-29T02:30";
    const overlap = "2026-10-25T02:30";
    const result = await migrate([{ a: gap }, { a: overlap }], "Europe/Paris");
    expect(result.r0?.a).toBe(wallToInstant(gap, "Europe/Paris")?.toISOString());
    expect(result.r1?.a).toBe(wallToInstant(overlap, "Europe/Paris")?.toISOString());
    // Spelled out, so a change to either side has to face what it is changing.
    expect(result.r0?.a).toBe("2026-03-29T01:30:00.000Z");
    expect(result.r1?.a).toBe("2026-10-25T00:30:00.000Z");
  });

  it("leaves zone-less kinds and already-converted values alone", async () => {
    const result = await migrate(
      [{ a: "2026-08-04T12:00:00.000Z", c: "2026-08-04" }, { a: null }, { a: "not a date" }],
      "Europe/Paris",
    );
    expect(result.r0?.a).toBe("2026-08-04T12:00:00.000Z");
    // A `date` is not an instant; shifting it is how you land a day early.
    expect(result.r0?.c).toBe("2026-08-04");
    expect(result.r1?.a).toBeNull();
    expect(result.r2?.a).toBe("not a date");
  });

  it("converts a span's halves independently", async () => {
    const result = await migrate(
      [{ b: { start: "2026-08-04T09:00", end: "2026-08-04T10:00:00.000Z" } }],
      "Europe/Paris",
    );
    // The naive half moves; the half a newer client already wrote does not.
    expect(result.r0?.b).toEqual({
      start: "2026-08-04T07:00:00.000Z",
      end: "2026-08-04T10:00:00.000Z",
    });
  });

  it("converts fields that never got a storage key", async () => {
    // Pre-M61 rows key values by field id. `storageEncoding` passes those
    // through unchanged, so the migration has to find them under that name.
    const result = await migrate([{ f_nokey: "2026-08-04T14:00" }], "Europe/Paris");
    expect(result.r0?.f_nokey).toBe("2026-08-04T12:00:00.000Z");
  });

  it("is a no-op when run twice", async () => {
    const rows = [
      { a: "2026-08-04T14:00", b: { start: "2026-08-04T09:00", end: "2026-08-04T10:00" } },
    ];
    const once = await migrate(rows, "Europe/Paris");
    // Feeding the output back in must change nothing: an instant cannot match
    // the naive shape, which is what makes the deploy step safe to repeat.
    const twice = await migrate([once.r0 as Record<string, unknown>], "Europe/Paris");
    expect(twice.r0).toEqual(once.r0);
  });

  it("refuses a time zone that does not exist", async () => {
    await expect(migrate([{ a: "2026-08-04T14:00" }], "Europe/Paree")).rejects.toThrow(
      /not recognized/i,
    );
  });
});
