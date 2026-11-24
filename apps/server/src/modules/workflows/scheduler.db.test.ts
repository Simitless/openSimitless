import { controlSchema, dataSchema, newId } from "@simitless/core";
import { eq } from "drizzle-orm";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { controlDb } from "../../db/control";
import { dropWorkspaceSchema, provisionWorkspace } from "../../db/provision";
import { dataDbForWorkspace, readAcrossWorkspaces } from "../../db/routing";
import { scheduledConnectorsSelect } from "../connectors/scheduler";
import { enabledWorkflowsSelect } from "./scheduler";

/**
 * B118 — the two schedule scans against a real Postgres.
 *
 * They used to read each workspace through its own connection and Drizzle;
 * they now read all of them in one statement written by hand. The risk in
 * that is a row that comes back a different shape: a column the scan reads
 * under one name and the statement returns under another, a JSON column as
 * text, a timestamp as a string. So this asks both ways for the same rows
 * and holds the new answer to the old one.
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
const { workspaces } = controlSchema;
const { applications, types, workflows, connectors } = dataSchema;

const made: string[] = [];
async function aWorkspace(): Promise<string> {
  const id = newId("workspace");
  await controlDb.insert(workspaces).values({ id, name: "Scan test", slug: `scan-${id}` });
  made.push(id);
  await provisionWorkspace(id);
  return id;
}

afterAll(async () => {
  for (const id of made) {
    await dropWorkspaceSchema(id).catch(() => {});
    await controlDb.delete(workspaces).where(eq(workspaces.id, id));
  }
});

describe.skipIf(!reachable)(
  "the schedule scans read every workspace at once",
  { timeout: 120_000 },
  () => {
    let first = "";
    let second = "";
    const appId = newId("application");
    const typeId = newId("type");

    beforeAll(async () => {
      first = await aWorkspace();
      second = await aWorkspace();
      const one = (await dataDbForWorkspace(first)).db;
      const two = (await dataDbForWorkspace(second)).db;
      // A workflow and a connector both belong to an app, and a connector to
      // a table of it.
      for (const [db, workspaceId] of [
        [one, first],
        [two, second],
      ] as const) {
        await db.insert(applications).values({ id: appId, workspaceId, slug: "app", name: "App" });
        await db
          .insert(types)
          .values({ id: typeId, workspaceId, appId, kind: "object", name: "Table" });
      }
      await one.insert(workflows).values([
        {
          workspaceId: first,
          appId,
          name: "Every morning",
          enabled: true,
          trigger: { kind: "schedule", cron: "0 9 * * *", typeId },
          actions: [{ kind: "createEntry", config: { typeId, data: { a: "ran" } } }],
        },
        // Switched off: the scan must not be handed it at all.
        {
          workspaceId: first,
          appId,
          name: "Paused",
          enabled: false,
          trigger: { kind: "schedule", cron: "0 9 * * *" },
          actions: [],
        },
      ]);
      await two.insert(workflows).values({
        workspaceId: second,
        appId,
        name: "On a new record",
        enabled: true,
        trigger: { kind: "entry.created", typeId },
        actions: [],
      });
      await one.insert(connectors).values([
        {
          workspaceId: first,
          appId,
          typeId,
          kind: "http",
          config: { url: "https://example.test/rows", schedule: "0 2 * * *" },
          lastSyncAt: new Date("2026-11-20T02:00:00Z"),
        },
        // No schedule: synced by hand, and none of the scan's business.
        { workspaceId: first, appId, typeId, kind: "http", config: {} },
      ]);
      await two.insert(connectors).values({
        workspaceId: second,
        appId,
        typeId,
        kind: "http",
        config: { schedule: "*/5 * * * *" },
      });
    });

    const mine = <Row extends { workspaceId: string }>(rows: Row[]) =>
      rows
        .filter((row) => row.workspaceId === first || row.workspaceId === second)
        .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));

    it("finds the enabled workflows of every workspace, as the per-workspace read did", async () => {
      const swept = mine(
        await readAcrossWorkspaces<{ workspaceId: string } & Record<string, unknown>>(
          "workflows",
          enabledWorkflowsSelect,
        ),
      );

      const columns = {
        id: workflows.id,
        workspaceId: workflows.workspaceId,
        appId: workflows.appId,
        name: workflows.name,
        enabled: workflows.enabled,
        trigger: workflows.trigger,
        actions: workflows.actions,
      };
      const visited = mine([
        ...(await (
          await dataDbForWorkspace(first)
        ).db
          .select(columns)
          .from(workflows)
          .where(eq(workflows.enabled, true))),
        ...(await (
          await dataDbForWorkspace(second)
        ).db
          .select(columns)
          .from(workflows)
          .where(eq(workflows.enabled, true))),
      ]);

      expect(swept).toEqual(visited);
      expect(swept.map((row) => row.name).sort()).toEqual(["Every morning", "On a new record"]);
      // Objects, not the text of them: the scan reads `trigger.kind`.
      expect(swept.find((row) => row.name === "Every morning")?.trigger).toEqual({
        kind: "schedule",
        cron: "0 9 * * *",
        typeId,
      });
    });

    it("finds the connectors that have a schedule, with when each last synced", async () => {
      const swept = mine(
        await readAcrossWorkspaces<{ workspaceId: string } & Record<string, unknown>>(
          "connectors",
          scheduledConnectorsSelect,
        ),
      );
      expect(swept.map((row) => [row.workspaceId, row.kind, row.typeId, row.appId])).toEqual(
        mine([
          { workspaceId: first, kind: "http", typeId, appId },
          { workspaceId: second, kind: "http", typeId, appId },
        ]).map((row) => [row.workspaceId, row.kind, row.typeId, row.appId]),
      );
      const nightly = swept.find((row) => row.workspaceId === first);
      expect(nightly?.config).toEqual({ url: "https://example.test/rows", schedule: "0 2 * * *" });
      // A moment, so `since` is that moment and not the start of time.
      expect(new Date(nightly?.lastSyncAt as Date).toISOString()).toBe("2026-11-20T02:00:00.000Z");
      expect(swept.find((row) => row.workspaceId === second)?.lastSyncAt).toBeNull();
    });

    it("says which workspace it could not read, and still reads the rest", async () => {
      // A table in the catalogue that is not the shape the others are, as one
      // is for a moment while a workspace is being made.
      const broken = await aWorkspace();
      const { sql } = await dataDbForWorkspace(broken);
      await sql.unsafe("ALTER TABLE workflows ALTER COLUMN enabled TYPE text USING enabled::text");

      const unreadable: string[] = [];
      const swept = await readAcrossWorkspaces<{ workspaceId: string } & Record<string, unknown>>(
        "workflows",
        enabledWorkflowsSelect,
        (workspaceId) => unreadable.push(workspaceId),
      );
      expect(unreadable).toEqual([broken]);
      expect(
        mine(swept)
          .map((row) => row.name)
          .sort(),
      ).toEqual(["Every morning", "On a new record"]);
    });
  },
);
