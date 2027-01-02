import { createHmac } from "node:crypto";
import {
  applicationListItemSchema,
  applicationSchema,
  controlSchema,
  createApplicationSchema,
  dataSchema,
  idSchema,
} from "@simitless/core";
import { and, desc, eq, ne, or, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { invalidateAppAccessCache, requireAppAccess } from "../auth/appAccess";
import { roleAtLeast } from "../auth/roles";
import {
  currentRole,
  currentUserId,
  requireCapability,
  requireUser,
  requireWorkspaceMember,
} from "../auth/session";
import { env } from "../config";
import { controlDb } from "../db/control";
import { dataDbForWorkspace } from "../db/routing";
import {
  appConfigPatchSchema,
  buildAppDefinition,
  collectDefinitionIdMap,
  definitionGraphError,
  definitionSchema,
  insertAppFromDefinition,
  remapDefinition,
} from "../modules/appBundle";
import { appLockOf, appLockSchema, asAppLock, lockBlocks } from "../modules/appLock";
import { appSmtpProblem, asAppSmtp, sendViaAppSmtp, verifyAppSmtp } from "../modules/appSmtp";
import { logAction } from "../modules/audit";
import { canonicalDigest } from "../modules/certify";
import { configChainSummary, recordConfigHistory } from "../modules/configHistory";
import { definitionWithoutSecrets } from "../modules/typeSecrets";
import { encryptSecret } from "../modules/credentials";
import { PLAN_FEATURE_REFUSALS, planAllowsFeature } from "../modules/entitlements";
import { purgeApp } from "../modules/purge";
import { appQuotaError, appUsage, entryQuotaError } from "../modules/quota";
import { resolveRequestZone } from "../modules/requestZone";
import { insertSampleRecords } from "../modules/sampleRecords";
import { nextPastSlugs, takenAppSlugs, firstFreeSlug, slugBase } from "../modules/slugs";
import { SERVER_VERSION } from "../modules/version";
import { registry } from "../plugins";
import { bus } from "../realtime";

const { applications } = dataSchema;

// The portable-definition machinery (schemas, build, validate, remap,
// instantiate) lives in modules/appBundle so backup restore and the AI app
// generator share one implementation. Re-exported for existing importers.
export { definitionSchema } from "../modules/appBundle";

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

/**
 * B32 — how an open-app passphrase is compared: trimmed and case-folded.
 *
 * This is a soft gate a maker hands to guests ("the passphrase is
 * Sunflower2026"), not an account credential — so a trailing space from a
 * paste, or a phone's auto-capitalised first letter, must not lock someone
 * out of a public app. Normalising at both ends is what makes that true.
 *
 * A `passphraseSensitive` config key used to promise the opposite and never
 * did anything (declared in the app-config schema and the client type, read
 * by nothing). It could not have worked where it lived: the passphrase is
 * stored *hashed*, so case-sensitivity has to be decided when the hash is
 * computed, while the flag sat in a config bag editable independently of it
 * — flip the flag afterwards and the stored hash no longer means what the
 * flag claims. If case-sensitive passphrases are ever wanted, the choice
 * has to travel WITH the hash (a prefix on the stored value), not beside
 * it; the dead key is removed rather than left promising a guarantee.
 */
export function normalizePassphrase(passphrase: string): string {
  return passphrase.trim().toLowerCase();
}

/** Open-app passphrases are stored hashed (sha256:…), never plaintext. */
export function hashPassphrase(passphrase: string): string {
  return `sha256:${createHmac("sha256", env.BETTER_AUTH_SECRET).update(passphrase).digest("hex")}`;
}

const smtpSchema = z.object({
  host: z.string().max(300),
  port: z.coerce.number().int().min(1).max(65535).default(587),
  user: z.string().max(300).default(""),
  /** Blank keeps the stored password (so the UI never has to echo it). */
  pass: z.string().max(300).default(""),
});

const lockBodySchema = z.object({ level: z.enum(["schema", "full"]) });

export default async function applicationRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);
  // Every `:appId` route here, not just the two that used to name it: the
  // definition and certification reads handed a restricted app's whole
  // configuration to any member of the workspace. Routes without `:appId`
  // (list, create, import) pass straight through.
  app.addHook("preHandler", requireAppAccess);

  /**
   * App-count usage vs. the quota in force, so the UI can warn before creation
   * starts failing. Any member may read it (it is their own workspace's usage).
   */
  app.get("/workspaces/:workspaceId/app-usage", async (request) => {
    const { workspaceId } = request.params as { workspaceId: string };
    const { db } = await dataDbForWorkspace(workspaceId);
    return appUsage(db, workspaceId);
  });

  app.get(
    "/workspaces/:workspaceId/applications",
    {
      schema: {
        summary: "List a workspace's applications",
        description:
          "`smtp` and `openPassphrase` are secrets and never appear here — `hasOpenPassphrase` " +
          "says whether one is set.",
        zodResponse: { 200: z.array(applicationListItemSchema) },
      },
    },
    async (request) => {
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
    },
  );

  app.post(
    "/workspaces/:workspaceId/applications",
    // Admin floor by default; an admin can grant "Create apps" to a member
    // through a custom role (M56 additive capabilities), which is the legacy
    // per-capability rights model.
    {
      preHandler: requireCapability("workspace.createApp"),
      schema: {
        summary: "Create an application",
        description: "An empty app; add tables and fields through the types endpoints.",
        zodBody: createApplicationSchema,
        zodResponse: { 201: applicationSchema },
      },
    },
    async (request, reply) => {
      const { workspaceId } = request.params as { workspaceId: string };
      const body = createApplicationSchema.parse(request.body);
      const { db } = await dataDbForWorkspace(workspaceId);

      const quotaError = await appQuotaError(db, workspaceId, currentUserId(request));
      if (quotaError) return reply.code(403).send({ error: quotaError });

      // Unique within the workspace, because it is the app's address there —
      // and there was no such rule before: two apps could share a slug.
      const slug = firstFreeSlug(
        body.slug ?? slugBase(body.name, "app"),
        await takenAppSlugs(db, workspaceId),
      );

      const [application] = await db
        .insert(applications)
        .values({
          workspaceId,
          name: body.name,
          slug,
          createdBy: currentUserId(request),
        })
        .returning();
      if (!application) throw new Error("insert returned no row");

      // The app-level config history below records the schema *version*; this
      // records who did it, on the account, across workspaces. Import has had
      // its own `app.imported` line since M44 — plain creation never did.
      logAction({
        userId: currentUserId(request),
        workspaceId,
        kind: "app.created",
        detail: { appId: application.id, name: application.name, slug: application.slug },
      });
      bus.publish({ scope: "applications", action: "created", workspaceId, id: application.id });
      recordConfigHistory(db, {
        workspaceId,
        appId: application.id,
        action: "app.created",
        changedBy: currentUserId(request),
      });
      return reply.code(201).send(application);
    },
  );

  /** Rename / re-slug / icon (legacy updateAppName/updateAppIcon). Admin+. */
  app.patch(
    "/workspaces/:workspaceId/applications/:appId",
    {
      preHandler: requireCapability("app.edit"),
      schema: {
        summary: "Update an application",
        description: "Partial update. A submitted `openPassphrase` is hashed before storage.",
        zodBody: updateApplicationSchema,
        zodResponse: { 200: applicationListItemSchema },
      },
    },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const body = updateApplicationSchema.parse(request.body);
      if (Object.keys(body).length === 0)
        return reply.code(400).send({ error: "nothing to update" });
      if (typeof body.openPassphrase === "string" && body.openPassphrase !== "")
        body.openPassphrase = hashPassphrase(normalizePassphrase(body.openPassphrase));
      if (typeof body.customCss === "string")
        body.customCss = body.customCss.replaceAll("<", "") || null;
      // Turning attribution OFF is the Studio tier's white-label on a hosted
      // plan (COMMERCIAL.md §2bis) and a no-op wherever no plan gates it.
      // Only switching it on is checked — switching it off, or editing an app
      // that already has it, is never refused. An imported definition that
      // carries it is not checked either; that path is COMMERCIAL.md's to
      // decide once a plan actually sells this.
      if (body.config?.whiteLabel === true && !(await planAllowsFeature(workspaceId, "whiteLabel")))
        return reply.code(403).send({ error: PLAN_FEATURE_REFUSALS.whiteLabel });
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
          if (taken)
            return reply.code(409).send({ error: "that slug is already taken in this workspace" });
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
      invalidateAppAccessCache(workspaceId, appId);
      const { openPassphrase: _pass, ...detail } = body;
      logAction({
        userId: currentUserId(request),
        workspaceId,
        kind: "app.updated",
        detail: { appId, ...detail },
      });
      bus.publish({ scope: "applications", action: "updated", workspaceId, id: appId });
      recordConfigHistory(db, {
        workspaceId,
        appId,
        action: "app.updated",
        changedBy: currentUserId(request),
      });
      const { smtp: _smtp, openPassphrase, ...rest } = updated;
      return {
        ...rest,
        hasOpenPassphrase: typeof openPassphrase === "string" && openPassphrase !== "",
      };
    },
  );

  /** Delete the app and ALL of its data (legacy deleteApplication). Admin+. */
  app.delete(
    "/workspaces/:workspaceId/applications/:appId",
    { preHandler: requireCapability("app.delete") },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const connection = await dataDbForWorkspace(workspaceId);
      const { db } = connection;
      const [existing] = await db
        .select({ id: applications.id })
        .from(applications)
        .where(and(eq(applications.workspaceId, workspaceId), eq(applications.id, appId)))
        .limit(1);
      if (!existing) return reply.code(404).send({ error: "application not found" });
      if (lockBlocks(await appLockOf(db, workspaceId, appId), "schema"))
        return reply.code(423).send({ error: "this app is locked — unlock it before deleting" });
      const { unpublished } = await purgeApp(connection, workspaceId, appId);
      invalidateAppAccessCache(workspaceId, appId);
      logAction({
        userId: currentUserId(request),
        workspaceId,
        kind: "app.deleted",
        detail: { appId },
      });
      // B150 — the listing went with the app. Written down as the unpublish
      // it was, under the kind a maker pressing Unpublish leaves, so that
      // "who took this out of the marketplace, and when" has one place to
      // look whichever way it happened.
      if (unpublished)
        logAction({
          userId: currentUserId(request),
          workspaceId,
          kind: "marketplace.unpublished",
          detail: { appId, listingId: unpublished.listingId, with: "app.deleted" },
        });
      bus.publish({ scope: "applications", action: "deleted", workspaceId, id: appId });
      return reply.code(204).send();
    },
  );

  const buildDefinition = buildAppDefinition;

  /** Portable JSON definition: schema tree + perspectives/dashboards/workflows (no entries). */
  app.get("/workspaces/:workspaceId/applications/:appId/definition", async (request, reply) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const { db } = await dataDbForWorkspace(workspaceId);
    const built = await buildDefinition(db, workspaceId, appId);
    if (!built) return reply.code(404).send({ error: "application not found" });
    reply.header(
      "Content-Disposition",
      `attachment; filename="${built.application.slug}.simitless.json"`,
    );
    // A file made to be imported somewhere else; the import mints its own.
    return definitionWithoutSecrets(built.definition);
  });

  // ---- M41: locking, certification & audit bundles ------------------------

  /** Freeze the configuration (owner). The attestation is the certificate. */
  app.post(
    "/workspaces/:workspaceId/applications/:appId/lock",
    {
      preHandler: requireCapability("app.lock"),
      schema: {
        summary: "Lock an application",
        description:
          "`schema` freezes the structure and lets records keep changing; `full` freezes both.",
        zodBody: lockBodySchema,
      },
    },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const { level } = lockBodySchema.parse(request.body);
      const { db } = await dataDbForWorkspace(workspaceId);
      const built = await buildDefinition(db, workspaceId, appId);
      if (!built) return reply.code(404).send({ error: "application not found" });
      const lock = appLockSchema.parse({
        level,
        digest: canonicalDigest(built.definition),
        lockedBy: currentUserId(request),
        lockedAt: new Date().toISOString(),
        platformVersion: SERVER_VERSION,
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
    { preHandler: requireCapability("app.lock") },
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
  app.get("/workspaces/:workspaceId/applications/:appId/certification", async (request, reply) => {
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
  });

  /** Everything an auditor needs, in one attachment (admin+). */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/audit-bundle",
    { preHandler: requireCapability("app.audit") },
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
          version: SERVER_VERSION,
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
   * Every id in the definition is remapped to a fresh typed id, including ids
   * embedded in configs, filters and formula/template strings.
   */
  app.post(
    "/workspaces/:workspaceId/applications/import",
    // Importing/instantiating a template creates an app — same gate and quota
    // as creating one directly (it was open to any member, and uncapped).
    {
      preHandler: requireCapability("workspace.createApp"),
      schema: {
        summary: "Import an application definition",
        description:
          "The body is a full app definition (as produced by the export endpoint). " +
          "Ids are remapped, so importing never collides with the source app.",
        zodBody: definitionSchema,
      },
    },
    async (request, reply) => {
      const { workspaceId } = request.params as { workspaceId: string };
      const definition = definitionSchema.parse(request.body);

      const graphError = definitionGraphError(definition, registry);
      if (graphError) return reply.code(400).send({ error: graphError });

      const connection = await dataDbForWorkspace(workspaceId);
      const { db } = connection;

      const quotaError = await appQuotaError(db, workspaceId, currentUserId(request));
      if (quotaError) return reply.code(403).send({ error: quotaError });
      const entryQuota = await entryQuotaError(db, workspaceId, definition.entries?.length ?? 0);
      if (entryQuota) return reply.code(403).send({ error: entryQuota });

      const remapped = remapDefinition(definition, collectDefinitionIdMap(definition));
      const application = await insertAppFromDefinition(
        connection,
        workspaceId,
        currentUserId(request),
        remapped,
      );
      const records = await insertSampleRecords(
        db,
        registry,
        {
          workspaceId,
          appId: application.id,
          userId: currentUserId(request),
          zone: await resolveRequestZone(request, workspaceId),
        },
        remapped.entries ?? [],
      );

      logAction({
        userId: currentUserId(request),
        workspaceId,
        kind: "app.imported",
        detail: {
          appId: application.id,
          name: remapped.name,
          types: remapped.types.length,
          entries: records,
        },
      });
      bus.publish({ scope: "applications", action: "created", workspaceId, id: application.id });
      recordConfigHistory(db, {
        workspaceId,
        appId: application.id,
        action: "app.imported",
        changedBy: currentUserId(request),
      });
      return reply.code(201).send(application);
    },
  );

  // ---- per-app SMTP (legacy app.smtp): CRM-style emailing as the user ------

  /** Settings without the password (admin+). */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/smtp",
    { preHandler: requireCapability("app.smtp") },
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
        ? {
            configured: true,
            host: smtp.host,
            port: smtp.port,
            user: smtp.user,
            hasPassword: smtp.pass !== "",
          }
        : { configured: false };
    },
  );

  /** Save or clear (empty host) the app's SMTP settings (admin+). */
  app.put(
    "/workspaces/:workspaceId/applications/:appId/smtp",
    {
      preHandler: requireCapability("app.smtp"),
      schema: {
        summary: "Set the application's SMTP settings",
        description: "A blank password keeps the stored one.",
        zodBody: smtpSchema,
      },
    },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const body = smtpSchema.parse(request.body);
      // Refused at save as well as at send, so the admin is told now and why.
      const problem =
        body.host.trim() === ""
          ? null
          : await appSmtpProblem(body.host.trim(), body.port, env.ALLOW_PRIVATE_TENANT_ENDPOINTS);
      if (problem) return reply.code(400).send({ error: problem });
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
    { preHandler: requireCapability("app.smtp") },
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
        // A per-recipient error is the SMTP server's reply to a send it
        // accepted a connection for — a server the guard has already vetted
        // as public — and "553 sender not permitted" is exactly what the
        // person testing needs to read. It is the connect-and-greet stage,
        // whose answer could describe any host:port, that `verifyAppSmtp`
        // reduces to a generic message.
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
