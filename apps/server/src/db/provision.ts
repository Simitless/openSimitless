/**
 * Creating and dropping a workspace's data schema.
 *
 * DESIGN-STORAGE.md §6: a workspace owns a Postgres schema, which is what
 * makes "back this workspace up", "delete it" and "move it to its own server"
 * schema operations rather than filtered sweeps over a shared table.
 *
 * ## The schema is built by replaying the migrations
 *
 * Not from a snapshot of the current shape, and not from drizzle's inferred
 * DDL. Both would be a second definition of the schema, and a second
 * definition drifts — a workspace created today would differ from one created
 * before the last migration, in a way nothing would notice until a query
 * failed for some tenants and not others.
 *
 * Replaying is possible because every data migration is schema-relative: none
 * of the 29 names `public`, creates an extension or creates a type. That was
 * checked, not assumed, and `migrations.test.ts` keeps it true.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { closeWorkspaceConnections, dataUrlForWorkspace, schemaForWorkspace } from "./routing";

const migrationsRoot = fileURLToPath(new URL("./migrations", import.meta.url));

/** The data migrations, in order. */
export async function dataMigrationFiles(): Promise<string[]> {
  const dir = path.join(migrationsRoot, "data");
  return (await readdir(dir)).filter((file) => file.endsWith(".sql")).sort();
}

/** One data migration: its file name, which is its identity, and its SQL. */
export interface DataMigration {
  name: string;
  body: string;
}

/** The data migrations, in order, read from disk. */
export async function loadDataMigrations(): Promise<DataMigration[]> {
  const migrations: DataMigration[] = [];
  for (const name of await dataMigrationFiles()) {
    migrations.push({
      name,
      body: await readFile(path.join(migrationsRoot, "data", name), "utf8"),
    });
  }
  return migrations;
}

/**
 * Apply every data migration into `schema`, creating it if needed.
 *
 * Bookkeeping lives in a `_migrations` table **inside the schema**, so each
 * workspace records its own position. A workspace created between two
 * releases is then indistinguishable from one that has been migrated up to the
 * same point.
 */
export async function migrateSchema(url: string, schema: string): Promise<void> {
  await applyMigrations(url, schema, await loadDataMigrations());
}

/**
 * Apply `migrations` into `schema`. `migrateSchema` with the migrations
 * handed in rather than read from disk, which is what lets a test give it
 * one that fails.
 *
 * ## A new schema is made in one transaction
 *
 * The schema, its bookkeeping table and every migration are committed
 * together, so a workspace being created is either not there or all there.
 *
 * It used to be one transaction per migration, each visible as it landed.
 * For the second or two a sign-up takes, the schema existed in whatever
 * shape the migrations so far had given it: `applications` is created with
 * `uuid` ids by the first and made text by a later one. Anything reading
 * across workspaces in that window met a table that was there and wrong.
 * That is what failed `/sitemap.xml` for every workspace whenever a crawler
 * arrived while somebody was signing up — "UNION types text and uuid cannot
 * be matched" (B91). The cross-workspace read was taught to tolerate it,
 * which treated the symptom for the readers that go through that helper.
 * This is the cause.
 *
 * A failure part-way now leaves no schema at all, where it used to leave
 * one stopped at whichever migration failed, to be converged by a retry.
 *
 * One transaction holds a lock on everything it creates until it commits.
 * A fresh schema is 17 tables — about 95 relations with their indexes and
 * TOAST pairs — against a lock table of 6,400 entries, so this is nowhere
 * near the wall `dropWorkspaceSchema` below has to batch around; that wall
 * is reached by a workspace's *types*, and those are not made here.
 *
 * ## An existing schema keeps one transaction per migration
 *
 * A workspace being upgraded already holds data, and its migrations may be
 * long. If the fifth of six fails, the first four should stay applied and
 * recorded rather than be redone on the next attempt. Its intermediate
 * shapes are visible while it runs, as an upgrade's always are — which is
 * why the tolerant read stays.
 */
export async function applyMigrations(
  url: string,
  schema: string,
  migrations: readonly DataMigration[],
): Promise<void> {
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  const record = "INSERT INTO _migrations (name) VALUES ($1)";
  // One migrator per schema at a time, for the length of each transaction.
  // Two can meet: a creation retried while the first is still running, or a
  // deploy's `db:migrate` sweep arriving at a workspace somebody is in the
  // middle of signing up for. Without this the second fails outright —
  // `CREATE SCHEMA IF NOT EXISTS` does not wait politely for an uncommitted
  // schema of the same name, it collides with it — and now that a new schema
  // stays uncommitted for the whole build, that is a wide window rather than
  // a narrow one. Waiting here, the second finds the work done.
  const oneAtATime = (tx: postgres.TransactionSql) =>
    tx.unsafe("SELECT pg_advisory_xact_lock(hashtext('simitless.provision'), hashtext($1))", [
      schema,
    ]);
  try {
    const pending = await sql.begin(async (tx) => {
      await oneAtATime(tx);
      await tx.unsafe(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);
      // Every statement below, including the migration bodies, resolves
      // against this schema first — which is the whole mechanism. `LOCAL`,
      // because a transaction checks out its own connection.
      await tx.unsafe(`SET LOCAL search_path TO "${schema}", public`);
      await tx.unsafe(`CREATE TABLE IF NOT EXISTS _migrations (
        name text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )`);
      const applied = new Set(
        (await tx.unsafe<{ name: string }[]>("SELECT name FROM _migrations")).map(
          (row) => row.name,
        ),
      );
      const todo = migrations.filter((migration) => !applied.has(migration.name));
      // Read inside the transaction, after the lock: the second of two
      // arrivals reads this once the first has committed.
      if (applied.size > 0) return todo;
      for (const migration of todo) {
        await tx.unsafe(migration.body);
        await tx.unsafe(record, [migration.name]);
      }
      return [];
    });
    for (const migration of pending) {
      await sql.begin(async (tx) => {
        await oneAtATime(tx);
        await tx.unsafe(`SET LOCAL search_path TO "${schema}", public`);
        // Asked again under the lock: another migrator may have applied this
        // one while this one waited its turn.
        const done = await tx.unsafe("SELECT 1 FROM _migrations WHERE name = $1", [migration.name]);
        if (done.length > 0) return;
        await tx.unsafe(migration.body);
        await tx.unsafe(record, [migration.name]);
      });
    }
  } finally {
    await sql.end();
  }
}

/**
 * Give a new workspace its schema.
 *
 * Called on workspace creation, before anything tries to write app data. It is
 * idempotent, so a retried creation or a workspace that predates this change
 * converges rather than failing.
 */
export async function provisionWorkspace(workspaceId: string): Promise<void> {
  await migrateSchema(await dataUrlForWorkspace(workspaceId), schemaForWorkspace(workspaceId));
}

/**
 * How many tables to drop per statement.
 *
 * Each `DROP TABLE` locks the table, its indexes **and** its TOAST pair, and
 * the lock table is `max_locks_per_transaction * max_connections` slots for the
 * whole cluster — 6,400 on stock settings, shared with every other backend. At
 * seven relations per type (measured below) a batch of 50 takes ~350 slots,
 * which leaves the rest of the cluster room to work while a workspace is being
 * deleted.
 */
const DROP_BATCH = 50;

/**
 * Remove a workspace's data entirely.
 *
 * `DROP SCHEMA … CASCADE` in place of fifteen filtered deletes in dependency
 * order. Beyond being faster, it cannot leave anything behind: a table added to
 * the data plane later is dropped by this without anyone remembering to add it
 * to a list — which is exactly how the old sweep would have started leaking
 * rows.
 *
 * ## Why the tables go first, in batches
 *
 * `DROP SCHEMA … CASCADE` is one statement, so it is one transaction, and it
 * takes a lock on every relation in the schema at once. §3B saw that fail
 * around 5,000 relations and §7 turned it into a rule — "create and drop tables
 * in batches, never thousands in one transaction … this applies to workspace
 * deletion" — but the rule was never applied here.
 *
 * Measured on Postgres 16 with stock settings (`bench:ceiling`): the schema of
 * a workspace with **800 types drops fine, and 1,000 fails** with "out of
 * shared memory / You might need to increase max_locks_per_transaction". The
 * arithmetic is exact — the lock table holds 6,400 entries, and a type costs
 * **seven** relations: the table, its primary-key index, the three indexes
 * `createTypeTable` creates, plus the TOAST table and TOAST index its `jsonb`
 * columns get. Those last two live in `pg_toast`, outside the schema, but the
 * lock manager charges for them all the same. 6,400 / 7 ≈ 914 types.
 *
 * `relationCount` used to miss that pair and report five per type; it counts
 * all seven now, so the budget and this wall are measured in the same unit.
 *
 * That is a **per-workspace** wall, and the ceiling it was supposed to be
 * covered by was described as per-*database* — so a database well inside its
 * budget could still hold a workspace that could not be deleted. The constant
 * is now named for the schema it is actually checked against. Since the reaper drops
 * abandoned demo schemas on a schedule (§8), an undeletable workspace is not an
 * inconvenience: it is catalog growth with no way back, which is the one thing
 * the reaper exists to prevent.
 *
 * Dropping the tables first, `DROP_BATCH` per statement, removes the wall: the
 * final `DROP SCHEMA` then has almost nothing left to lock. Measured at 1,400
 * types (7,000 relations, comfortably past the cliff): 5.6 s, where the single
 * statement cannot complete at all.
 */
export async function dropWorkspaceSchema(workspaceId: string): Promise<void> {
  const schema = schemaForWorkspace(workspaceId);
  const url = await dataUrlForWorkspace(workspaceId);
  // Close pooled connections first: a pool whose search_path names a dropped
  // schema answers every later query with "relation does not exist".
  await closeWorkspaceConnections(workspaceId);
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    const tables = await sql<{ name: string }[]>`
      SELECT c.relname AS name
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = ${schema} AND c.relkind = 'r'
    `;
    for (let offset = 0; offset < tables.length; offset += DROP_BATCH) {
      const batch = tables
        .slice(offset, offset + DROP_BATCH)
        .map((table) => `"${schema}"."${table.name}"`)
        .join(", ");
      await sql.unsafe(`DROP TABLE IF EXISTS ${batch} CASCADE`);
    }
    // Everything that is not a table — sequences, views, the schema itself —
    // and anything created between the listing above and now. Cheap by this
    // point, and still the thing that guarantees nothing is left behind.
    await sql.unsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  } finally {
    await sql.end();
  }
}
