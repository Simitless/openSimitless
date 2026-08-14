import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { describe, expect, it } from "vitest";

/**
 * M58 P2's migration, run against a real Postgres.
 *
 * A fresh workspace schema replays 0038 over zero tables and then creates its
 * tables with the new expression, so the e2e suite never exercises the path
 * every EXISTING schema will take: drop the generated column, re-add it over
 * `data || i18n`, recreate the index. That path is asserted here — including
 * the before-state, so this test would have caught the bug it fixes.
 */

const migrationFile = path.join(
  fileURLToPath(new URL("./migrations", import.meta.url)),
  "data",
  "0038_search_includes_i18n.sql",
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

describe.skipIf(!reachable)("0038 — the search vector learns the translations", () => {
  it("rebuilds an existing table's vector to cover i18n, and recreates its index", async () => {
    const body = await readFile(migrationFile, "utf8");
    const schema = `m58_test_${Math.abs(Date.now() % 100000)}_${process.pid}`;
    const sql = postgres(url, { max: 1, onnotice: () => {} });
    try {
      await sql.unsafe(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      await sql.unsafe(`CREATE SCHEMA ${schema}`);
      await sql.unsafe(`SET search_path TO ${schema}`);
      // The pre-0038 shape, verbatim: vector over `data` alone.
      await sql.unsafe(`
        CREATE TABLE ent_t01 (
          id text PRIMARY KEY,
          data jsonb NOT NULL DEFAULT '{}',
          search tsvector GENERATED ALWAYS AS (jsonb_to_tsvector('simple', data, '["string"]')) STORED,
          i18n jsonb NOT NULL DEFAULT '{}'
        );
        CREATE INDEX ent_t01_search ON ent_t01 USING gin (search);
        INSERT INTO ent_t01 (id, data, i18n)
        VALUES ('r1', '{"a": "Chair"}', '{"fr": {"a": "Chaise"}}');
        -- A second table proves the loop visits every ent_ table, not one.
        CREATE TABLE ent_t02 (
          id text PRIMARY KEY,
          data jsonb NOT NULL DEFAULT '{}',
          search tsvector GENERATED ALWAYS AS (jsonb_to_tsvector('simple', data, '["string"]')) STORED,
          i18n jsonb NOT NULL DEFAULT '{}'
        );
        CREATE INDEX ent_t02_search ON ent_t02 USING gin (search);
        INSERT INTO ent_t02 (id, data, i18n)
        VALUES ('r1', '{}', '{"cy": {"b": "cadair"}}');
      `);

      // The before-state IS the bug: the translated word matches nothing.
      const before = await sql`
        SELECT id FROM ent_t01 WHERE search @@ to_tsquery('simple', 'chaise:*')`;
      expect(before.length, "pre-migration vector is blind to translations").toBe(0);

      await sql.unsafe(body);

      const after = await sql`
        SELECT id FROM ent_t01 WHERE search @@ to_tsquery('simple', 'chaise:*')`;
      expect(after.map((row) => row.id)).toEqual(["r1"]);
      // The default language still matches — the rebuild widened, not moved.
      const still = await sql`
        SELECT id FROM ent_t01 WHERE search @@ to_tsquery('simple', 'chair:*')`;
      expect(still.map((row) => row.id)).toEqual(["r1"]);
      const second = await sql`
        SELECT id FROM ent_t02 WHERE search @@ to_tsquery('simple', 'cadair:*')`;
      expect(second.map((row) => row.id)).toEqual(["r1"]);

      // The index came back under its original name, on the new column.
      const indexes = await sql`
        SELECT indexname FROM pg_indexes
         WHERE schemaname = ${schema} AND indexname LIKE 'ent\\_%\\_search'`;
      expect(indexes.map((row) => row.indexname).sort()).toEqual([
        "ent_t01_search",
        "ent_t02_search",
      ]);
    } finally {
      await sql.unsafe(`DROP SCHEMA IF EXISTS ${schema} CASCADE`).catch(() => {});
      await sql.end({ timeout: 5 });
    }
  });
});
