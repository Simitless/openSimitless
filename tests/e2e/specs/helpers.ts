import { type APIRequestContext, expect, request as pwRequest } from "@playwright/test";

/** The API runs on :3001; the web app (baseURL in the config) on :5173. */
export const API_BASE = "http://localhost:3001";

let counter = 0;
function unique(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now()}-${counter}`;
}

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "x"
  );
}

export interface AuthedApi {
  api: APIRequestContext;
  email: string;
  password: string;
}

/** Create a fresh account and return an API context carrying its session cookie. */
export async function signUp(): Promise<AuthedApi> {
  const email = `${unique("e2e")}@example.com`;
  const password = "a-strong-password-1";
  const api = await pwRequest.newContext({ baseURL: API_BASE });
  const res = await api.post("/api/auth/sign-up/email", {
    data: { email, password, name: "E2E User" },
  });
  expect(res.ok(), `sign-up failed: ${res.status()} ${await res.text()}`).toBeTruthy();
  return { api, email, password };
}

async function postJson<T>(api: APIRequestContext, path: string, data: unknown): Promise<T> {
  const res = await api.post(path, { data });
  expect(res.ok(), `POST ${path} failed: ${res.status()} ${await res.text()}`).toBeTruthy();
  return (await res.json()) as T;
}

export async function createWorkspace(api: APIRequestContext, name = unique("WS")) {
  return postJson<{ id: string; name: string }>(api, "/api/workspaces", {
    name,
    slug: slugify(name),
  });
}

export async function createApp(api: APIRequestContext, workspaceId: string, name = unique("App")) {
  return postJson<{ id: string; name: string; slug: string }>(
    api,
    `/api/workspaces/${workspaceId}/applications`,
    { name, slug: slugify(name) },
  );
}

export async function createTable(
  api: APIRequestContext,
  workspaceId: string,
  appId: string,
  name = unique("Table"),
) {
  return postJson<{ id: string }>(api, `/api/workspaces/${workspaceId}/applications/${appId}/types`, {
    kind: "object",
    name,
  });
}

/** Add a field to a table; pass config for e.g. `{ unique: true }`. */
export async function createField(
  api: APIRequestContext,
  workspaceId: string,
  appId: string,
  typeId: string,
  kind: string,
  name: string,
  config: Record<string, unknown> = {},
) {
  return postJson<{ id: string }>(api, `/api/workspaces/${workspaceId}/applications/${appId}/types`, {
    parentId: typeId,
    kind,
    name,
    config,
  });
}

export function entryPath(workspaceId: string, appId: string): string {
  return `/api/workspaces/${workspaceId}/applications/${appId}/entries`;
}

/** Convenience: sign up and build a workspace → app → table in one call. */
export async function freshApp() {
  const { api, email } = await signUp();
  const ws = await createWorkspace(api);
  const app = await createApp(api, ws.id);
  const table = await createTable(api, ws.id, app.id);
  return { api, email, workspaceId: ws.id, appId: app.id, tableId: table.id };
}
