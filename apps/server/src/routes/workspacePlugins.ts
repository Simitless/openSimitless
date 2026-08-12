import {
  controlSchema,
  externalPluginManifestSchema,
  manifestOffersSomething,
} from "@simitless/core";
import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  currentUserId,
  requireCapability,
  requireUser,
  requireWorkspaceMember,
} from "../auth/session";
import { controlDb } from "../db/control";
import { logAction } from "../modules/audit";

const { workspacePlugins } = controlSchema;

/**
 * B42 — installing third-party plugins into a workspace at runtime.
 *
 * The server's role here is deliberately small: it stores a shape-validated
 * manifest and lists it back. It never fetches the manifest URL (the
 * installing admin's browser does — see `externalPlugin.ts` in core for the
 * trust model, and why that leaves no SSRF surface at all), and it never
 * executes anything a manifest names. The pages a manifest points at run in
 * members' browsers, inside a sandboxed iframe.
 *
 * Install is `workspace.edit`: deciding what code every member's browser will
 * run next to their data is a workspace-settings act, the same weight as
 * changing the default zone or the profile. Listing is plain membership —
 * every member's client needs the manifests to offer the views.
 */

const installSchema = z.object({
  /** Where the browser fetched it — provenance, and future update checks. */
  url: z
    .string()
    .max(2000)
    .refine((value) => {
      try {
        const protocol = new URL(value).protocol;
        return protocol === "https:" || protocol === "http:";
      } catch {
        return false;
      }
    }, "must be an absolute http(s) URL"),
  manifest: externalPluginManifestSchema,
});

const installedPluginSchema = z.object({
  id: z.string(),
  name: z.string(),
  url: z.string(),
  manifest: externalPluginManifestSchema,
  createdAt: z.string(),
});

export default async function workspacePluginRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);

  const base = "/workspaces/:workspaceId/plugins";

  app.get(
    base,
    {
      schema: {
        summary: "List installed plugins",
        description: "Runtime-installed third-party plugins whose views this workspace offers.",
        zodResponse: { 200: z.object({ plugins: z.array(installedPluginSchema) }) },
      },
    },
    async (request) => {
      const { workspaceId } = request.params as { workspaceId: string };
      const rows = await controlDb
        .select()
        .from(workspacePlugins)
        .where(eq(workspacePlugins.workspaceId, workspaceId))
        .orderBy(workspacePlugins.createdAt);
      return {
        plugins: rows.map((row) => ({
          id: row.id,
          name: row.name,
          url: row.url,
          manifest: row.manifest,
          createdAt: row.createdAt.toISOString(),
        })),
      };
    },
  );

  app.post(
    base,
    {
      preHandler: requireCapability("workspace.edit"),
      schema: {
        summary: "Install a plugin",
        description:
          "Store a manifest the caller's browser fetched. Reinstalling the same " +
          "manifest name replaces the stored snapshot.",
        zodBody: installSchema,
        zodResponse: { 201: installedPluginSchema },
      },
    },
    async (request, reply) => {
      const { workspaceId } = request.params as { workspaceId: string };
      const body = installSchema.parse(request.body);
      // Shape is the schema's job; "offers nothing" is a cross-field rule and
      // lives outside it, so the OpenAPI document keeps a plain object shape.
      if (!manifestOffersSomething(body.manifest))
        return reply.code(400).send({ error: "manifest offers no views and no widgets" });
      // Replace-on-reinstall via the unique (workspace, name) index: an admin
      // reviewing a new version of a manifest should not need an uninstall
      // step that briefly breaks every perspective using the plugin's views.
      const [row] = await controlDb
        .insert(workspacePlugins)
        .values({
          workspaceId,
          name: body.manifest.name,
          url: body.url,
          manifest: body.manifest,
          createdBy: currentUserId(request),
        })
        .onConflictDoUpdate({
          target: [workspacePlugins.workspaceId, workspacePlugins.name],
          set: {
            url: body.url,
            manifest: body.manifest,
            createdBy: currentUserId(request),
            createdAt: new Date(),
          },
        })
        .returning();
      if (!row) return reply.code(500).send({ error: "install failed" });
      logAction({
        userId: currentUserId(request),
        workspaceId,
        kind: "plugin.installed",
        detail: { name: row.name, url: row.url, version: body.manifest.version },
      });
      return reply.code(201).send({
        id: row.id,
        name: row.name,
        url: row.url,
        manifest: row.manifest,
        createdAt: row.createdAt.toISOString(),
      });
    },
  );

  app.delete(
    `${base}/:pluginId`,
    {
      preHandler: requireCapability("workspace.edit"),
      schema: {
        summary: "Uninstall a plugin",
        description:
          "Remove an installed plugin. Perspectives using its views fall back " +
          "to a plugin-missing notice; no data is touched.",
        zodResponse: { 200: z.object({ ok: z.literal(true) }) },
      },
    },
    async (request, reply) => {
      const { workspaceId, pluginId } = request.params as {
        workspaceId: string;
        pluginId: string;
      };
      const [removed] = await controlDb
        .delete(workspacePlugins)
        .where(
          and(eq(workspacePlugins.workspaceId, workspaceId), eq(workspacePlugins.id, pluginId)),
        )
        .returning({ name: workspacePlugins.name });
      if (!removed) return reply.code(404).send({ error: "plugin not found" });
      logAction({
        userId: currentUserId(request),
        workspaceId,
        kind: "plugin.uninstalled",
        detail: { name: removed.name },
      });
      return { ok: true };
    },
  );
}
