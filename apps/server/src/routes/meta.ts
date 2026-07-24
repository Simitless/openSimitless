import type { FastifyInstance } from "fastify";
import { OPEN_CAPABILITIES } from "@simitless/core";
import { registry } from "../plugins";

export default async function metaRoutes(app: FastifyInstance) {
  app.get("/health", async () => ({
    ok: true,
    service: "simitless-server",
    // Deploy identification (legacy lastDeployedDate).
    version: process.env.npm_package_version ?? "dev",
    sha: process.env.GIT_SHA ?? null,
  }));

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
