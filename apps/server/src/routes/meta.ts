import type { FastifyInstance } from "fastify";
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
}
