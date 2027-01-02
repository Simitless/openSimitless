import { controlSchema, dataSchema, newId, type StoredData } from "@simitless/core";
import type { ConnectorPlugin, PluginRegistry, RemoteRecord } from "@simitless/plugin-sdk";
import { eq } from "drizzle-orm";
import postgres from "postgres";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { controlDb } from "../../db/control";
import { dropWorkspaceSchema, provisionWorkspace } from "../../db/provision";
import { type DataConnection, dataDbForWorkspace } from "../../db/routing";
import { registry } from "../../plugins";
import { entryTableFor } from "../entries/entryTable";
import { createTypeTable, tableNameForType } from "../entries/typeTables";
import type { FieldRow } from "../entries/validate";
import { runConnectorExclusive } from "../jobLock";
import { syncConnector } from "./sync";

/**
 * B173 — whole runs, against a real Postgres and a service that lives in this
 * file. It behaves as services do rather than as one would like: it leaves
 * blanks out of its answers, takes spaces off, and refuses what it does not
 * like.
 */

const url =
  process.env.DATA_DATABASE_URL ?? "postgres://simitless:simitless@localhost:5433/simitless_data";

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
const { applications, types, connectors, connectorLinks } = dataSchema;

function pretendService() {
  const records = new Map<string, Record<string, unknown>>();
  let next = 1;
  let writes = 0;
  const answer = (id: string): RemoteRecord => ({
    id,
    values: Object.fromEntries(
      Object.entries(records.get(id) ?? {}).filter(([, value]) => value !== null && value !== ""),
    ),
  });
  const store = (id: string, values: Record<string, unknown>) => {
    writes++;
    if (values.Name === "refuse me") throw new Error("Name is not allowed");
    const tidy = Object.entries(values).map(([key, value]) => [
      key,
      typeof value === "string" ? value.trim() : value,
    ]);
    records.set(id, { ...records.get(id), ...Object.fromEntries(tidy) });
    return answer(id);
  };
  const plugin: ConnectorPlugin = {
    kind: "test-service",
    label: "Test service",
    fetchRows: async () => [],
    twoWay: {
      fetchRecords: async () => [...records.keys()].map(answer),
      createRecord: async (_, values) => store(`r${next++}`, values),
      updateRecord: async (_, id, values) => store(id, values),
    },
  };
  return {
    records,
    plugin,
    add: (values: Record<string, unknown>) => {
      const id = `r${next++}`;
      records.set(id, values);
      return id;
    },
    writes: () => writes,
  };
}

const made: string[] = [];
afterAll(async () => {
  for (const id of made) {
    await dropWorkspaceSchema(id).catch(() => {});
    await controlDb.delete(workspaces).where(eq(workspaces.id, id));
  }
});

describe.skipIf(!reachable)("keeping a table and a service in step", { timeout: 120_000 }, () => {
  const [email, name, phone] = ["Email", "Name", "Phone"].map((label, index) => ({
    id: newId("type"),
    kind: label === "Email" ? "email" : "text",
    name: label,
    config: {},
    storageKey: "abc"[index] ?? "",
  })) as [FieldRow, FieldRow, FieldRow];
  const fields = [email, name, phone];

  let connection: DataConnection;
  let service: ReturnType<typeof pretendService>;
  let connector: Parameters<typeof syncConnector>[2];
  let table: string;

  beforeEach(async () => {
    const workspaceId = newId("workspace");
    const appId = newId("application");
    const typeId = newId("type");
    await controlDb
      .insert(workspaces)
      .values({ id: workspaceId, name: "Two way", slug: `two-${workspaceId}` });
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
    table = `"${connection.schema}"."${tableNameForType(typeId)}"`;
    connector = {
      id: newId("connector"),
      workspaceId,
      appId,
      typeId,
      kind: "test-service",
      config: {
        matchFieldId: email.id,
        twoWay: {
          prefer: "there",
          fields: fields.map((field) => ({
            fieldId: field.id,
            column: field.name,
            direction: "both",
          })),
        },
      },
    };
    await connection.db.insert(connectors).values(connector);
    service = pretendService();
  });

  const run = (options?: { preview?: boolean }) => {
    const stand = Object.create(registry) as PluginRegistry;
    stand.getConnector = () => service.plugin;
    return syncConnector(connection.db, stand, connector, fields, options);
  };
  const addHere = async (data: Record<string, unknown>) => {
    const id = newId("entry");
    await connection.db.insert(entryTableFor(connector.typeId)).values({
      id,
      workspaceId: connector.workspaceId,
      appId: connector.appId,
      data: data as unknown as StoredData,
    });
    return id;
  };
  const setHere = async (id: string, data: Record<string, unknown>) => {
    const entries = entryTableFor(connector.typeId);
    await connection.db
      .update(entries)
      .set({ data: data as unknown as StoredData })
      .where(eq(entries.id, id));
  };
  const here = async () =>
    (
      await connection.sql.unsafe<{ data: Record<string, unknown> }[]>(
        `SELECT data FROM ${table} ORDER BY data->>'a'`,
      )
    ).map((row) => row.data);
  const settled = { inserted: 0, updated: 0, sentNew: 0, sentChanged: 0, conflicts: 0, failed: 0 };

  it("brings both sides together, carries later changes, and then is quiet", async () => {
    const ada = await addHere({ a: "ada@x.org", b: "Ada  " });
    await addHere({ a: "grace@x.org", b: "Grace" });
    const remoteAda = service.add({ Email: "Ada@x.org", Phone: "1" });
    service.add({ Email: "joan@x.org", Name: "Joan" });

    const preview = await run({ preview: true });
    expect(preview).toMatchObject({ inserted: 1, updated: 1, sentNew: 1, sentChanged: 1 });
    expect(service.writes()).toBe(0);
    expect(await here()).toHaveLength(2);
    expect(await connection.db.select().from(connectorLinks)).toEqual([]);

    // The addresses differ by case: the service's stands, as preferred.
    expect(await run()).toMatchObject({ inserted: 1, updated: 1, sentNew: 1, sentChanged: 1 });
    expect(await here()).toEqual([
      { a: "Ada@x.org", b: "Ada  ", c: "1" },
      { a: "grace@x.org", b: "Grace" },
      { a: "joan@x.org", b: "Joan" },
    ]);
    expect(service.records.get(remoteAda)?.Name).toBe("Ada");
    expect(service.records.size).toBe(3);
    // The service took the spaces off. That is its way, not a change.
    expect(await run()).toMatchObject(settled);

    await setHere(ada, { a: "Ada@x.org", b: "Ada L.", c: "1" });
    service.records.set(remoteAda, { Email: "Ada@x.org", Name: "Ada", Phone: "" });
    expect(await run()).toMatchObject({ ...settled, updated: 1, sentChanged: 1 });
    expect((await here())[0]).toEqual({ a: "Ada@x.org", b: "Ada L." });
    expect(service.records.get(remoteAda)?.Name).toBe("Ada L.");
    expect(await run()).toMatchObject(settled);
  });

  describe("a link to a record of another table", () => {
    let companyTypeId: string;
    const company = async (remoteId: string | null) => {
      const entryId = newId("entry");
      await connection.db.insert(entryTableFor(companyTypeId)).values({
        id: entryId,
        workspaceId: connector.workspaceId,
        appId: connector.appId,
        data: {} as StoredData,
      });
      if (remoteId) await know(entryId, remoteId);
      return entryId;
    };
    let companies: string;
    const know = (entryId: string, remoteId: string) =>
      connection.db.insert(connectorLinks).values({ connectorId: companies, remoteId, entryId });
    const linked = (kind: string): FieldRow[] => [
      ...fields,
      {
        id: "typ_works_at",
        kind,
        name: "Works at",
        config: { targetTypeId: companyTypeId },
        storageKey: "d",
      },
    ];
    const runLinked = (kind = "multiselect") => {
      const stand = Object.create(registry) as PluginRegistry;
      stand.getConnector = () => service.plugin;
      return syncConnector(connection.db, stand, connector, linked(kind));
    };
    const remote = (id: string) => service.records.get(id)?.Companies;

    beforeEach(async () => {
      companyTypeId = newId("type");
      companies = newId("connector");
      const { workspaceId, appId } = connector;
      await connection.db
        .insert(types)
        .values({ id: companyTypeId, workspaceId, appId, kind: "object", name: "Companies" });
      await createTypeTable(connection.sql, connection.schema, companyTypeId);
      await connection.db.insert(connectors).values({
        id: companies,
        workspaceId,
        appId,
        typeId: companyTypeId,
        kind: "test-service",
        config: { twoWay: { prefer: "there", fields: [] } },
      });
      (connector.config.twoWay as { fields: unknown[] }).fields.push({
        fieldId: "typ_works_at",
        column: "Companies",
        direction: "both",
      });
    });

    it("travels both ways, and is then quiet", async () => {
      const [acme, bolt] = [await company("c1"), await company("c2")];
      const ada = service.add({ Email: "ada@x.org", Companies: ["c1"] });
      await addHere({ a: "grace@x.org", d: [bolt] });
      expect(await runLinked()).toMatchObject({ inserted: 1, sentNew: 1, failed: 0 });
      expect((await here()).map((row) => row.d)).toEqual([[acme], [bolt]]);
      expect(remote("r2")).toEqual(["c2"]);
      expect(await runLinked()).toMatchObject(settled);

      service.records.set(ada, { Email: "ada@x.org", Companies: ["c2", "c1"] });
      expect(await runLinked()).toMatchObject({ ...settled, updated: 1 });
      expect((await here())[0]?.d).toEqual([acme, bolt].sort());
      service.records.set(ada, { Email: "ada@x.org" });
      expect(await runLinked()).toMatchObject({ ...settled, updated: 1 });
      expect((await here())[0]?.d).toBeUndefined();
      expect(await runLinked()).toMatchObject(settled);
    });

    it("loses nothing that only one side can name, and brings it once both can", async () => {
      const [acme, local] = [await company("c1"), await company(null)];
      const grace = await addHere({ a: "ada@x.org" });
      service.add({ Email: "ada@x.org", Companies: ["c9"] });
      expect(await runLinked()).toMatchObject(settled);

      // A company the service does not have, and one it does.
      await setHere(grace, { a: "ada@x.org", d: [local, acme] });
      expect(await runLinked()).toMatchObject({ ...settled, sentChanged: 1 });
      expect(remote("r1")).toEqual(["c1", "c9"]);
      expect(await runLinked()).toMatchObject(settled);

      // Changed there: the local one stays here.
      service.records.set("r1", { Email: "ada@x.org", Companies: ["c9"] });
      expect(await runLinked()).toMatchObject({ ...settled, updated: 1 });
      expect((await here())[0]?.d).toEqual([local]);

      // Both become known.
      const nine = await company("c9");
      await know(local, "c5");
      await runLinked();
      expect((await here())[0]?.d).toEqual([nine, local].sort());
      expect(new Set(remote("r1") as string[])).toEqual(new Set(["c5", "c9"]));
      expect(await runLinked()).toMatchObject(settled);
    });

    it("leaves alone a field for one record that has several there", async () => {
      const acme = await company("c1");
      await company("c2");
      await addHere({ a: "ada@x.org", d: acme });
      service.add({ Email: "ada@x.org", Companies: ["c1", "c2"] });
      const result = await runLinked("objectselect");
      expect(result).toMatchObject({ failed: 1, sentChanged: 0, updated: 0 });
      expect(result.errors[0]).toMatch(/Works at.*several/);
      expect(remote("r1")).toEqual(["c1", "c2"]);
      service.records.set("r1", { Email: "ada@x.org", Companies: ["c2"] });
      await runLinked("objectselect");
      expect((await here())[0]?.d).not.toBe(acme);
      expect(await runLinked("objectselect")).toMatchObject(settled);
    });

    it("does not start when the other table is not kept in step", async () => {
      await connection.db.delete(connectors).where(eq(connectors.id, companies));
      await expect(runLinked()).rejects.toThrow(/Works at/);
    });
  });

  it("spreads no deletion, and does not bring the record back", async () => {
    const ada = await addHere({ a: "ada@x.org" });
    await addHere({ a: "grace@x.org" });
    await run();
    await connection.sql.unsafe(`DELETE FROM ${table} WHERE id = '${ada}'`);
    const grace = [...service.records].find(([, values]) => values.Email === "grace@x.org")?.[0];
    service.records.delete(grace ?? "");
    expect(await run()).toMatchObject({ ...settled, gone: 2 });
    expect(await run()).toMatchObject({ ...settled, gone: 0 });
    expect(await here()).toEqual([{ a: "grace@x.org" }]);
    expect([...service.records.values()]).toEqual([{ Email: "ada@x.org" }]);

    // Added again by hand: the same person, tied to the record that stayed.
    await addHere({ a: "ada@x.org", b: "Ada" });
    expect(await run()).toMatchObject({ ...settled, sentChanged: 1 });
    expect(service.records.size).toBe(1);
  });

  it("survives a service that answers with nothing for once", async () => {
    await addHere({ a: "ada@x.org", b: "Ada" });
    await run();
    const kept = new Map(service.records);
    service.records.clear();
    expect(await run()).toMatchObject({ ...settled, gone: 1 });
    for (const [id, values] of kept) service.records.set(id, values);
    expect(await run()).toMatchObject(settled);
    expect(await here()).toHaveLength(1);
  });

  it("does not add twice what was saved before the run stopped", async () => {
    await addHere({ a: "ada@x.org" });
    await run();
    // As after a crash between the service's save and ours.
    await connection.db.delete(connectorLinks);
    expect(await run()).toMatchObject(settled);
    expect(service.records.size).toBe(1);
    expect(await connection.db.select().from(connectorLinks)).toHaveLength(1);
  });

  it("reports what is refused on either side, and tries again", async () => {
    const ada = await addHere({ a: "ada@x.org", b: "refuse me" });
    service.add({ Email: "not an address", Name: "Odd" });
    const first = await run();
    expect(first).toMatchObject({ failed: 2, inserted: 0, sentNew: 0 });
    expect(first.errors).toContain("Name is not allowed");
    await setHere(ada, { a: "ada@x.org", b: "Ada" });
    expect(await run()).toMatchObject({ sentNew: 1, failed: 1 });
  });

  it("stops writing when the service refuses everything", async () => {
    for (let index = 0; index < 9; index++) await addHere({ a: `p${index}@x.org`, b: "refuse me" });
    expect(await run()).toMatchObject({ failed: 5, waiting: 4 });
    expect(service.writes()).toBe(5);
  });

  it("runs once at a time", async () => {
    const inside = await runConnectorExclusive(connector.id, () =>
      runConnectorExclusive(connector.id, async () => "twice"),
    );
    expect(inside).toEqual({ ran: true, value: { ran: false } });
  });

  it("forgets its links with the connector", async () => {
    await addHere({ a: "ada@x.org" });
    await run();
    await connection.db.delete(connectors).where(eq(connectors.id, connector.id));
    expect(await connection.db.select().from(connectorLinks)).toEqual([]);
  });
});
