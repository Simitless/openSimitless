import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";
import type { DataConnection } from "../../db/routing";
import { dropFieldIndexes, ensureFieldIndexes, indexStatesOf } from "./fieldIndexes";
import type { FieldRow } from "./validate";

/**
 * Index builds against a real Postgres (B101).
 *
 * What is asserted here is about two builds at once, which nothing in the
 * shape of an index or its name can show: a `CREATE INDEX CONCURRENTLY` waits
 * for every older transaction to finish, and a second one on the same table
 * is an older transaction waiting for the first one's lock.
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
// As many connections as there are builds below, so nothing here is queued by
// the pool: the builds really do reach Postgres together.
const sql = reachable ? postgres(url, { max: 8, onnotice: () => {} }) : null;
const made: string[] = [];

const TYPE_ID = "typ_01m7t0000000000000000000ta";
const KEYS = ["a", "b", "c", "d", "e", "f"];
const fields: FieldRow[] = KEYS.map((storageKey, index) => ({
  id: `typ_01m7t00000000000000000000${index}`,
  kind: "text",
  name: `Field ${storageKey}`,
  config: {},
  storageKey,
}));

/** A workspace-shaped schema with one table of records, dropped afterwards. */
async function tableOfRecords(label: string, rows: number): Promise<DataConnection> {
  const schema = `ix_${label}_${process.pid}_${Math.random().toString(36).slice(2, 8)}`;
  made.push(schema);
  await sql!.unsafe(`CREATE SCHEMA "${schema}"`);
  await sql!.unsafe(
    `CREATE TABLE "${schema}"."ent_${TYPE_ID}" (id text PRIMARY KEY, data jsonb NOT NULL)`,
  );
  // Enough rows that a build takes long enough for the next to start.
  await sql!.unsafe(
    `INSERT INTO "${schema}"."ent_${TYPE_ID}" (id, data)
     SELECT 'e' || n, jsonb_build_object(${KEYS.map((key) => `'${key}', md5((n * ${key.charCodeAt(0)})::text)`).join(", ")})
     FROM generate_series(1, ${rows}) AS n`,
  );
  return { sql: sql!, schema, db: undefined as never };
}

afterAll(async () => {
  for (const schema of made) await sql?.unsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  await sql?.end({ timeout: 5 });
});

describe.skipIf(!reachable)("index builds that meet", { timeout: 120_000 }, () => {
  it("builds every field's indexes when several are wanted on one table at once", async () => {
    const connection = await tableOfRecords("together", 20_000);

    const outcomes = await Promise.allSettled(
      fields.map((field) => ensureFieldIndexes(connection, field, TYPE_ID)),
    );

    const refused = outcomes
      .filter((outcome): outcome is PromiseRejectedResult => outcome.status === "rejected")
      .map((outcome) => String((outcome.reason as Error)?.message ?? outcome.reason));
    expect(refused).toEqual([]);
    const states = await indexStatesOf(
      connection.sql,
      connection.schema,
      fields.map((field) => field.id),
    );
    expect([...states.values()]).toEqual(fields.map(() => "ready"));
  });

  it("drops one field's indexes while another's are being built", async () => {
    const connection = await tableOfRecords("dropping", 20_000);
    const [first, second] = fields;
    await ensureFieldIndexes(connection, first!, TYPE_ID);

    const outcomes = await Promise.allSettled([
      ensureFieldIndexes(connection, second!, TYPE_ID),
      dropFieldIndexes(connection, first!.id),
    ]);

    expect(outcomes.map((outcome) => outcome.status)).toEqual(["fulfilled", "fulfilled"]);
    const states = await indexStatesOf(connection.sql, connection.schema, [first!.id, second!.id]);
    expect(states.get(first!.id)).toBe("absent");
    expect(states.get(second!.id)).toBe("ready");
  });

  it("waits its turn behind another server's build, and neither is lost", async () => {
    // The other server: its own session, holding the workspace the way a
    // build does, and building an index on the same table meanwhile.
    const connection = await tableOfRecords("servers", 150_000);
    const other = postgres(url, { max: 1, onnotice: () => {} });
    try {
      await other`
        SELECT pg_advisory_lock(hashtext('simitless.index'), hashtext(${connection.schema}))
      `;
      const theirs = other.unsafe(
        `CREATE INDEX CONCURRENTLY "ix_theirs" ON "${connection.schema}"."ent_${TYPE_ID}" ((data->>'f'))`,
      );
      const ours = ensureFieldIndexes(connection, fields[0]!, TYPE_ID);

      // Ours has not started: it is asking for the workspace, not building.
      await new Promise((resolve) => setTimeout(resolve, 400));
      expect(await indexStatesOf(connection.sql, connection.schema, [fields[0]!.id])).toEqual(
        new Map([[fields[0]!.id, "absent"]]),
      );

      // Theirs finishes while ours is still asking. Had ours been *waiting*
      // on the lock, this is where Postgres would have killed one of them.
      await theirs;
      await other`
        SELECT pg_advisory_unlock(hashtext('simitless.index'), hashtext(${connection.schema}))
      `;
      await ours;
    } finally {
      await other.end({ timeout: 5 });
    }

    expect(await indexStatesOf(connection.sql, connection.schema, [fields[0]!.id])).toEqual(
      new Map([[fields[0]!.id, "ready"]]),
    );
    const [theirIndex] = await connection.sql<{ valid: boolean }[]>`
      SELECT i.indisvalid AS valid FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_index i ON i.indexrelid = c.oid
      WHERE n.nspname = ${connection.schema} AND c.relname = 'ix_theirs'
    `;
    expect(theirIndex?.valid).toBe(true);
  });
});
