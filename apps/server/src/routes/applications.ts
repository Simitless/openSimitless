import { createHmac } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { and, desc, eq, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import { idSchema, newId, controlSchema, createApplicationSchema, dataSchema, OBJECT_KIND } from "@simitless/core";
import { registry } from "../plugins";
import { appQuotaError, appUsage } from "../modules/quota";
import { configChainSummary, recordConfigHistory } from "../modules/configHistory";
import { invalidateAppAccessCache, requireAppAccess } from "../auth/appAccess";
import { roleAtLeast } from "../auth/roles";
import {  currentRole,
  currentUserId,
  requireCapability,
  requireRole,
  requireUser,
  requireWorkspaceMember,
} from "../auth/session";
import { env } from "../config";
import { controlDb } from "../db/control";
import { dataDbForWorkspace } from "../db/routing";
import { logAction } from "../modules/audit";
import { encryptSecret } from "../modules/credentials";
import { asAppSmtp, sendViaAppSmtp, verifyAppSmtp } from "../modules/appSmtp";
import { appLockOf, appLockSchema, asAppLock, lockBlocks } from "../modules/appLock";
import { canonicalDigest } from "../modules/certify";
import { purgeApp } from "../modules/purge";
import { nextPastSlugs } from "../modules/slugs";
import { remapIdsInJson } from "../modules/remapIds";
import { bus } from "../realtime";

const { applications, dashboards, perspectives, types, workflows } = dataSchema;

/** How much identity data an open app collects from guests. */
const collectFieldSchema = z.enum(["off", "optional", "required"]);

/**
 * A user-supplied URL that the UI will render as a link or image source. Only
 * http(s) or same-origin relative URLs are allowed — this blocks stored XSS via
 * `javascript:`/`data:` schemes (termsUrl becomes an <a href>, iconUrl an <img
 * src>). Empty/absent is fine.
 */
const safeUrl = (max: number) =>
  z
    .string()
    .max(max)
    .nullable()
    .refine((v) => v === null || v === "" || /^https?:\/\//i.test(v) || v.startsWith("/"), {
      message: "must be an http(s) or relative URL",
    });

/** M52: the app-edition options bag. A PATCH merges these into `config`. */
const appConfigPatchSchema = z
  .object({
    description: z.string().max(2000).nullable(),
    // Rendered into a colour swatch / inline style — keep to a safe charset so
    // it can't break out of the style context.
    brandColor: z
      .string()
      .max(32)
      .regex(/^[#a-zA-Z0-9(),.%\s-]*$/, "invalid colour")
      .nullable(),
    /** Uploaded custom app-icon image URL (overrides the emoji/placeholder). */
    iconUrl: safeUrl(500),
    hideBreadcrumbs: z.boolean(),
    hideFooter: z.boolean(),
    useAppIcon: z.boolean(),
    termsUrl: safeUrl(500),
    welcomeMessage: z.string().max(2000).nullable(),
    collectUserData: z.object({
      name: collectFieldSchema,
      email: collectFieldSchema,
      phone: collectFieldSchema,
    }),
    passphraseSensitive: z.boolean(),
    /** M53: default data-licence id (see the web-side licence catalogue). */
    licence: z.string().max(64).nullable(),
    /** M48: allow external end-users to sign up for a portal to this app. */
    portalSignup: z.boolean(),
    /** M58: content languages records can carry translations for. */
    contentLangs: z.array(z.string().min(2).max(10)).max(24),
  })
  .partial()
  // strip (not strict): an app exported by a NEWER build carrying an extra
  // config key must import/clone by dropping the unknown key, not failing whole.
  .strip();

const updateApplicationSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  slug: z
    .string()
    .min(1)
    .max(100)
    .regex(/^[a-z0-9-]+$/)
    .optional(),
  /** Emoji or short label shown next to the app name. */
  icon: z.string().max(16).nullable().optional(),
  /** Category labels for grouping/filtering the workspace app list. */
  labels: z
    .array(z.string().min(1).max(40))
    .max(20)
    .optional()
    .transform((list) =>
      list === undefined
        ? undefined
        : // Trim, drop blanks, de-duplicate case-insensitively, keep first casing.
          list
            .map((label) => label.trim())
            .filter(
              (label, index, all) =>
                label.length > 0 &&
                all.findIndex((other) => other.toLowerCase() === label.toLowerCase()) === index,
            ),
    ),
  /** Public app flags (M26). */
  open: z.boolean().optional(),
  openPassphrase: z.string().max(300).nullable().optional(),
  openSubmit: z.boolean().optional(),
  /** NULL = every member; array of user ids = only they (+ admins). */
  restrictedTo: z.array(idSchema("user")).max(500).nullable().optional(),
  /** Per-app stylesheet (legacy updateAppCss); "<" is stripped on save. */
  customCss: z.string().max(50_000).nullable().optional(),
  /** M44 app main view (legacy AppViewsConfig): {kind, config}; NULL = "lists". */
  mainView: z
    .object({ kind: z.string().max(50), config: z.record(z.string(), z.unknown()).default({}) })
    .nullable()
    .optional(),
  /** M52 app-edition options (legacy App Edition screen); merged into `config`. */
  config: appConfigPatchSchema.optional(),
});

/** Open-app passphrases are stored hashed (sha256:…), never plaintext. */
export function hashPassphrase(passphrase: string): string {
  return `sha256:${createHmac("sha256", env.BETTER_AUTH_SECRET).update(passphrase).digest("hex")}`;
}

/** Portable app definition (M24 export/import; the M21 template mechanic). */
export const definitionSchema = z.object({
  version: z.literal(1),
  name: z.string().min(1).max(200),
  icon: z.string().max(16).nullable().optional(),
  /** Category labels travel with the app so a clone/template keeps them. */
  labels: z.array(z.string().min(1).max(40)).max(20).default([]),
  types: z
    .array(
      z.object({
        id: z.string(),
        parentId: z.string().nullable(),
        kind: z.string().max(100),
        name: z.string().max(300),
        config: z.record(z.string(), z.unknown()).default({}),
        sortOrder: z.number().int().default(0),
      }),
    )
    .max(2000),
  perspectives: z.array(z.record(z.string(), z.unknown())).max(500).default([]),
  dashboards: z.array(z.record(z.string(), z.unknown())).max(200).default([]),
  workflows: z.array(z.record(z.string(), z.unknown())).max(200).default([]),
  /** M44 app main view; any typeId/dashboardId inside is id-remapped on import. */
  mainView: z
    .object({ kind: z.string().max(50), config: z.record(z.string(), z.unknown()).default({}) })
    .nullable()
    .default(null),
  /** M52 app-edition options bag (description, branding, landing). */
  config: appConfigPatchSchema.nullable().default(null),
});

const smtpSchema = z.object({
  host: z.string().max(300),
  port: z.coerce.number().int().min(1).max(65535).default(587),
  user: z.string().max(300).default(""),
  /** Blank keeps the stored password (so the UI never has to echo it). */
  pass: z.string().max(300).default(""),
});

export default async function applicationRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);

  /**
   * App-count usage vs. the quota in force, so the UI can warn before creation
   * starts failing. Any member may read it (it is their own workspace's usage).
   */
  app.get("/workspaces/:workspaceId/app-usage", async (request) => {
    const { workspaceId } = request.params as { workspaceId: string };
    const { db } = await dataDbForWorkspace(workspaceId);
    return appUsage(db, workspaceId);
  });

  app.get("/workspaces/:workspaceId/applications", async (request) => {
    const { workspaceId } = request.params as { workspaceId: string };
    const { db } = await dataDbForWorkspace(workspaceId);
    const rows = await db
      .select()
      .from(applications)
      .where(eq(applications.workspaceId, workspaceId))
      .orderBy(desc(applications.createdAt));
    // Restricted apps are invisible to members outside their allow-list.
    const isAdmin = roleAtLeast(currentRole(request), "admin");
    const userId = currentUserId(request);
    return rows
      .filter(
        (row) =>
          isAdmin ||
          !Array.isArray(row.restrictedTo) ||
          (row.restrictedTo as string[]).includes(userId),
      )
      .map(({ smtp: _smtp, openPassphrase, ...rest }) => ({
        ...rest,
        hasOpenPassphrase: typeof openPassphrase === "string" && openPassphrase !== "",
      }));
  });

  app.post(
    "/workspaces/:workspaceId/applications",
    // Admin floor by default; an admin can grant "Create apps" to a member
    // through a custom role (M56 additive capabilities), which is the legacy
    // per-capability rights model.
    { preHandler: requireCapability("workspace.createApp") },
    async (request, reply) => {
    const { workspaceId } = request.params as { workspaceId: string };
    const body = createApplicationSchema.parse(request.body);
    const { db } = await dataDbForWorkspace(workspaceId);

    const quotaError = await appQuotaError(db, workspaceId, currentUserId(request));
    if (quotaError) return reply.code(403).send({ error: quotaError });

    const [application] = await db
      .insert(applications)
      .values({ workspaceId, name: body.name, slug: body.slug, createdBy: currentUserId(request) })
      .returning();
    if (!application) throw new Error("insert returned no row");

    bus.publish({ scope: "applications", action: "created", workspaceId, id: application.id });
    recordConfigHistory(db, { workspaceId, appId: application.id, action: "app.created", changedBy: currentUserId(request) });
    return reply.code(201).send(application);
    },
  );

  /** Rename / re-slug / icon (legacy updateAppName/updateAppIcon). Admin+. */
  app.patch(
    "/workspaces/:workspaceId/applications/:appId",
    { preHandler: [requireAppAccess, requireCapability("app.edit")] },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const body = updateApplicationSchema.parse(request.body);
      if (Object.keys(body).length === 0)
        return reply.code(400).send({ error: "nothing to update" });
      if (typeof body.openPassphrase === "string" && body.openPassphrase !== "")
        body.openPassphrase = hashPassphrase(body.openPassphrase);
      if (typeof body.customCss === "string")
        body.customCss = body.customCss.replaceAll("<", "") || null;
      const { db } = await dataDbForWorkspace(workspaceId);
      if (lockBlocks(await appLockOf(db, workspaceId, appId), "config"))
        return reply.code(423).send({ error: "this app is locked — unlock it first" });
      // `config` is an options bag: merge the patch into the stored value so a
      // partial update never clears the other keys. Done atomically in the DB
      // (jsonb `||`) so two concurrent PATCHes can't lose each other's update
      // (the UI fires one PATCH per toggle).
      const { config: configPatch, ...columns } = body;
      let configSet: Record<string, unknown> = {};
      if (configPatch) {
        configSet = {
          config: sql`coalesce(${applications.config}, '{}'::jsonb) || ${JSON.stringify(configPatch)}::jsonb`,
        };
      }
      // Slug change (legacy re-urlid): unique within the workspace against other
      // apps' current AND past slugs; retain the old slug for redirects.
      if (columns.slug !== undefined) {
        const [current] = await db
          .select({ slug: applications.slug, pastSlugs: applications.pastSlugs })
          .from(applications)
          .where(and(eq(applications.workspaceId, workspaceId), eq(applications.id, appId)))
          .limit(1);
        if (!current) return reply.code(404).send({ error: "application not found" });
        if (columns.slug === current.slug) {
          delete columns.slug; // no-op change
        } else {
          const [taken] = await db
            .select({ id: applications.id })
            .from(applications)
            .where(
              and(
                eq(applications.workspaceId, workspaceId),
                ne(applications.id, appId),
                or(
                  eq(applications.slug, columns.slug as string),
                  sql`${applications.pastSlugs} @> ${JSON.stringify([columns.slug])}::jsonb`,
                ),
              ),
            )
            .limit(1);
          if (taken) return reply.code(409).send({ error: "that slug is already taken in this workspace" });
          (columns as Record<string, unknown>).pastSlugs = nextPastSlugs(
            current.slug,
            current.pastSlugs,
            columns.slug as string,
          );
        }
      }
      const [updated] = await db
        .update(applications)
        .set({ ...columns, ...configSet, updatedBy: currentUserId(request), updatedAt: new Date() })
        .where(and(eq(applications.workspaceId, workspaceId), eq(applications.id, appId)))
        .returning();
      if (!updated) return reply.code(404).send({ error: "application not found" });
      invalidateAppAccessCache(appId);
      const { openPassphrase: _pass, ...detail } = body;
      logAction({ userId: currentUserId(request), workspaceId, kind: "app.updated", detail: { appId, ...detail } });
      bus.publish({ scope: "applications", action: "updated", workspaceId, id: appId });
      recordConfigHistory(db, { workspaceId, appId, action: "app.updated", changedBy: currentUserId(request) });
      const { smtp: _smtp, openPassphrase, ...rest } = updated;
      return { ...rest, hasOpenPassphrase: typeof openPassphrase === "string" && openPassphrase !== "" };
    },
  );

  /** Delete the app and ALL of its data (legacy deleteApplication). Admin+. */
  app.delete(
    "/workspaces/:workspaceId/applications/:appId",
    { preHandler: [requireAppAccess, requireCapability("app.delete")] },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const { db } = await dataDbForWorkspace(workspaceId);
      const [existing] = await db
        .select({ id: applications.id })
        .from(applications)
        .where(and(eq(applications.workspaceId, workspaceId), eq(applications.id, appId)))
        .limit(1);
      if (!existing) return reply.code(404).send({ error: "application not found" });
      if (lockBlocks(await appLockOf(db, workspaceId, appId), "schema"))
        return reply.code(423).send({ error: "this app is locked — unlock it before deleting" });
      await purgeApp(db, workspaceId, appId);
      logAction({ userId: currentUserId(request), workspaceId, kind: "app.deleted", detail: { appId } });
      bus.publish({ scope: "applications", action: "deleted", workspaceId, id: appId });
      return reply.code(204).send();
    },
  );

  /** The portable definition + its application row (export, digests, bundles). */
  type AppDb = Awaited<ReturnType<typeof dataDbForWorkspace>>["db"];
  const buildDefinition = async (db: AppDb, workspaceId: string, appId: string) => {
    const [application] = await db
      .select()
      .from(applications)
      .where(and(eq(applications.workspaceId, workspaceId), eq(applications.id, appId)))
      .limit(1);
    if (!application) return null;
    const where = (table: { workspaceId: unknown; appId: unknown }) =>
      and(eq(table.workspaceId as never, workspaceId), eq(table.appId as never, appId));
    const [typeRows, perspectiveRows, dashboardRows, workflowRows] = await Promise.all([
      db.select().from(types).where(where(types)),
      db.select().from(perspectives).where(where(perspectives)),
      db.select().from(dashboards).where(where(dashboards)),
      db.select().from(workflows).where(where(workflows)),
    ]);
    const strip = <T extends { workspaceId?: unknown; appId?: unknown; createdAt?: unknown; updatedAt?: unknown }>(
      row: T,
    ) => {
      const { workspaceId: _ws, appId: _app, createdAt: _c, updatedAt: _u, ...rest } = row;
      return rest;
    };
    const definition = {
      version: 1 as const,
      name: application.name,
      icon: (application.icon as string | null) ?? null,
      labels: (application.labels as string[] | null) ?? [],
      types: typeRows.map(strip),
      perspectives: perspectiveRows.map(strip),
      dashboards: dashboardRows.map(strip),
      workflows: workflowRows.map(strip),
      mainView: (application.mainView as { kind: string; config: Record<string, unknown> } | null) ?? null,
      config: (application.config as Record<string, unknown> | null) ?? null,
    };
    return { application, definition };
  };

  /** Portable JSON definition: schema tree + perspectives/dashboards/workflows (no entries). */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/definition",
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const { db } = await dataDbForWorkspace(workspaceId);
      const built = await buildDefinition(db, workspaceId, appId);
      if (!built) return reply.code(404).send({ error: "application not found" });
      reply.header(
        "Content-Disposition",
        `attachment; filename="${built.application.slug}.simitless.json"`,
      );
      return built.definition;
    },
  );

  // ---- M41: locking, certification & audit bundles ------------------------

  /** Freeze the configuration (owner). The attestation is the certificate. */
  app.post(
    "/workspaces/:workspaceId/applications/:appId/lock",
    { preHandler: requireRole("owner") },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const { level } = z.object({ level: z.enum(["schema", "full"]) }).parse(request.body);
      const { db } = await dataDbForWorkspace(workspaceId);
      const built = await buildDefinition(db, workspaceId, appId);
      if (!built) return reply.code(404).send({ error: "application not found" });
      const lock = appLockSchema.parse({
        level,
        digest: canonicalDigest(built.definition),
        lockedBy: currentUserId(request),
        lockedAt: new Date().toISOString(),
        platformVersion: process.env.npm_package_version ?? "dev",
        sha: process.env.GIT_SHA ?? null,
      });
      await db
        .update(applications)
        .set({ lockState: lock, updatedAt: new Date() })
        .where(and(eq(applications.workspaceId, workspaceId), eq(applications.id, appId)));
      logAction({
        userId: currentUserId(request),
        workspaceId,
        kind: "app.locked",
        detail: { appId, level, digest: lock.digest },
      });
      bus.publish({ scope: "applications", action: "updated", workspaceId, id: appId });
      return reply.code(201).send(lock);
    },
  );

  /** Unlock (owner) — itself an audited event; the old attestation is logged. */
  app.delete(
    "/workspaces/:workspaceId/applications/:appId/lock",
    { preHandler: requireRole("owner") },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const { db } = await dataDbForWorkspace(workspaceId);
      const lock = await appLockOf(db, workspaceId, appId);
      if (!lock) return reply.code(404).send({ error: "the app is not locked" });
      await db
        .update(applications)
        .set({ lockState: null, updatedAt: new Date() })
        .where(and(eq(applications.workspaceId, workspaceId), eq(applications.id, appId)));
      logAction({
        userId: currentUserId(request),
        workspaceId,
        kind: "app.unlocked",
        detail: { appId, previous: lock },
      });
      bus.publish({ scope: "applications", action: "updated", workspaceId, id: appId });
      return reply.code(204).send();
    },
  );

  /** Live certification status: attestation vs freshly recomputed digest. */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/certification",
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const { db } = await dataDbForWorkspace(workspaceId);
      const built = await buildDefinition(db, workspaceId, appId);
      if (!built) return reply.code(404).send({ error: "application not found" });
      const lock = asAppLock(built.application.lockState);
      const currentDigest = canonicalDigest(built.definition);
      return {
        locked: lock !== null,
        lock,
        currentDigest,
        intact: lock ? lock.digest === currentDigest : null,
      };
    },
  );

  /** Everything an auditor needs, in one attachment (admin+). */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/audit-bundle",
    { preHandler: requireRole("admin") },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const { db } = await dataDbForWorkspace(workspaceId);
      const built = await buildDefinition(db, workspaceId, appId);
      if (!built) return reply.code(404).send({ error: "application not found" });
      const lock = asAppLock(built.application.lockState);
      const currentDigest = canonicalDigest(built.definition);
      // History chains per workspace: the head + count are the evidence.
      const { entriesHistory } = dataSchema;
      const [head] = await db
        .select({ chainHash: entriesHistory.chainHash, changedAt: entriesHistory.changedAt })
        .from(entriesHistory)
        .where(eq(entriesHistory.workspaceId, workspaceId))
        .orderBy(desc(entriesHistory.changedAt))
        .limit(1);
      const [countRow] = (await db
        .select({ count: sql`count(*)::int` })
        .from(entriesHistory)
        .where(eq(entriesHistory.workspaceId, workspaceId))) as { count: number }[];
      const count = countRow?.count ?? 0;
      reply.header(
        "Content-Disposition",
        `attachment; filename="${built.application.slug}.audit-bundle.json"`,
      );
      return {
        generatedAt: new Date().toISOString(),
        platform: {
          version: process.env.npm_package_version ?? "dev",
          sha: process.env.GIT_SHA ?? null,
        },
        application: {
          id: built.application.id,
          name: built.application.name,
          slug: built.application.slug,
        },
        attestation: lock,
        currentDigest,
        intact: lock ? lock.digest === currentDigest : null,
        historyChain: {
          scope: "workspace",
          head: head?.chainHash ?? null,
          headAt: head?.changedAt ?? null,
          rows: count,
        },
        // The configuration's own version trail: an auditor can now see how
        // many times the app was reconfigured and verify that trail's chain,
        // not just the current fingerprint.
        configChain: {
          scope: "app",
          ...(await configChainSummary(db, workspaceId, appId)),
        },
        definition: built.definition,
      };
    },
  );

  /**
   * Create a new app from a definition (legacy importApplication /
   * createAppFromModel — the template-instantiation mechanic M21 builds on).
   * Every id in the definition is remapped to a fresh UUID, including ids
   * embedded in configs, filters and formula/template strings.
   */
  app.post(
    "/workspaces/:workspaceId/applications/import",
    // Importing/instantiating a template creates an app — same gate and quota
    // as creating one directly (it was open to any member, and uncapped).
    { preHandler: requireCapability("workspace.createApp") },
    async (request, reply) => {
    const { workspaceId } = request.params as { workspaceId: string };
    const definition = definitionSchema.parse(request.body);

    // Validate the type graph before doing anything: a hand-crafted (non-export)
    // definition could carry unknown field kinds or a cyclic/self parent chain
    // that the schema designer/renderer then chokes on.
    const nodeById = new Map(definition.types.map((node) => [node.id, node]));
    for (const node of definition.types) {
      if (node.kind !== OBJECT_KIND && !registry.getFieldType(node.kind))
        return reply.code(400).send({ error: `unknown field kind "${node.kind}"` });
      if (node.parentId !== null && !nodeById.has(node.parentId))
        return reply.code(400).send({ error: `type "${node.name}" references a missing parent` });
    }
    // Walk each node's parent chain; a cycle (or self-parent) is rejected.
    for (const start of definition.types) {
      const seen = new Set<string>();
      let cursor: string | null = start.id;
      while (cursor !== null) {
        if (seen.has(cursor))
          return reply.code(400).send({ error: "the type hierarchy contains a cycle" });
        seen.add(cursor);
        cursor = nodeById.get(cursor)?.parentId ?? null;
      }
    }

    const { db } = await dataDbForWorkspace(workspaceId);

    const quotaError = await appQuotaError(db, workspaceId, currentUserId(request));
    if (quotaError) return reply.code(403).send({ error: quotaError });

    // One string-level pass remaps every occurrence of the old ids, covering
    // configs, {{fieldId}} templates and formulas alike.
    const idMap = new Map<string, string>();
    const remapId = (oldId: string, entity: "type" | "perspective" | "dashboard" | "workflow") => {
      let next = idMap.get(oldId);
      if (!next) {
        next = newId(entity);
        idMap.set(oldId, next);
      }
      return next;
    };
    for (const node of definition.types) remapId(node.id, "type");
    for (const row of definition.perspectives)
      if (typeof row.id === "string") remapId(row.id, "perspective");
    for (const row of definition.dashboards)
      if (typeof row.id === "string") remapId(row.id, "dashboard");
    for (const row of definition.workflows)
      if (typeof row.id === "string") remapId(row.id, "workflow");
    const serialized = remapIdsInJson(JSON.stringify(definition), idMap);
    const remapped = definitionSchema.parse(JSON.parse(serialized));

    const slug = `${remapped.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "app"}-${crypto.randomUUID().slice(0, 8)}`;
    // All-or-nothing: a bad definition must not leave an orphan app behind.
    const application = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(applications)
        .values({
          workspaceId,
          name: remapped.name,
          slug,
          icon: remapped.icon ?? null,
          labels: remapped.labels ?? [],
          createdBy: currentUserId(request),
          mainView: remapped.mainView ?? null,
          config: remapped.config ?? null,
        })
        .returning();
      if (!created) throw new Error("insert returned no row");

      if (remapped.types.length > 0) {
        await tx.insert(types).values(
          remapped.types.map((node) => ({
            id: node.id,
            workspaceId,
            appId: created.id,
            parentId: node.parentId,
            kind: node.kind,
            name: node.name,
            config: node.config,
            sortOrder: node.sortOrder,
          })),
        );
      }
      const insertRows = async (
        table: typeof perspectives | typeof dashboards | typeof workflows,
        rows: Record<string, unknown>[],
      ) => {
        if (rows.length === 0) return;
        await tx
          .insert(table)
          .values(rows.map((row) => ({ ...row, workspaceId, appId: created.id })) as never);
      };
      await insertRows(perspectives, remapped.perspectives);
      await insertRows(dashboards, remapped.dashboards);
      await insertRows(workflows, remapped.workflows);
      return created;
    });

    logAction({
      userId: currentUserId(request),
      workspaceId,
      kind: "app.imported",
      detail: { appId: application.id, name: remapped.name, types: remapped.types.length },
    });
    bus.publish({ scope: "applications", action: "created", workspaceId, id: application.id });
    recordConfigHistory(db, { workspaceId, appId: application.id, action: "app.imported", changedBy: currentUserId(request) });
    return reply.code(201).send(application);
    },
  );

  // ---- per-app SMTP (legacy app.smtp): CRM-style emailing as the user ------

  /** Settings without the password (admin+). */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/smtp",
    { preHandler: requireRole("admin") },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const { db } = await dataDbForWorkspace(workspaceId);
      const [application] = await db
        .select({ smtp: applications.smtp })
        .from(applications)
        .where(and(eq(applications.workspaceId, workspaceId), eq(applications.id, appId)))
        .limit(1);
      if (!application) return reply.code(404).send({ error: "application not found" });
      const smtp = asAppSmtp(application.smtp);
      return smtp
        ? { configured: true, host: smtp.host, port: smtp.port, user: smtp.user, hasPassword: smtp.pass !== "" }
        : { configured: false };
    },
  );

  /** Save or clear (empty host) the app's SMTP settings (admin+). */
  app.put(
    "/workspaces/:workspaceId/applications/:appId/smtp",
    { preHandler: requireRole("admin") },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const body = smtpSchema.parse(request.body);
      const { db } = await dataDbForWorkspace(workspaceId);
      if (lockBlocks(await appLockOf(db, workspaceId, appId), "config"))
        return reply.code(423).send({ error: "this app is locked — unlock it first" });
      const [existing] = await db
        .select({ smtp: applications.smtp })
        .from(applications)
        .where(and(eq(applications.workspaceId, workspaceId), eq(applications.id, appId)))
        .limit(1);
      if (!existing) return reply.code(404).send({ error: "application not found" });

      const next =
        body.host.trim() === ""
          ? null
          : {
              host: body.host.trim(),
              port: body.port,
              user: body.user,
              // Blank password keeps the one already stored — the RAW stored
              // value (possibly already encrypted), never a decrypted form.
              pass:
                body.pass !== ""
                  ? encryptSecret(body.pass)
                  : (((existing.smtp ?? {}) as { pass?: string }).pass ?? ""),
            };
      await db
        .update(applications)
        .set({ smtp: next, updatedAt: new Date() })
        .where(and(eq(applications.workspaceId, workspaceId), eq(applications.id, appId)));
      logAction({
        userId: currentUserId(request),
        workspaceId,
        kind: next ? "app.smtp-configured" : "app.smtp-cleared",
        detail: { appId, ...(next ? { host: next.host } : {}) },
      });
      return { configured: next !== null };
    },
  );

  /** Verify the stored settings and send a test email to the current user (admin+). */
  app.post(
    "/workspaces/:workspaceId/applications/:appId/smtp/test",
    { preHandler: requireRole("admin") },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const { db } = await dataDbForWorkspace(workspaceId);
      const [application] = await db
        .select({ name: applications.name, smtp: applications.smtp })
        .from(applications)
        .where(and(eq(applications.workspaceId, workspaceId), eq(applications.id, appId)))
        .limit(1);
      const smtp = application && asAppSmtp(application.smtp);
      if (!smtp) return reply.code(400).send({ error: "no SMTP configured for this app" });

      const [user] = await controlDb
        .select({ name: controlSchema.users.name, email: controlSchema.users.email })
        .from(controlSchema.users)
        .where(eq(controlSchema.users.id, currentUserId(request)))
        .limit(1);
      if (!user) return reply.code(400).send({ error: "user not found" });

      try {
        await verifyAppSmtp(smtp);
        const { sent, errors } = await sendViaAppSmtp(smtp, user, [
          {
            to: user.email,
            subject: `SMTP test — ${application.name}`,
            text: `This test email confirms that "${application.name}" can send emails through ${smtp.host} on your behalf.`,
          },
        ]);
        if (errors.length > 0) return reply.code(502).send({ error: errors[0]?.message });
        return { ok: true, sent };
      } catch (error) {
        return reply
          .code(502)
          .send({ error: error instanceof Error ? error.message : String(error) });
      }
    },
  );
}
