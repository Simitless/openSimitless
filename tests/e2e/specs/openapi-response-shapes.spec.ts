import { expect, test } from "@playwright/test";
import {
  applicationListItemSchema,
  applicationSchema,
  backlinkGroupSchema,
  entryDetailSchema,
  entryHistoryItemSchema,
  entryIdsListSchema,
  entryLookupItemSchema,
  entryResolvedListSchema,
  entrySchema,
  issueReportSchema,
  recalculateResultSchema,
  typeSchema,
  workspaceSchema,
  workspaceWithRoleSchema,
} from "@simitless/core";
import { z } from "zod";
import {
  createApp,
  createField,
  createTable,
  createWorkspace,
  entryPath,
  oneEntryPath,
  signUp,
} from "./helpers";

/**
 * OpenAPI P3's `zodResponse` schemas are purely descriptive — Fastify never
 * validates or serializes against them (see `modules/openapi.ts`'s own doc
 * comment: "these keys are inert to Fastify"). Nothing else would catch the
 * published document drifting from what a handler actually returns, so this
 * fetches the REAL response from each newly-documented endpoint and parses
 * it against the exact same schema the document publishes.
 */
function expectMatchesSchema(schema: z.ZodType, value: unknown, label: string) {
  const result = schema.safeParse(value);
  expect(
    result.success,
    result.success
      ? ""
      : `${label} did not match its published OpenAPI schema:\n` +
          `${JSON.stringify(result.error.issues, null, 2)}\n\nActual value:\n${JSON.stringify(value, null, 2)}`,
  ).toBe(true);
}

test("workspace responses match their published schemas", async () => {
  const { api } = await signUp();

  const workspace = await createWorkspace(api);
  expectMatchesSchema(workspaceSchema, workspace, "POST /workspaces");

  const list = await (await api.get("/api/workspaces")).json();
  expectMatchesSchema(z.array(workspaceWithRoleSchema), list, "GET /workspaces");

  const got = await (await api.get(`/api/workspaces/${workspace.id}`)).json();
  expectMatchesSchema(workspaceSchema, got, "GET /workspaces/:id");

  const patched = await (
    await api.patch(`/api/workspaces/${workspace.id}`, { data: { name: "Renamed workspace" } })
  ).json();
  expectMatchesSchema(workspaceSchema, patched, "PATCH /workspaces/:id");
});

test("application responses match their published schemas", async () => {
  const { api } = await signUp();
  const workspace = await createWorkspace(api);

  const app = await createApp(api, workspace.id);
  expectMatchesSchema(applicationSchema, app, "POST .../applications");

  const list = await (await api.get(`/api/workspaces/${workspace.id}/applications`)).json();
  expectMatchesSchema(z.array(applicationListItemSchema), list, "GET .../applications");

  const patched = await (
    await api.patch(`/api/workspaces/${workspace.id}/applications/${app.id}`, {
      data: { name: "Renamed app" },
    })
  ).json();
  expectMatchesSchema(applicationListItemSchema, patched, "PATCH .../applications/:id");
});

test("type responses match their published schemas", async () => {
  const { api } = await signUp();
  const workspace = await createWorkspace(api);
  const app = await createApp(api, workspace.id);

  const table = await createTable(api, workspace.id, app.id);
  expectMatchesSchema(typeSchema, table, "POST .../types");

  const list = await (
    await api.get(`/api/workspaces/${workspace.id}/applications/${app.id}/types`)
  ).json();
  expectMatchesSchema(z.array(typeSchema), list, "GET .../types");

  const patched = await (
    await api.patch(`/api/workspaces/${workspace.id}/applications/${app.id}/types/${table.id}`, {
      data: { name: "Renamed table" },
    })
  ).json();
  expectMatchesSchema(typeSchema, patched, "PATCH .../types/:id");
});

/**
 * entries.ts is the "design pass" DECISIONS.md flagged as deferred out of the
 * workspace/application/type sweep — its list endpoint alone has three
 * response shapes depending on query params. Every one of its endpoints is
 * exercised here, not just the create/update pair the other tests cover.
 */
test("entry responses match their published schemas", async () => {
  const { api } = await signUp();
  const workspace = await createWorkspace(api);
  const app = await createApp(api, workspace.id);
  const table = await createTable(api, workspace.id, app.id);
  const name = await createField(api, workspace.id, app.id, table.id, "text", "Name");
  const friend = await createField(api, workspace.id, app.id, table.id, "objectselect", "Friend", {
    targetTypeId: table.id,
  });

  const first = await (
    await api.post(entryPath(workspace.id, app.id), {
      data: { typeId: table.id, data: { [name.id]: "Ada" } },
    })
  ).json();
  expectMatchesSchema(entrySchema, first, "POST .../entries");

  const second = await (
    await api.post(entryPath(workspace.id, app.id), {
      data: { typeId: table.id, data: { [name.id]: "Grace", [friend.id]: first.id } },
    })
  ).json();
  expectMatchesSchema(entrySchema, second, "POST .../entries (with a relation value)");

  const bareList = await (
    await api.get(`${entryPath(workspace.id, app.id)}?typeId=${table.id}`)
  ).json();
  expectMatchesSchema(z.array(entrySchema), bareList, "GET .../entries");

  const resolvedList = await (
    await api.get(`${entryPath(workspace.id, app.id)}?typeId=${table.id}&resolve=refs`)
  ).json();
  expectMatchesSchema(entryResolvedListSchema, resolvedList, "GET .../entries?resolve=refs");

  const idsList = await (
    await api.get(`${entryPath(workspace.id, app.id)}?typeId=${table.id}&idsOnly=1`)
  ).json();
  expectMatchesSchema(entryIdsListSchema, idsList, "GET .../entries?idsOnly=1");

  const lookup = await (
    await api.get(
      `/api/workspaces/${workspace.id}/applications/${app.id}/entries-lookup?typeId=${table.id}`,
    )
  ).json();
  expectMatchesSchema(z.array(entryLookupItemSchema), lookup, "GET .../entries-lookup");

  const issues = await (
    await api.get(
      `/api/workspaces/${workspace.id}/applications/${app.id}/entries/issues?typeId=${table.id}`,
    )
  ).json();
  expectMatchesSchema(issueReportSchema, issues, "GET .../entries/issues");

  const detail = await (
    await api.get(oneEntryPath(workspace.id, app.id, table.id, second.id))
  ).json();
  expectMatchesSchema(entryDetailSchema, detail, "GET .../entries/:id");

  const backlinks = await (
    await api.get(`${entryPath(workspace.id, app.id)}/${first.id}/backlinks?typeId=${table.id}`)
  ).json();
  expectMatchesSchema(z.array(backlinkGroupSchema), backlinks, "GET .../entries/:id/backlinks");

  const patched = await (
    await api.patch(oneEntryPath(workspace.id, app.id, table.id, second.id), {
      data: { data: { [name.id]: "Grace Hopper" } },
    })
  ).json();
  expectMatchesSchema(entrySchema, patched, "PATCH .../entries/:id");

  const history = await (
    await api.get(`${entryPath(workspace.id, app.id)}/${second.id}/history`)
  ).json();
  expectMatchesSchema(z.array(entryHistoryItemSchema), history, "GET .../entries/:id/history");

  const historyId = (history as { id: string }[])[0]?.id;
  const restored = await (
    await api.post(`${entryPath(workspace.id, app.id)}/${second.id}/restore/${historyId}`)
  ).json();
  expectMatchesSchema(entrySchema, restored, "POST .../entries/:id/restore/:historyId");

  const recalculated = await (
    await api.post(
      `/api/workspaces/${workspace.id}/applications/${app.id}/types/${table.id}/recalculate`,
    )
  ).json();
  expectMatchesSchema(recalculateResultSchema, recalculated, "POST .../types/:id/recalculate");
});
