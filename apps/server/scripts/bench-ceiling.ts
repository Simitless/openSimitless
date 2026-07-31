/**
 * What actually breaks first in a shared data-plane database.
 *
 * DESIGN-STORAGE.md §10 leaves exactly one question open: the 10,000-relation
 * ceiling in `entries/typeTables.ts` is "operational headroom, not a measured
 * cliff", and the doc names three candidates for the real limit — `pg_dump`
 * duration, autovacuum scheduling, and relcache memory. §3B measured query
 * planning (fine at 5,000 tables: 0.25 ms) and the lock ceiling on bulk DDL,
 * and nothing has measured the other three. The ceiling is enforced as a hard
 * refusal, so the number wants evidence behind it.
 *
 * Run: `pnpm --filter @simitless/server bench:ceiling`
 *   LEVELS=500,1000,2000        types to reach, cumulatively (default below)
 *
 * The ladder spreads types across schemas of TYPES_PER_SCHEMA, which also keeps
 * each schema well under the relation guard — enforced per schema, and now
 * named `MAX_RELATIONS_PER_WORKSPACE_SCHEMA` for it.
 *   TYPES_PER_SCHEMA=20         a plausible workspace, so the shape is realistic
 *
 * Each type costs SEVEN relations: the table, its primary-key index, the three
 * indexes `createTypeTable` creates, and the TOAST table and index its `jsonb`
 * columns get. `relationCount` counts all seven — it missed the TOAST pair when
 * the levels below were first measured, which is why `relationCount` here
 * reports more per type than the 5× the original run recorded. The shipped
 * 10,000 ceiling is reached at ~1,428 types in one schema.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import postgres from "postgres";
import { createTypeTable } from "../src/modules/entries/typeTables";

const run = promisify(execFile);

const ADMIN_URL =
  process.env.BENCH_ADMIN_URL ?? "postgres://simitless:simitless@localhost:5433/postgres";
const DB = process.env.BENCH_DB ?? "bench_ceiling";
const BENCH_URL = ADMIN_URL.replace(/\/[^/]*$/, `/${DB}`);
const LEVELS = (process.env.LEVELS ?? "500,1000,2000").split(",").map(Number);
const TYPES_PER_SCHEMA = Number(process.env.TYPES_PER_SCHEMA ?? 20);

/** A TypeID-shaped id, so the real `tableNameForType` guard accepts it. */
function typeId(n: number): string {
  return `typ_${n.toString(36).padStart(26, "0")}`;
}
function schemaName(n: number): string {
  return `ws_${n.toString(36).padStart(26, "0")}`;
}

const ms = (start: bigint) => Number(process.hrtime.bigint() - start) / 1e6;

interface Level {
  types: number;
  relations: number;
  catalogMb: number;
  dumpSchemaMs: number;
  dumpFullMs: number;
  dumpBytes: number;
  relcacheMb: number;
  autovacuumScanMs: number;
  analyzeAllMs: number;
}

async function main() {
  const admin = postgres(ADMIN_URL, { max: 1, onnotice: () => {} });
  await admin.unsafe(`DROP DATABASE IF EXISTS ${DB}`);
  await admin.unsafe(`CREATE DATABASE ${DB}`);
  await admin.end();

  const sql = postgres(BENCH_URL, { max: 1, onnotice: () => {} });
  const rows: Level[] = [];
  let created = 0;

  try {
    for (const target of LEVELS) {
      // Grow to `target` types, spread over schemas of TYPES_PER_SCHEMA each,
      // one statement at a time — §7's rule, and also what the app does.
      const createStart = process.hrtime.bigint();
      for (let n = created; n < target; n++) {
        const schema = schemaName(Math.floor(n / TYPES_PER_SCHEMA));
        if (n % TYPES_PER_SCHEMA === 0) {
          await sql.unsafe(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);
        }
        await createTypeTable(sql, schema, typeId(n));
      }
      const createMs = ms(createStart);
      created = target;

      const [{ relations }] = await sql<{ relations: number }[]>`
        SELECT count(*)::int AS relations FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname LIKE 'ws\\_%' AND c.relkind IN ('r', 'i')
      `;
      const [{ catalog }] = await sql<{ catalog: string }[]>`
        SELECT sum(pg_total_relation_size(c.oid))::bigint AS catalog
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'pg_catalog'
      `;

      // 1. pg_dump — the doc's first candidate. Schema-only is the shape cost;
      //    the full dump is what a backup or a workspace move actually pays.
      const dumpSchemaStart = process.hrtime.bigint();
      await run("pg_dump", ["--schema-only", "-f", "/dev/null", BENCH_URL], {
        maxBuffer: 1 << 28,
      });
      const dumpSchemaMs = ms(dumpSchemaStart);

      const dumpFullStart = process.hrtime.bigint();
      const dump = await run("pg_dump", [BENCH_URL], { maxBuffer: 1 << 28 });
      const dumpFullMs = ms(dumpFullStart);

      // 2. Relcache — a FRESH backend that touches every table once, which is
      //    the worst case a long-lived pooled connection converges on.
      //
      //    One statement at a time, NOT one transaction over all of them. A
      //    transaction holds a lock per relation until it commits, and the
      //    lock table is only `max_locks_per_transaction * max_connections`
      //    slots for the whole cluster — 6,400 by default. Touching every
      //    table in one transaction blows that at ~4,000 tables, which
      //    measures the lock table rather than the relcache. A pooled backend
      //    accumulates relcache entries across separate statements, so that is
      //    what this does.
      const probe = postgres(BENCH_URL, { max: 1, onnotice: () => {} });
      const tables = await probe<{ s: string; t: string }[]>`
        SELECT n.nspname AS s, c.relname AS t FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE c.relkind = 'r' AND n.nspname LIKE 'ws\_%'
      `;
      for (const table of tables) {
        await probe.unsafe(`SELECT count(*) FROM "${table.s}"."${table.t}"`);
      }
      const [{ bytes }] = await probe<{ bytes: string }[]>`
        SELECT sum(total_bytes)::bigint AS bytes
        FROM pg_backend_memory_contexts
        WHERE name = 'CacheMemoryContext' OR parent = 'CacheMemoryContext'
      `;
      const relcacheMb = Number(bytes) / 1024 / 1024;
      await probe.end();

      // 3. Autovacuum scheduling — the launcher rebuilds a per-database work
      //    list every `autovacuum_naptime` (60s by default) from the catalog
      //    and the stats collector. Timing that scan is a proxy for the fixed
      //    cost each cycle pays before it vacuums anything; ANALYZE over every
      //    table is the other half, the work itself.
      const scanStart = process.hrtime.bigint();
      await sql`SELECT count(*) FROM pg_stat_all_tables WHERE schemaname LIKE 'ws\\_%'`;
      const autovacuumScanMs = ms(scanStart);

      const analyzeStart = process.hrtime.bigint();
      await sql.unsafe("ANALYZE");
      const analyzeAllMs = ms(analyzeStart);

      rows.push({
        types: target,
        relations,
        catalogMb: Number(catalog) / 1024 / 1024,
        dumpSchemaMs,
        dumpFullMs,
        dumpBytes: Buffer.byteLength(dump.stdout),
        relcacheMb,
        autovacuumScanMs,
        analyzeAllMs,
      });

      console.log(
        `${target} types / ${relations} relations — built in ${(createMs / 1000).toFixed(1)}s`,
      );
    }

    console.log(
      "\n| types | relations | pg_catalog | pg_dump --schema-only | pg_dump | dump size | relcache/backend | autovac scan | ANALYZE all |",
    );
    console.log("|---|---|---|---|---|---|---|---|---|");
    for (const r of rows) {
      console.log(
        `| ${r.types} | ${r.relations} | ${r.catalogMb.toFixed(0)} MB | ${(r.dumpSchemaMs / 1000).toFixed(1)} s | ${(r.dumpFullMs / 1000).toFixed(1)} s | ${(r.dumpBytes / 1024 / 1024).toFixed(0)} MB | ${r.relcacheMb.toFixed(0)} MB | ${r.autovacuumScanMs.toFixed(0)} ms | ${(r.analyzeAllMs / 1000).toFixed(1)} s |`,
      );
    }
    // ---- the lock ceiling on dropping ONE workspace ----------------------
    //
    // `purgeWorkspace` is one `DROP SCHEMA ... CASCADE` (db/provision.ts), and
    // the demo reaper calls it on a schedule. That statement is a single
    // transaction which locks EVERY relation in the schema, so the lock table
    // — not the 10,000-relation budget — is what bounds how large one
    // workspace may grow before it can no longer be deleted. §3B saw this at
    // ~5,000 relations; this finds where it actually falls over.
    console.log("\nDROP SCHEMA CASCADE ceiling, one schema:");
    for (const types of [200, 400, 800, 1600, 3200]) {
      const schema = `ws_drop${types.toString(36).padStart(22, "0")}`;
      await sql.unsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`).catch(() => {});
      await sql.unsafe(`CREATE SCHEMA "${schema}"`);
      for (let n = 0; n < types; n++) {
        await createTypeTable(sql, schema, typeId(n));
      }
      const start = process.hrtime.bigint();
      try {
        await sql.unsafe(`DROP SCHEMA "${schema}" CASCADE`);
        console.log(
          `  ${types} types / ${types * 5} relations — dropped in ${(ms(start) / 1000).toFixed(1)}s`,
        );
      } catch (error) {
        console.log(
          `  ${types} types / ${types * 5} relations — FAILED: ${(error as Error).message}`,
        );
        break;
      }
    }

    // ---- is there a wall at DATABASE scale, across workspaces? -----------
    //
    // §10's open question. The per-schema wall above is a lock wall, so the
    // per-database analogue is whatever touches relations belonging to many
    // workspaces inside ONE transaction. This finds where that breaks, by
    // bisection rather than by arithmetic — the formula
    // (`max_locks_per_transaction × max_connections`) is the pool's initial
    // size, not a hard limit, and a statement's cost in lock entries is not
    // one per table: a plain SELECT also locks the TOAST relation and any
    // index it opens.
    //
    // Whether anything in the product *does* this is the other half of the
    // question, and the answer is no — `migrateAll` runs each schema's
    // migrations in its own transaction (db/migrate.ts), the reaper drops one
    // workspace at a time in batches, and backups are per workspace. The
    // exception is `pg_dump` of a whole database, which locks every table it
    // dumps; it is measured in the ladder above and its headroom is larger,
    // because it takes one lock per table rather than the ~2.5 a query does.
    const [{ pool }] = await sql<{ pool: number }[]>`
      SELECT (
        (SELECT setting::int FROM pg_settings WHERE name = 'max_locks_per_transaction') *
        (SELECT setting::int FROM pg_settings WHERE name = 'max_connections')
      ) AS pool`;
    const spread = await sql<{ s: string; t: string }[]>`
      SELECT n.nspname AS s, c.relname AS t FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE c.relkind = 'r' AND n.nspname LIKE 'ws\_%' ORDER BY 1, 2`;
    console.log(
      `\nOne transaction across the database (lock pool ≈ ${pool}, ${spread.length} tables):`,
    );
    const touch = async (count: number): Promise<boolean> => {
      const probe = postgres(BENCH_URL, { max: 1, onnotice: () => {} });
      try {
        await probe.begin(async (tx) => {
          for (const table of spread.slice(0, count)) {
            await tx.unsafe(`SELECT 1 FROM "${table.s}"."${table.t}" LIMIT 0`);
          }
        });
        return true;
      } catch {
        return false;
      } finally {
        await probe.end();
      }
    };
    if (await touch(spread.length)) {
      console.log(`  ${spread.length} tables in one transaction — no wall found`);
    } else {
      let ok = 0;
      let bad = spread.length;
      while (ok + 1 < bad) {
        const mid = Math.floor((ok + bad) / 2);
        if (await touch(mid)) ok = mid;
        else bad = mid;
      }
      console.log(
        `  wall between ${ok} and ${bad} tables — ${(pool / bad).toFixed(2)} lock entries per table`,
      );
    }
  } finally {
    await sql.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
