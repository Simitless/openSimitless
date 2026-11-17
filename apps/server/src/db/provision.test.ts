import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";
import { applyMigrations, loadDataMigrations, migrateSchema } from "./provision";

/**
 * Provisioning a workspace, against a real Postgres.
 *
 * What is asserted here cannot be seen from the migrations' text or from the
 * schema they end with: it is about what *another connection* sees while a
 * workspace is being made. That is where the sitemap met a workspace whose
 * `applications` table existed and still had `uuid` ids (B91).
 */

const url =
  process.env.DATA_DATABASE_URL ?? "postgres://simitless:simitless@localhost:5433/simitless_data";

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
const admin = reachable ? postgres(url, { max: 2, onnotice: () => {} }) : null;
const made: string[] = [];

/** A schema name nothing else uses; dropped when the file is done. */
function throwaway(label: string): string {
  const name = `prov_${label}_${process.pid}_${Math.random().toString(36).slice(2, 8)}`;
  made.push(name);
  return name;
}

afterAll(async () => {
  for (const schema of made) await admin?.unsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  await admin?.end({ timeout: 5 });
});

/** What somebody else can see of a schema right now. */
async function glimpse(schema: string): Promise<{ tables: number; idType: string | null }> {
  const [counted] = await admin!<{ tables: number }[]>`
    SELECT count(*)::int AS tables FROM information_schema.tables WHERE table_schema = ${schema}
  `;
  const [id] = await admin!<{ data_type: string }[]>`
    SELECT data_type FROM information_schema.columns
    WHERE table_schema = ${schema} AND table_name = 'applications' AND column_name = 'id'
  `;
  return { tables: counted?.tables ?? 0, idType: id?.data_type ?? null };
}

// Each test builds one or two whole schemas — thirty-odd migrations each —
// and does it while every other test file is running, and in CI on a shared
// runner. The default five seconds is for tests that do not touch a database.
describe.skipIf(!reachable)("provisioning a workspace", { timeout: 60_000 }, () => {
  it("is never seen half-made by another connection", async () => {
    const schema = throwaway("watched");
    const seen: { tables: number; idType: string | null }[] = [];
    let provisioning = true;
    const watching = (async () => {
      while (provisioning) seen.push(await glimpse(schema));
    })();

    await migrateSchema(url, schema);
    provisioning = false;
    await watching;
    const finished = await glimpse(schema);

    // The watcher has to have been looking while it happened, or the
    // assertions below pass by having seen nothing.
    expect(seen.length).toBeGreaterThan(5);
    expect(finished.tables).toBeGreaterThan(10);
    expect(finished.idType).toBe("text");

    // Nothing, or all of it. The first migration creates `applications` with
    // uuid ids and a later one makes them text; a reader that arrives in
    // between meets a table that exists in the wrong shape.
    const partial = seen.filter((look) => look.tables !== 0 && look.tables !== finished.tables);
    expect(partial).toEqual([]);
    expect(seen.filter((look) => look.idType === "uuid")).toEqual([]);
  });
  /** Every column and index of a schema, with the schema's own name taken out. */
  async function shapeOf(schema: string): Promise<{ columns: string[]; indexes: string[] }> {
    const columns = await admin!<{ line: string }[]>`
      SELECT table_name || '.' || column_name || ' ' || data_type || ' ' || is_nullable
             || ' ' || coalesce(column_default, '-') AS line
      FROM information_schema.columns WHERE table_schema = ${schema}
      ORDER BY table_name, ordinal_position
    `;
    const indexes = await admin!<{ line: string }[]>`
      SELECT indexdef AS line FROM pg_indexes WHERE schemaname = ${schema} ORDER BY indexname
    `;
    const anonymous = (line: string) => line.split(schema).join("SCHEMA");
    return {
      columns: columns.map((row) => anonymous(row.line)),
      indexes: indexes.map((row) => anonymous(row.line)),
    };
  }

  it("builds, in one transaction, the schema that migration by migration builds", async () => {
    const migrations = await loadDataMigrations();
    const atOnce = throwaway("atonce");
    await applyMigrations(url, atOnce, migrations);

    // The other way in: a schema that already has its first migration, which
    // is what an existing workspace is, takes the rest one at a time.
    const stepwise = throwaway("stepwise");
    await applyMigrations(url, stepwise, migrations.slice(0, 1));
    await applyMigrations(url, stepwise, migrations);

    const built = await shapeOf(atOnce);
    expect(built.columns.length).toBeGreaterThan(50);
    expect(built).toEqual(await shapeOf(stepwise));

    const recorded = (schema: string) =>
      admin!.unsafe<{ name: string }[]>(`SELECT name FROM "${schema}"._migrations ORDER BY name`);
    const names = migrations.map((migration) => ({ name: migration.name }));
    expect([...(await recorded(atOnce))]).toEqual(names);
    expect([...(await recorded(stepwise))]).toEqual(names);
  });

  it("leaves nothing behind when a new workspace's migrations fail part-way", async () => {
    const schema = throwaway("failed");
    await expect(
      applyMigrations(url, schema, [
        { name: "0001_first.sql", body: "CREATE TABLE made_first (id text PRIMARY KEY)" },
        { name: "0002_broken.sql", body: "SELECT 1 / 0" },
      ]),
    ).rejects.toThrow(/division by zero/);

    const [found] = await admin!<{ present: number }[]>`
      SELECT count(*)::int AS present FROM information_schema.schemata WHERE schema_name = ${schema}
    `;
    // Not a schema stopped at its first migration: no schema.
    expect(found?.present).toBe(0);
  });

  it("keeps what an upgrade had applied when a later migration fails", async () => {
    const schema = throwaway("upgraded");
    const first = { name: "0001_first.sql", body: "CREATE TABLE made_first (id text PRIMARY KEY)" };
    const second = { name: "0002_second.sql", body: "CREATE TABLE made_second (id text)" };
    await applyMigrations(url, schema, [first]);

    await expect(
      applyMigrations(url, schema, [
        first,
        second,
        { name: "0003_broken.sql", body: "SELECT 1 / 0" },
        { name: "0004_never.sql", body: "CREATE TABLE never_made (id text)" },
      ]),
    ).rejects.toThrow(/division by zero/);

    // The upgrade stopped where it failed, and what came before it stayed:
    // an existing workspace is not rolled back to where it started.
    const applied = await admin!.unsafe<{ name: string }[]>(
      `SELECT name FROM "${schema}"._migrations ORDER BY name`,
    );
    expect(applied.map((row) => row.name)).toEqual([first.name, second.name]);
    expect((await glimpse(schema)).tables).toBe(3); // _migrations and the two made
  });

  it("upgrades once when two migrators reach the same workspace", async () => {
    const schema = throwaway("raced");
    const migrations = await loadDataMigrations();
    await applyMigrations(url, schema, migrations.slice(0, 1));
    // Two deploys' sweeps, or a sweep and a server starting up.
    await Promise.all([
      applyMigrations(url, schema, migrations),
      applyMigrations(url, schema, migrations),
    ]);
    const applied = await admin!.unsafe<{ name: string }[]>(
      `SELECT name FROM "${schema}"._migrations`,
    );
    expect(applied).toHaveLength(migrations.length);
  });

  it("finds the work done when the same workspace is provisioned twice at once", async () => {
    const schema = throwaway("twice");
    const migrations = await loadDataMigrations();
    await Promise.all([
      applyMigrations(url, schema, migrations),
      applyMigrations(url, schema, migrations),
    ]);
    const applied = await admin!.unsafe<{ name: string }[]>(
      `SELECT name FROM "${schema}"._migrations`,
    );
    expect(applied).toHaveLength(migrations.length);
  });
});
