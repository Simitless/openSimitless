/**
 * Data-plane routing.
 *
 * Every workspace's app data lives in *some* Postgres database, and inside it
 * in **its own schema**. A row in the control-plane `workspace_databases`
 * table with a non-null `database_url` points a workspace at dedicated
 * hardware; NULL means the shared default. All data-plane access goes through
 * `dataDbForWorkspace()` so the rest of the codebase never has to know either
 * which database or which schema a workspace lives in.
 *
 * ## Why the schema is set on the connection, not on the query
 *
 * DESIGN-STORAGE.md §9b assumed schema-per-workspace would need the same
 * call-site sweep as the other two storage steps — every query taking its
 * table object from a resolver instead of a module import, ~70 sites. Measured
 * rather than assumed, that turns out to be unnecessary: drizzle emits table
 * names **unqualified** (`select "id" from "widgets"`), so a `search_path` set
 * when the connection opens routes every existing query, unchanged.
 *
 * The hazard with `search_path` is a pooled connection carrying one
 * workspace's setting into another workspace's query. That is designed out
 * here rather than guarded against: **the pool is keyed by (schema, url)**, so
 * a connection belonging to workspace A's pool is only ever handed to
 * workspace A's queries, and no code path changes a live connection's
 * `search_path`. A probe with two pools and forty interleaved queries
 * confirmed it before this was written.
 */
import { eq } from "drizzle-orm";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres, { type Sql } from "postgres";
import { controlSchema, dataSchema } from "@simitless/core";
import { env } from "../config";
import { controlDb } from "./control";

export type DataDb = PostgresJsDatabase<typeof dataSchema>;

export interface DataConnection {
  sql: Sql;
  db: DataDb;
  /** The Postgres schema this connection is pinned to. */
  schema: string;
}

/**
 * The schema holding a workspace's data.
 *
 * The workspace id, used verbatim. It is a TypeID — `ws_` followed by base32,
 * so lowercase letters, digits and one underscore, starting with a letter —
 * which is already a legal unquoted identifier, already carries a prefix that
 * says what it is, and at 31 characters is well inside Postgres's 63-byte
 * limit. Deriving rather than storing means there is no second source of truth
 * to drift and no extra lookup on the hot path.
 */
export function schemaForWorkspace(workspaceId: string): string {
  if (!/^ws_[a-z0-9]{1,55}$/.test(workspaceId)) {
    // Everything reaching here comes from a TypeID column, so this is a
    // programming error rather than user input — but the result is
    // interpolated into DDL, so it is checked rather than trusted.
    throw new Error(`refusing to build a schema name from "${workspaceId}"`);
  }
  return workspaceId;
}

/**
 * How many workspace pools to keep, and how large each may grow.
 *
 * A pool per workspace is what makes `search_path` safe here, and it is also
 * the cost: connections scale with the number of workspaces *touched*, not
 * with traffic. The first full e2e run after this change exhausted Postgres's
 * 100-connection default — ~50 workspaces × a default pool of 10 — and the
 * suite failed in a way that looked like unrelated flakiness.
 *
 * Two bounds fix it, and both are about active workspaces rather than total
 * ones: each pool is small, and idle connections are given back quickly, so a
 * workspace nobody is using holds nothing. The cache is then capped and
 * evicts least-recently-used, which bounds the worst case even when a burst
 * touches thousands of workspaces at once.
 */
const POOL_MAX = env.DB_POOL_MAX;
const POOL_IDLE_SECONDS = 20;
/**
 * 16 × 4 = 64 connections at the absolute worst, which fits inside Postgres's
 * 100-connection default with room for the control plane and for `psql`. Sized
 * against that limit rather than against a guess at how many workspaces are
 * busy: the cache exists to make repeat requests cheap, not to hold every
 * tenant open.
 */
const MAX_POOLS = 16;

/** Insertion-ordered, so the first key is the least recently used. */
const connections = new Map<string, DataConnection>();

function touch(key: string, connection: DataConnection): void {
  connections.delete(key);
  connections.set(key, connection);
}

/** Close the least recently used pools until the cache is within its cap. */
function evictExcess(): void {
  while (connections.size > MAX_POOLS) {
    const oldest = connections.keys().next();
    if (oldest.done) return;
    const evicted = connections.get(oldest.value)!;
    connections.delete(oldest.value);
    // Let in-flight queries finish; a rejected promise here would surface as a
    // random 500 on an unrelated request.
    void evicted.sql.end().catch(() => {});
  }
}

/** A pooled connection to `url`, pinned to `schema`. */
export function dataConnectionFor(url: string, schema: string): DataConnection {
  const key = `${schema} ${url}`;
  const existing = connections.get(key);
  if (existing) {
    touch(key, existing);
    return existing;
  }
  {
    const sql = postgres(url, {
      onnotice: () => {},
      max: POOL_MAX,
      idle_timeout: POOL_IDLE_SECONDS,
      // Applied by the server when the connection opens, and never changed
      // afterwards.
      //
      // `public` is deliberately NOT on the path. Leaving it there would mean
      // a workspace whose schema was never provisioned silently resolves to
      // whatever `public` holds — every such workspace sharing one set of
      // tables, appearing to work perfectly. That is precisely the "silently
      // reads another workspace's data" failure DESIGN-STORAGE.md §9b calls
      // worse than a crash. With the schema alone, an unprovisioned workspace
      // fails loudly on its first query. `pg_catalog` is always implicitly
      // searched, so built-ins still resolve.
      connection: { search_path: schema },
    });
    const connection: DataConnection = { sql, db: drizzle(sql, { schema: dataSchema }), schema };
    connections.set(key, connection);
    evictExcess();
    return connection;
  }
}

/** The data-plane URL a workspace's data lives in (shared default, or its own). */
export async function dataUrlForWorkspace(workspaceId: string): Promise<string> {
  const rows = await controlDb
    .select({ databaseUrl: controlSchema.workspaceDatabases.databaseUrl })
    .from(controlSchema.workspaceDatabases)
    .where(eq(controlSchema.workspaceDatabases.workspaceId, workspaceId))
    .limit(1);
  return rows[0]?.databaseUrl ?? env.DATA_DATABASE_URL;
}

export async function dataDbForWorkspace(workspaceId: string): Promise<DataConnection> {
  return dataConnectionFor(await dataUrlForWorkspace(workspaceId), schemaForWorkspace(workspaceId));
}

/** Every distinct data-plane URL currently in use (for migrations, shutdown). */
export async function allDataDatabaseUrls(): Promise<string[]> {
  const rows = await controlDb
    .select({ databaseUrl: controlSchema.workspaceDatabases.databaseUrl })
    .from(controlSchema.workspaceDatabases);
  const urls = new Set<string>([env.DATA_DATABASE_URL]);
  for (const row of rows) if (row.databaseUrl) urls.add(row.databaseUrl);
  return [...urls];
}

/**
 * Run `visit` once per workspace, against that workspace's schema.
 *
 * For the sweeps that used to run once per *database*: the retention cleanup,
 * the workflow scheduler, the sitemap, the admin totals. This is the honest
 * cost of schema-per-workspace — a query that scanned one shared table now
 * visits N schemas, so the shape went from O(databases) to O(workspaces).
 *
 * **It deliberately does not use the pool cache.** The first attempt did, and
 * the full e2e run died with "sorry, too many clients already": a sweep is the
 * one caller that touches *every* workspace, so pooling per workspace means
 * opening a pool per workspace — exactly the fan-out the cache is sized to
 * avoid. Instead each workspace gets a single-connection client that is closed
 * before the next one opens, so a sweep costs one connection at a time no
 * matter how many tenants exist.
 *
 * One workspace's failure does not stop the sweep: an unprovisioned or
 * half-deleted schema should not silently cancel the retention pass for
 * everyone else. Failures are returned rather than thrown so the caller can
 * report them.
 */
export async function forEachWorkspace(
  visit: (workspaceId: string, db: DataDb) => Promise<void>,
): Promise<{ visited: number; failures: { workspaceId: string; error: unknown }[] }> {
  const rows = await controlDb
    .select({ id: controlSchema.workspaces.id })
    .from(controlSchema.workspaces);
  const failures: { workspaceId: string; error: unknown }[] = [];
  let visited = 0;
  for (const row of rows) {
    const url = await dataUrlForWorkspace(row.id);
    const sql = postgres(url, {
      max: 1,
      onnotice: () => {},
      connection: { search_path: schemaForWorkspace(row.id) },
    });
    try {
      await visit(row.id, drizzle(sql, { schema: dataSchema }));
      visited++;
    } catch (error) {
      failures.push({ workspaceId: row.id, error });
    } finally {
      await sql.end().catch(() => {});
    }
  }
  return { visited, failures };
}

/**
 * The statements that read one table across many schemas: a `UNION ALL` of
 * `select(…)` per schema, in batches.
 *
 * Batched because a statement naming a thousand tables is one Postgres has to
 * plan in one go; a hundred at a time keeps each plan small and the number of
 * round trips still two orders of magnitude under one-per-workspace.
 *
 * The schema and table names are interpolated — they have to be, an
 * identifier cannot be a bound parameter — so both are checked here rather
 * than trusted: a schema through `schemaForWorkspace`, the table against a
 * plain identifier.
 */
export function crossSchemaStatements(
  schemas: readonly string[],
  table: string,
  select: (qualifiedTable: string) => string,
  batchSize = 100,
): string[] {
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(table)) {
    throw new Error(`refusing to read across schemas from "${table}"`);
  }
  const statements: string[] = [];
  for (let start = 0; start < schemas.length; start += batchSize) {
    statements.push(
      schemas
        .slice(start, start + batchSize)
        .map((schema) => select(`"${schemaForWorkspace(schema)}"."${table}"`))
        .join(" UNION ALL "),
    );
  }
  return statements;
}

/**
 * Run the batches of `crossSchemaStatements`, and when one fails, read that
 * batch again a schema at a time and leave out whichever cannot be read.
 *
 * A workspace is provisioned by running the data migrations in order, and
 * each is visible as it lands: for a moment a new workspace has an
 * `applications` table from the first migration, with the `uuid` ids it was
 * created with and none of the columns added since. The catalogue says the
 * table is there. A `UNION ALL` that includes it fails as a whole — "UNION
 * types text and uuid cannot be matched" — and took the sitemap down with it
 * for every other workspace, whenever a crawler arrived while somebody was
 * signing up. Found by the end-to-end suite on two workers, the first time
 * the two happened to coincide (2026-11-16).
 *
 * The workspace left out has, by construction, nothing to report yet: it is
 * half-made or half-gone. Retrying one at a time costs a statement per schema
 * for one batch, on the rare request that meets one.
 *
 * `run` is the only thing here that touches a database, so the rest can be
 * tested without one.
 */
export async function readSchemasTolerantly<Row>(
  run: (statement: string) => Promise<Row[]>,
  schemas: readonly string[],
  table: string,
  select: (qualifiedTable: string) => string,
  batchSize = 100,
  /**
   * Told each schema that was left out. For a caller that acts on what it
   * reads: a sitemap missing one workspace is a smaller sitemap, but a
   * schedule scan missing one is a run that did not happen, and that has to
   * be said somewhere (B118).
   */
  onUnreadable?: (schema: string) => void,
): Promise<Row[]> {
  // One statement per schema, which is also what checks the names.
  return unionTolerantly(
    run,
    crossSchemaStatements(schemas, table, select, 1),
    batchSize,
    onUnreadable && ((index) => onUnreadable(schemas[index] as string)),
  );
}

/**
 * The same, for selects that are not one table per schema: `parts` is one
 * complete `SELECT` per workspace, however it was built. A batch is their
 * `UNION ALL`; a batch that fails is run a part at a time and the part that
 * cannot be read is left out.
 *
 * The caller builds the parts and so the caller answers for what is
 * interpolated into them.
 */
export async function unionTolerantly<Row>(
  run: (statement: string) => Promise<Row[]>,
  parts: readonly string[],
  batchSize = 100,
  /** Told the place in `parts` of each one that could not be read. */
  onUnreadable?: (index: number) => void,
): Promise<Row[]> {
  const rows: Row[] = [];
  for (let start = 0; start < parts.length; start += batchSize) {
    const batch = parts.slice(start, start + batchSize);
    try {
      rows.push(...(await run(batch.join(" UNION ALL "))));
    } catch {
      for (const [offset, part] of batch.entries()) {
        try {
          rows.push(...(await run(part)));
        } catch {
          // This is the one. Everybody else's rows are still wanted.
          onUnreadable?.(start + offset);
        }
      }
    }
  }
  return rows;
}

/**
 * Read one table across **every** workspace, in a few statements rather than
 * one connection per workspace.
 *
 * `forEachWorkspace` below is the right tool for a sweep that *changes*
 * something in each workspace, rarely: the nightly retention pass. It is the
 * wrong one for anything that only reads, whoever is waiting: it opens and
 * closes a connection per workspace, so its cost is a connection handshake
 * times the number of tenants. That is what `/sitemap.xml` did — a public,
 * unauthenticated URL — and it is how the end-to-end suite found it: by the
 * 581st test the database held some seven hundred workspaces and the sitemap
 * took over a minute.
 *
 * This comment used to say it was right for any sweep on a timer. The two
 * schedule scans were that, once a minute each, and at 582 workspaces one of
 * them took 24 seconds to find out that almost nothing was due (B118).
 *
 * Here: one control query for who lives where, then per data database one
 * connection, one catalogue query for which of those schemas actually have
 * the table, and a `UNION ALL` over the rest — read through
 * `readSchemasTolerantly`, because having the table is not the same as having
 * it in today's shape.
 *
 * `select` must be a plain `SELECT` with no parameters. It is given the
 * quoted, schema-qualified table to read from.
 */
export async function readAcrossWorkspaces<Row extends Record<string, unknown>>(
  table: string,
  select: (qualifiedTable: string) => string,
  /** Told each workspace whose table was there and could not be read. */
  onUnreadable?: (workspaceId: string) => void,
): Promise<Row[]> {
  const rows: Row[] = [];
  await forEachDataDatabase(async (run, workspaceIds) => {
    rows.push(
      ...(await readSchemasTolerantly<Row>(
        run as (statement: string) => Promise<Row[]>,
        await schemasHaving(run, table, workspaceIds),
        table,
        select,
        undefined,
        onUnreadable,
      )),
    );
  });
  return rows;
}

/** A statement run on one data database; the rows it returns. */
export type RunOnDatabase = (
  statement: string,
  parameters?: (string | string[])[],
) => Promise<Record<string, unknown>[]>;

/** Which of `workspaceIds` have `table` in their schema on this database. */
export async function schemasHaving(
  run: RunOnDatabase,
  table: string,
  workspaceIds: readonly string[],
): Promise<string[]> {
  const present = await run(
    "SELECT table_schema FROM information_schema.tables WHERE table_name = $1 AND table_schema = ANY($2)",
    [table, [...workspaceIds]],
  );
  return present.map((row) => String(row.table_schema));
}

/**
 * Visit each data **database** once, with the workspaces that live in it —
 * the unit a cross-workspace read is actually paid in. One control query for
 * who lives where, one connection per database, closed when the visit ends.
 *
 * Almost every deployment has exactly one. A workspace given its own
 * database (`workspace_databases`) is another.
 */
export async function forEachDataDatabase(
  visit: (run: RunOnDatabase, workspaceIds: string[]) => Promise<void>,
): Promise<void> {
  const placements = await controlDb
    .select({
      id: controlSchema.workspaces.id,
      databaseUrl: controlSchema.workspaceDatabases.databaseUrl,
    })
    .from(controlSchema.workspaces)
    .leftJoin(
      controlSchema.workspaceDatabases,
      eq(controlSchema.workspaceDatabases.workspaceId, controlSchema.workspaces.id),
    );
  const byDatabase = new Map<string, string[]>();
  for (const { id, databaseUrl } of placements) {
    const url = databaseUrl ?? env.DATA_DATABASE_URL;
    byDatabase.set(url, [...(byDatabase.get(url) ?? []), id]);
  }
  for (const [url, workspaceIds] of byDatabase) {
    const sql = postgres(url, { max: 1, onnotice: () => {} });
    try {
      await visit(
        async (statement, parameters = []) =>
          (await sql.unsafe(statement, parameters)) as unknown as Record<string, unknown>[],
        workspaceIds,
      );
    } finally {
      await sql.end().catch(() => {});
    }
  }
}

/**
 * Drop every pooled connection for one workspace's schema.
 *
 * Called after the schema is dropped: a pool whose `search_path` names a
 * schema that no longer exists answers every query with "relation does not
 * exist", which reads like a platform fault rather than a deleted workspace.
 */
export async function closeWorkspaceConnections(workspaceId: string): Promise<void> {
  const prefix = `${schemaForWorkspace(workspaceId)} `;
  const doomed = [...connections.entries()].filter(([key]) => key.startsWith(prefix));
  for (const [key] of doomed) connections.delete(key);
  await Promise.all(doomed.map(([, connection]) => connection.sql.end()));
}

export async function closeDataConnections(): Promise<void> {
  await Promise.all([...connections.values()].map((c) => c.sql.end()));
  connections.clear();
}
