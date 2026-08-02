import { OPEN_CAPABILITIES } from "@simitless/core";
import type { FastifyInstance } from "fastify";
import { buildOpenApiDocument } from "../modules/openapi";
import { registry } from "../plugins";

export default async function metaRoutes(app: FastifyInstance) {
  app.get("/health", async () => ({
    ok: true,
    service: "simitless-server",
    // Deploy identification (legacy lastDeployedDate).
    version: process.env.npm_package_version ?? "dev",
    sha: process.env.GIT_SHA ?? null,
  }));

  /**
   * The machine-readable API contract (OpenAPI 3.1), derived from the routes
   * this server actually serves. Public: it describes the shape of the API,
   * never any data, and a client generator or MCP tool needs it before it can
   * authenticate.
   */
  app.get("/openapi.json", async (request, reply) => {
    reply.header("Content-Type", "application/json; charset=utf-8");
    const forwardedProto = (request.headers["x-forwarded-proto"] as string | undefined)
      ?.split(",")[0]
      ?.trim();
    const origin = `${forwardedProto ?? request.protocol}://${request.headers.host ?? "localhost"}`;
    return buildOpenApiDocument({
      version: process.env.npm_package_version ?? "dev",
      serverUrl: origin,
      // Per-kind value and config components (DESIGN-FIELD-TYPES.md §6). Read
      // from the live registry, so a deployment with extra plugins documents
      // them and one without does not promise them.
      fieldTypes: registry.listFieldTypes(),
    });
  });

  /** Field types available on this deployment (from the plugin registry). */
  app.get("/meta/field-types", async () => {
    return registry.listFieldTypes().map((fieldType) => ({
      kind: fieldType.kind,
      name: fieldType.name,
      operators: fieldType.operators,
    }));
  });

  app.get("/meta/plugins", async () => {
    return registry.listPlugins().map((plugin) => ({
      name: plugin.name,
      version: plugin.version,
      fieldTypes: (plugin.fieldTypes ?? []).map((f) => f.kind),
    }));
  });

  /** Available export formats (M44 exporters). */
  app.get("/meta/exporters", async () => {
    return registry.listExporters().map((exporter) => ({
      kind: exporter.kind,
      label: exporter.label,
      app: typeof exporter.exportApp === "function",
    }));
  });

  /**
   * Available workflow actions (M44 P1), with what each needs configured.
   *
   * The workflow editor renders from this rather than from a hard-coded list,
   * which is what lets a deployment that installs a Slack-action package get it
   * in the picker without a UI change — and what M45's visual editor will build
   * each step's form from.
   */
  app.get("/meta/workflow-actions", async () => {
    return registry.listWorkflowActions().map((action) => ({
      kind: action.kind,
      label: action.label,
      configFields: action.configFields ?? [],
    }));
  });

  /**
   * Available workflow triggers (M44 P1) — what can start a workflow here.
   *
   * `events` and `scheduled` are facts the editor cannot derive: a trigger with
   * neither is one only a person starts, which is what "Manual" is and what a
   * third-party trigger may also be.
   */
  app.get("/meta/workflow-triggers", async () => {
    return registry.listWorkflowTriggers().map((trigger) => ({
      kind: trigger.kind,
      label: trigger.label,
      configFields: trigger.configFields ?? [],
      events: trigger.events ?? [],
      scheduled: typeof trigger.isDue === "function",
    }));
  });

  /** Available data connectors (M39). */
  app.get("/meta/connectors", async () => {
    return registry.listConnectors().map((connector) => ({
      kind: connector.kind,
      label: connector.label,
    }));
  });

  /** Grantable capabilities for custom roles (M56); commercial ones excluded. */
  app.get("/meta/capabilities", async () => OPEN_CAPABILITIES);
}
