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

/**
 * Apply every data migration into `schema`, creating it if needed.
 *
 * Bookkeeping lives in a `_migrations` table **inside the schema**, so each
 * workspace records its own position. A workspace created between two
 * releases is then indistinguishable from one that has been migrated up to the
 * same point.
 */
export async function migrateSchema(url: string, schema: string): Promise<void> {
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await sql.unsafe(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);
    // Every statement below, including the migration bodies, resolves against
    // this schema first — which is the whole mechanism.
    await sql.unsafe(`SET search_path TO "${schema}", public`);
    await sql.unsafe(`CREATE TABLE IF NOT EXISTS _migrations (
      name text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`);
    const applied = new Set(
      (await sql.unsafe<{ name: string }[]>(`SELECT name FROM _migrations`)).map((row) => row.name),
    );
    for (const file of await dataMigrationFiles()) {
      if (applied.has(file)) continue;
      const body = await readFile(path.join(migrationsRoot, "data", file), "utf8");
      await sql.begin(async (tx) => {
        // `sql.begin` checks out its own connection, so the search_path set
        // above does not apply to it. Setting it inside the transaction is
        // what makes the migration body land in the right schema.
        await tx.unsafe(`SET LOCAL search_path TO "${schema}", public`);
        await tx.unsafe(body);
        await tx.unsafe(`INSERT INTO _migrations (name) VALUES ($1)`, [file]);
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
 * Remove a workspace's data entirely.
 *
 * One `DROP SCHEMA … CASCADE` in place of fifteen filtered deletes in
 * dependency order. Beyond being faster, it cannot leave anything behind: a
 * table added to the data plane later is dropped by this without anyone
 * remembering to add it to a list — which is exactly how the old sweep would
 * have started leaking rows.
 *
 * §3B of the design measured the lock ceiling: `DROP SCHEMA … CASCADE` over
 * ~5,000 relations exceeds `max_locks_per_transaction`. That bounds how large
 * a single workspace's schema may grow before this needs batching, and is why
 * the table-per-type ceiling is 10,000 relations per *database*, not per
 * workspace.
 */
export async function dropWorkspaceSchema(workspaceId: string): Promise<void> {
  const schema = schemaForWorkspace(workspaceId);
  const url = await dataUrlForWorkspace(workspaceId);
  // Close pooled connections first: a pool whose search_path names a dropped
  // schema answers every later query with "relation does not exist".
  await closeWorkspaceConnections(workspaceId);
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await sql.unsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  } finally {
    await sql.end();
  }
}
