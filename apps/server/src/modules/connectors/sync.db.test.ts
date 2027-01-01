import { controlSchema, dataSchema, newId } from "@simitless/core";
import type { ConnectorPlugin, PluginRegistry } from "@simitless/plugin-sdk";
import { asc, eq } from "drizzle-orm";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { controlDb } from "../../db/control";
import { dropWorkspaceSchema, provisionWorkspace } from "../../db/provision";
import { type DataConnection, dataDbForWorkspace } from "../../db/routing";
import { registry } from "../../plugins";
import { createTypeTable, tableNameForType } from "../entries/typeTables";
import type { FieldRow } from "../entries/validate";
import { syncConnector } from "./sync";

/**
 * B154 — what a connector sync leaves in a record's history, against a real
 * Postgres.
 *
 * The end-to-end suite cannot prove this: a sync has to fetch from somewhere,
 * and the only source the suite could serve is on loopback, which the
 * connector's SSRF guard refuses on principle (`connectors.spec.ts` proves the
 * refusal). So the source here is a stand-in plugin handing back fixed rows,
 * and everything after the fetch is the real thing.
 */

const url =
  process.env.DATA_DATABASE_URL ?? "postgres://simitless:simitless@localhost:5433/simitless_data";

/** Skip rather than fail where no database is reachable (CI's `checks` job). */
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
const { workspaces } = controlSchema;
const { applications, types, entriesHistory } = dataSchema;

/** The real registry, with one connector kind whose rows the test chooses. */
function registryServing(rows: () => Record<string, unknown>[]): PluginRegistry {
  const source: ConnectorPlugin = {
    kind: "test-source",
    label: "Test source",
    async fetchRows() {
      return rows();
    },
  } as ConnectorPlugin;
  const stand = Object.create(registry) as PluginRegistry;
  stand.getConnector = (kind: string) =>
    kind === source.kind ? source : registry.getConnector(kind);
  return stand;
}

/** History is written after the response, so wait for the rows to land. */
async function historyOf(connection: DataConnection, entryId: string, count: number) {
  for (let attempt = 0; attempt < 50; attempt++) {
    const rows = await connection.db
      .select()
      .from(entriesHistory)
      .where(eq(entriesHistory.entryId, entryId))
      .orderBy(asc(entriesHistory.changedAt));
    if (rows.length >= count) return rows;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`expected ${count} history rows for ${entryId}`);
}

const made: string[] = [];

afterAll(async () => {
  for (const id of made) {
    await dropWorkspaceSchema(id).catch(() => {});
    await controlDb.delete(workspaces).where(eq(workspaces.id, id));
  }
});

describe.skipIf(!reachable)("a connector sync in a record's history", { timeout: 120_000 }, () => {
  const workspaceId = newId("workspace");
  const appId = newId("application");
  const typeId = newId("type");
  const connectorId = newId("connector");
  const fields: FieldRow[] = [
    { id: newId("type"), kind: "email", name: "Email", config: {}, storageKey: "a" },
    { id: newId("type"), kind: "text", name: "Name", config: {}, storageKey: "b" },
  ];
  let connection: DataConnection;

  beforeAll(async () => {
    await controlDb
      .insert(workspaces)
      .values({ id: workspaceId, name: "Sync history", slug: `sync-${workspaceId}` });
    made.push(workspaceId);
    await provisionWorkspace(workspaceId);
    connection = await dataDbForWorkspace(workspaceId);
    await connection.db
      .insert(applications)
      .values({ id: appId, workspaceId, slug: "app", name: "App" });
    await connection.db
      .insert(types)
      .values({ id: typeId, workspaceId, appId, kind: "object", name: "People" });
    await createTypeTable(connection.sql, connection.schema, typeId);
  });

  it("records a create, a change with the values before it, and nothing for a resend", async () => {
    let name = "Ada";
    const stand = registryServing(() => [{ email: "ada@example.com", name }]);
    const connector = {
      id: connectorId,
      workspaceId,
      appId,
      typeId,
      kind: "test-source",
      config: { matchFieldId: fields[0]?.id },
    };

    const first = await syncConnector(connection.db, stand, connector, fields);
    expect(first).toMatchObject({ inserted: 1, updated: 0 });
    const [created] = await historyOf(connection, await onlyEntryId(), 1);
    expect(created).toMatchObject({
      action: "created",
      changedBy: connectorId,
      viaDomain: null,
      data: { a: "ada@example.com", b: "Ada" },
    });

    // The source resends the same record: an update to the row, not a change
    // to the record, and nothing for the history to say.
    expect(await syncConnector(connection.db, stand, connector, fields)).toMatchObject({
      updated: 1,
    });

    name = "Ada Lovelace";
    expect(await syncConnector(connection.db, stand, connector, fields)).toMatchObject({
      updated: 1,
    });
    const rows = await historyOf(connection, await onlyEntryId(), 2);
    // Two, not three: the resend left none.
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(await historyOf(connection, await onlyEntryId(), 2)).toHaveLength(2);
    expect(rows[1]).toMatchObject({
      action: "updated",
      changedBy: connectorId,
      viaDomain: null,
      // As for a person's edit, the row holds the record BEFORE the change,
      // so that restoring it undoes the sync.
      data: { a: "ada@example.com", b: "Ada" },
    });
  });

  it("leaves what people typed in a column the source does not have", async () => {
    const id = await onlyEntryId();
    const table = `"${connection.schema}"."${tableNameForType(typeId)}"`;
    await connection.sql.unsafe(`UPDATE ${table} SET data = data || '{"c":"call her back"}'`);
    const withNote = [
      ...fields,
      { id: newId("type"), kind: "text", name: "Note", config: {}, storageKey: "c" },
    ] as FieldRow[];
    const stand = registryServing(() => [{ email: "ADA@example.com", name: "Countess" }]);
    const connector = {
      id: connectorId,
      workspaceId,
      appId,
      typeId,
      kind: "test-source",
      config: { matchFieldId: fields[0]?.id },
    };
    expect(await syncConnector(connection.db, stand, connector, withNote)).toMatchObject({
      inserted: 0,
      updated: 1,
    });
    const [row] = await connection.sql.unsafe<{ data: unknown }[]>(
      `SELECT data FROM ${table} WHERE id = '${id}'`,
    );
    expect(row?.data).toEqual({ a: "ADA@example.com", b: "Countess", c: "call her back" });
  });

  async function onlyEntryId(): Promise<string> {
    const found = await connection.sql.unsafe<{ id: string }[]>(
      `SELECT id FROM "${connection.schema}"."${tableNameForType(typeId)}"`,
    );
    expect(found).toHaveLength(1);
    return found[0]?.id ?? "";
  }
});
