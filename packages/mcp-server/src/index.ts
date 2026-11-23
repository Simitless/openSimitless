#!/usr/bin/env node
/**
 * Simitless MCP server (M34): exposes a Simitless instance to AI agents via
 * the Model Context Protocol (stdio). Every tool call goes through the
 * platform's REST API with a personal API token, so permissions, validation,
 * history and quotas apply exactly as they do for humans.
 *
 * Configuration (environment):
 *   SIMITLESS_URL    base URL of the instance (default http://localhost:3001)
 *   SIMITLESS_TOKEN  personal API token (create one on the account page)
 *
 * Claude Desktop / Claude Code example:
 *   { "mcpServers": { "simitless": {
 *       "command": "npx", "args": ["-y", "@simitless/mcp-server"],
 *       "env": { "SIMITLESS_URL": "https://your-instance",
 *                "SIMITLESS_TOKEN": "sim_…" } } } }
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { entityId } from "./ids.js";

const BASE_URL = (process.env.SIMITLESS_URL ?? "http://localhost:3001").replace(/\/$/, "");
const TOKEN = process.env.SIMITLESS_TOKEN ?? "";

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${BASE_URL}/api${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Simitless API ${response.status}: ${text.slice(0, 500)}`);
  }
  return (text ? JSON.parse(text) : undefined) as T;
}

const asText = (value: unknown) => ({
  content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }],
});

const server = new McpServer({ name: "simitless", version: "0.1.0" });

// ---- discovery --------------------------------------------------------------

server.tool(
  "list_workspaces",
  "List the workspaces the token's user belongs to (id, name, role).",
  {},
  async () => asText(await api("/workspaces")),
);

server.tool(
  "list_apps",
  "List the applications of a workspace.",
  { workspaceId: entityId("workspace") },
  async ({ workspaceId }) => asText(await api(`/workspaces/${workspaceId}/applications`)),
);

server.tool(
  "get_app_schema",
  "The full schema tree of an app: tables (kind 'object'), their fields (kind/name/config) and nested sub-tables. Field ids are the keys used in record data.",
  { workspaceId: entityId("workspace"), appId: entityId("application") },
  async ({ workspaceId, appId }) =>
    asText(await api(`/workspaces/${workspaceId}/applications/${appId}/types`)),
);

server.tool(
  "list_field_kinds",
  "Every field kind THIS deployment registers, with the filter operators each supports. Call it before designing a schema rather than assuming a vocabulary: field kinds are plugins, so a deployment can carry more or fewer than the stock set.",
  {},
  async () => asText(await api("/meta/field-types")),
);

// ---- building apps ----------------------------------------------------------

server.tool(
  "create_workspace",
  "Create a new workspace.",
  {
    name: z.string().min(1).max(200),
    slug: z
      .string()
      .regex(/^[a-z0-9-]+$/)
      .max(100),
  },
  async ({ name, slug }) =>
    asText(await api("/workspaces", { method: "POST", body: JSON.stringify({ name, slug }) })),
);

server.tool(
  "create_app",
  "Create an empty application in a workspace.",
  {
    workspaceId: entityId("workspace"),
    name: z.string().min(1).max(200),
    slug: z
      .string()
      .regex(/^[a-z0-9-]+$/)
      .max(100),
  },
  async ({ workspaceId, name, slug }) =>
    asText(
      await api(`/workspaces/${workspaceId}/applications`, {
        method: "POST",
        body: JSON.stringify({ name, slug }),
      }),
    ),
);

server.tool(
  "import_app_definition",
  "Create a COMPLETE app in one call from a portable definition: {version:1, name, icon?, types:[{id,parentId,kind,name,config,sortOrder}], perspectives:[], dashboards:[], workflows:[]}. Tables are types with kind 'object' (parentId null for a root table, a table id to nest it as a sub-table); every other kind is a field whose parentId is its table. Ids are placeholders you invent (t1, f2) — the platform mints real typed ids (typ_01k2m9…) on import and rewrites every reference to them, including relation targetTypeId, view configs, {{fieldId}} templates and formulas, which is why a relation between two NEW tables only works when both travel in one call. perspectives set a table's default view (kanban, calendar, gallery…); workflows carry automations, with the trigger flat ({kind,typeId}) and each action nested ({kind,config}). This is the preferred way for an agent to generate a whole app.",
  { workspaceId: entityId("workspace"), definition: z.record(z.string(), z.unknown()) },
  async ({ workspaceId, definition }) =>
    asText(
      await api(`/workspaces/${workspaceId}/applications/import`, {
        method: "POST",
        body: JSON.stringify(definition),
      }),
    ),
);

server.tool(
  "export_app_definition",
  "Export an app as a portable definition (schema + views + dashboards + workflows, no records) — useful as a template or to study structure before modifying.",
  { workspaceId: entityId("workspace"), appId: entityId("application") },
  async ({ workspaceId, appId }) =>
    asText(await api(`/workspaces/${workspaceId}/applications/${appId}/definition`)),
);

server.tool(
  "create_type",
  "Add one node to an app's schema: a table (kind 'object', parentId null or a table id for nesting) or a field (any field kind, parentId = its table id, config per kind — e.g. {required:true}, {options:[…]} for selects, {targetTypeId} for relations, {formula} for calculations).",
  {
    workspaceId: entityId("workspace"),
    appId: entityId("application"),
    // A *type* id here — the table this node hangs under — unlike `parentId`
    // on a record, which names the parent record.
    parentId: entityId("table").nullable().optional(),
    kind: z.string().max(100),
    name: z.string().min(1).max(300),
    config: z.record(z.string(), z.unknown()).optional(),
  },
  async ({ workspaceId, appId, ...body }) =>
    asText(
      await api(`/workspaces/${workspaceId}/applications/${appId}/types`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
    ),
);

// ---- records ----------------------------------------------------------------

server.tool(
  "list_entries",
  "List records of a table. Optional full-text query q, JSON filters [{fieldId,op,value}], parentId for nested tables. Data is keyed by field id.",
  {
    workspaceId: entityId("workspace"),
    appId: entityId("application"),
    typeId: entityId("table"),
    q: z.string().optional(),
    filters: z.array(z.record(z.string(), z.unknown())).optional(),
    parentId: entityId("record").optional(),
    limit: z.number().int().min(1).max(200).optional(),
  },
  async ({ workspaceId, appId, typeId, q, filters, parentId, limit }) => {
    const params = new URLSearchParams({ typeId });
    if (q) params.set("q", q);
    if (filters) params.set("filters", JSON.stringify(filters));
    if (parentId) params.set("parentId", parentId);
    if (limit) params.set("limit", String(limit));
    return asText(await api(`/workspaces/${workspaceId}/applications/${appId}/entries?${params}`));
  },
);

server.tool(
  "create_entry",
  "Create a record. data maps field ids to values (see get_app_schema for the fields and list_field_kinds for value shapes). parentId is required for nested-table records. A date & time without an offset (2026-08-04T14:00) is read in the workspace's time zone, or UTC if it has none; add Z or an offset (+02:00) to be exact.",
  {
    workspaceId: entityId("workspace"),
    appId: entityId("application"),
    typeId: entityId("table"),
    data: z.record(z.string(), z.unknown()),
    parentId: entityId("record").optional(),
  },
  async ({ workspaceId, appId, ...body }) =>
    asText(
      await api(`/workspaces/${workspaceId}/applications/${appId}/entries`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
    ),
);

server.tool(
  "update_entry",
  "Update fields of a record (partial data, keyed by field id). typeId is the record's table — records live in one table per type, so an id alone does not say where to look. A date & time without an offset is read as for create_entry.",
  {
    workspaceId: entityId("workspace"),
    appId: entityId("application"),
    typeId: entityId("table"),
    entryId: entityId("record"),
    data: z.record(z.string(), z.unknown()),
  },
  async ({ workspaceId, appId, typeId, entryId, data }) =>
    asText(
      await api(
        `/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}?typeId=${typeId}`,
        {
          method: "PATCH",
          body: JSON.stringify({ data }),
        },
      ),
    ),
);

server.tool(
  "delete_entry",
  "Delete a record (nested children cascade). A pre-delete snapshot lands in the record history. typeId is the record's table.",
  {
    workspaceId: entityId("workspace"),
    appId: entityId("application"),
    typeId: entityId("table"),
    entryId: entityId("record"),
  },
  async ({ workspaceId, appId, typeId, entryId }) => {
    await api(
      `/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}?typeId=${typeId}`,
      { method: "DELETE" },
    );
    return asText({ ok: true });
  },
);

async function main() {
  if (!TOKEN) {
    console.error("SIMITLESS_TOKEN is not set — create a token on your account page.");
    process.exit(1);
  }
  await server.connect(new StdioServerTransport());
}

void main();
