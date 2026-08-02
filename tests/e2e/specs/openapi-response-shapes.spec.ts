import { expect, test } from "@playwright/test";
import {
  applicationListItemSchema,
  applicationSchema,
  typeSchema,
  workspaceSchema,
  workspaceWithRoleSchema,
} from "@simitless/core";
import { z } from "zod";
import { createApp, createTable, createWorkspace, signUp } from "./helpers";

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
