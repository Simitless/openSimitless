import {
  controlSchema,
  createWorkspaceSchema,
  workspaceSchema,
  workspaceWithRoleSchema,
} from "@simitless/core";
import { isValidZone } from "@simitless/plugin-sdk";
import { and, desc, eq, ne, or, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  currentUserId,
  heldToWorkspace,
  requireCapability,
  requireUser,
  requireWorkspaceMember,
} from "../auth/session";
import { env } from "../config";
import { controlDb } from "../db/control";
import { provisionWorkspace } from "../db/provision";
import { forgetSchemaEvents } from "../modules/ai/schemaTelemetry";
import { logAction } from "../modules/audit";
import { bandwidthDaysOf, bandwidthOf, dayOf, monthStart } from "../modules/egress";
import { purgeWorkspace } from "../modules/purge";
import { workspaceQuotaError } from "../modules/quota";
import { invalidateZoneCache, zoneOfHeader } from "../modules/requestZone";
import { HOUR_MS, tooManyRequests } from "../modules/rateLimit";
import { appsOriginOf } from "../modules/hostSite";
import {
  firstFreeSlug,
  nextPastSlugs,
  pastSlugsOf,
  RESERVED_WORKSPACE_SLUGS,
  slugBase,
} from "../modules/slugs";
import { storageQuotaMbFor, usageOf } from "../modules/storageUsage";
import { bus } from "../realtime";

const { workspaces, workspaceMembers, workspaceDatabases, users } = controlSchema;

const updateWorkspaceSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  slug: z
    .string()
    .min(1)
    .max(100)
    .regex(/^[a-z0-9-]+$/)
    .optional(),
  /** Emoji or `img:` placeholder ref shown next to the workspace name. */
  icon: z.string().max(16).nullable().optional(),
  /** Uploaded custom icon image URL (overrides `icon` when set). */
  iconUrl: z.string().max(500).nullable().optional(),
  /** Legacy workspace profile fields (all stored in `settings`). */
  postalAddress: z.string().max(500).nullable().optional(),
  website: z.string().max(300).nullable().optional(),
  supportContact: z.string().max(300).nullable().optional(),
  defaultLanguage: z.string().max(16).nullable().optional(),
  /**
   * B35 P2 — the zone this workspace reads in when nobody said. Used for a
   * request that carries no zone of its own (an API client, a scheduled
   * export) and for saved rules, which must not follow the viewer's header.
   * Validated here so a typo is refused at the edit rather than silently
   * ignored every time a filter is built.
   */
  defaultZone: z
    .string()
    .max(64)
    .refine((zone) => isValidZone(zone), { error: "not a valid IANA time zone" })
    .nullable()
    .optional(),
  /**
   * M37 phase 0 — consent to contribute schema-level signals to the learning
   * corpus. One of two gates: `SCHEMA_TELEMETRY` must also be on, so an
   * operator cannot opt a workspace in and a workspace cannot opt into a
   * deployment that collects nothing.
   *
   * Default absent, which reads as no. Opt-in has to be an act.
   */
  schemaTelemetry: z.boolean().optional(),
});

/** Keys merged into the workspace `settings` JSONB rather than table columns. */
const SETTINGS_KEYS = [
  "icon",
  "iconUrl",
  "postalAddress",
  "website",
  "supportContact",
  "defaultLanguage",
  "defaultZone",
  "schemaTelemetry",
] as const;

export default async function workspaceRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);

  /** Workspaces the current user is a member of. */
  app.get(
    "/workspaces",
    {
      schema: {
        summary: "List the workspaces the caller belongs to",
        zodResponse: { 200: z.array(workspaceWithRoleSchema) },
      },
    },
    async (request) => {
      const rows = await controlDb
        .select({ workspace: workspaces, role: workspaceMembers.role })
        .from(workspaces)
        .innerJoin(workspaceMembers, eq(workspaceMembers.workspaceId, workspaces.id))
        .where(eq(workspaceMembers.userId, currentUserId(request)))
        .orderBy(desc(workspaces.createdAt));
      // M38: a workspace-scoped token only ever sees its own workspace —
      // and (B130) so does a session made on a custom domain.
      const scope = heldToWorkspace(request);
      return rows
        .filter((row) => !scope || row.workspace.id === scope)
        .map((row) => ({
          ...row.workspace,
          role: row.role,
          appsOrigin: appsOriginOf(row.workspace.slug),
        }));
    },
  );

  app.get(
    "/workspaces/:workspaceId",
    { schema: { summary: "Get a workspace", zodResponse: { 200: workspaceSchema } } },
    async (request, reply) => {
      const { workspaceId } = request.params as { workspaceId: string };
      const [workspace] = await controlDb
        .select()
        .from(workspaces)
        .where(eq(workspaces.id, workspaceId))
        .limit(1);
      if (!workspace) return reply.code(404).send({ error: "workspace not found" });
      return { ...workspace, appsOrigin: appsOriginOf(workspace.slug) };
    },
  );

  /**
   * How much of the object store this workspace is using, and its cap.
   *
   * Readable by any member rather than admins only: on a hosted deployment
   * this is what somebody is being charged for, and a number you are billed
   * on that you cannot see is not a number, it is a surprise. `measuredAt`
   * travels with it because the figure between audits is accumulated rather
   * than checked, and saying so is cheaper than being asked.
   */
  app.get(
    "/workspaces/:workspaceId/storage",
    { schema: { summary: "Storage used by a workspace" } },
    async (request) => {
      const { workspaceId } = request.params as { workspaceId: string };
      const [usage, quotaMb] = await Promise.all([
        usageOf(workspaceId),
        storageQuotaMbFor(workspaceId),
      ]);
      return { ...usage, quotaMb: quotaMb > 0 ? quotaMb : null };
    },
  );

  /**
   * Bytes this workspace has sent, this month and per day.
   *
   * The companion to `/storage`, and the one an operator is more likely to be
   * surprised by: storage accrues slowly and predictably, bandwidth arrives
   * the day somebody links to a public app. `unmeasured` travels with it
   * because on S3 the bytes never pass through us — see OPERATIONS.md.
   */
  app.get(
    "/workspaces/:workspaceId/bandwidth",
    { schema: { summary: "Bandwidth a workspace has used" } },
    async (request) => {
      const { workspaceId } = request.params as { workspaceId: string };
      const now = new Date();
      const from = monthStart(now);
      const to = dayOf(now);
      const [month, days] = await Promise.all([
        bandwidthOf(workspaceId, from, to),
        bandwidthDaysOf(workspaceId, from, to),
      ]);
      return { month, days };
    },
  );

  app.post(
    "/workspaces",
    {
      schema: {
        summary: "Create a workspace",
        description: "The caller becomes its owner. Rate-limited per address (see OPERATIONS.md).",
        zodBody: createWorkspaceSchema,
        zodResponse: { 201: workspaceSchema },
      },
    },
    async (request, reply) => {
      // M38: a workspace-scoped token stays inside its workspace.
      if (request.tokenScope?.workspaceId)
        return reply.code(403).send({ error: "this token is scoped to one workspace" });
      // Every workspace writes to the control plane AND provisions a data-plane
      // routing row, and an account is free to obtain (guest sign-in), so the
      // per-user app cap does not bound this: a fresh guest resets it. Limit by
      // address as well, which is what a mint-and-create loop cannot rotate
      // cheaply.
      if (
        await tooManyRequests(request, reply, {
          bucket: "workspace-create",
          windowMs: HOUR_MS,
          max: env.RATE_LIMIT_WORKSPACES_PER_HOUR,
          message: "too many workspaces created from this address — please try again later",
        })
      )
        return reply;
      const body = createWorkspaceSchema.parse(request.body);
      const userId = currentUserId(request);
      const capError = await workspaceQuotaError(userId);
      if (capError) return reply.code(403).send({ error: capError });

      // M37 phase 0: the creator answered "may we learn from the structure of
      // what you build" once, at signup; a new workspace of theirs starts on
      // that answer rather than asking again. Only a `true` seeds anything —
      // NULL (never asked) and `false` both leave `settings` empty, so the
      // absence of the key keeps meaning no.
      const [creator] = await controlDb
        .select({ schemaTelemetry: users.schemaTelemetry })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

      // The slug is the workspace's address, unique across the deployment. A
      // name somebody else already has gets a number, not a refusal. `base` is
      // `[a-z0-9-]` only, so it carries no LIKE wildcard of its own.
      const base = body.slug ?? slugBase(body.name, "workspace");
      const similar = await controlDb
        .select({ slug: workspaces.slug, pastSlugs: workspaces.pastSlugs })
        .from(workspaces)
        .where(
          or(
            sql`${workspaces.slug} LIKE ${`${base}%`}`,
            sql`${workspaces.pastSlugs}::text LIKE ${`%"${base}%`}`,
          ),
        );
      // A reserved name counts as taken (B156): "Mail" becomes `mail-2`, as
      // a name somebody else has would.
      const slug = firstFreeSlug(
        base,
        new Set([
          ...RESERVED_WORKSPACE_SLUGS,
          ...similar.flatMap((row) => [row.slug, ...pastSlugsOf(row.pastSlugs)]),
        ]),
      );

      // B107 — the workspace starts in the zone of whoever is making it, when
      // the request says where that is (the browser does, on every request).
      // It is the zone "today" is read in when nobody is there to ask: a
      // workflow, a webhook, a saved rule. Left for an owner to set, it was
      // set by nobody, and every workspace read in UTC. The first person is a
      // guess at where the workspace is, and the right one far more often
      // than Greenwich; settings is where it is corrected.
      //
      // A request that names no zone leaves it unset. Not the server's own:
      // that is where the machine is (requestZone.ts, step 4).
      const zone = zoneOfHeader(request);
      const settings = {
        ...(creator?.schemaTelemetry === true ? { schemaTelemetry: true } : {}),
        ...(zone ? { defaultZone: zone } : {}),
      };
      const [workspace] = await controlDb
        .insert(workspaces)
        .values({
          name: body.name,
          slug,
          createdBy: userId,
          ...(Object.keys(settings).length > 0 ? { settings } : {}),
        })
        .returning();
      if (!workspace) throw new Error("insert returned no row");

      await controlDb
        .insert(workspaceMembers)
        .values({ workspaceId: workspace.id, userId, role: "owner" });
      // Routing row: NULL database_url = default shared data database.
      await controlDb.insert(workspaceDatabases).values({ workspaceId: workspace.id });
      // The workspace owns a Postgres schema; build it before anything can try
      // to write app data into it.
      await provisionWorkspace(workspace.id);

      logAction({
        userId,
        workspaceId: workspace.id,
        kind: "workspace.created",
        detail: { name: workspace.name, slug: workspace.slug },
      });
      bus.publish({ scope: "workspaces", action: "created", workspaceId: workspace.id });
      return reply.code(201).send(workspace);
    },
  );

  app.patch(
    "/workspaces/:workspaceId",
    {
      preHandler: requireCapability("workspace.edit"),
      schema: {
        summary: "Update a workspace",
        description: "Partial update; settings keys are merged into the settings object.",
        zodBody: updateWorkspaceSchema,
        zodResponse: { 200: workspaceSchema },
      },
    },
    async (request, reply) => {
      const { workspaceId } = request.params as { workspaceId: string };
      const body = updateWorkspaceSchema.parse(request.body);
      if (Object.keys(body).length === 0)
        return reply.code(400).send({ error: "nothing to update" });
      const columns: Record<string, unknown> = {};
      const settingsUpdates: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(body)) {
        if ((SETTINGS_KEYS as readonly string[]).includes(key)) settingsUpdates[key] = value;
        else columns[key] = value;
      }
      // Slug change (legacy re-urlid): enforce uniqueness against every other
      // workspace's current AND past slugs, and retain the old slug for redirects.
      if (body.slug !== undefined) {
        const [current] = await controlDb
          .select({ slug: workspaces.slug, pastSlugs: workspaces.pastSlugs })
          .from(workspaces)
          .where(eq(workspaces.id, workspaceId))
          .limit(1);
        if (!current) return reply.code(404).send({ error: "workspace not found" });
        if (body.slug === current.slug) {
          delete columns.slug; // no-op change
        } else if (RESERVED_WORKSPACE_SLUGS.has(body.slug)) {
          // B156 — the slug is a host name on the apps domain, and these are
          // the names an operator keeps for their own records and services.
          return reply.code(409).send({ error: "that slug is reserved" });
        } else {
          const [taken] = await controlDb
            .select({ id: workspaces.id })
            .from(workspaces)
            .where(
              and(
                ne(workspaces.id, workspaceId),
                or(
                  eq(workspaces.slug, body.slug),
                  sql`${workspaces.pastSlugs} @> ${JSON.stringify([body.slug])}::jsonb`,
                ),
              ),
            )
            .limit(1);
          if (taken) return reply.code(409).send({ error: "that slug is already taken" });
          columns.pastSlugs = nextPastSlugs(current.slug, current.pastSlugs, body.slug);
        }
      }
      // Merge into the settings JSONB atomically (jsonb `||`) so concurrent
      // profile/icon PATCHes can't drop one another's update.
      let settingsPatch: Record<string, unknown> = {};
      if (Object.keys(settingsUpdates).length > 0) {
        settingsPatch = {
          settings: sql`coalesce(${workspaces.settings}, '{}'::jsonb) || ${JSON.stringify(settingsUpdates)}::jsonb`,
        };
      }
      const [updated] = await controlDb
        .update(workspaces)
        .set({ ...columns, ...settingsPatch })
        .where(eq(workspaces.id, workspaceId))
        .returning();
      if (!updated) return reply.code(404).send({ error: "workspace not found" });
      // The resolver caches this for 30s; without the drop, a zone change
      // takes effect on filters up to half a minute later, which reads as the
      // setting not having worked.
      if ("defaultZone" in settingsUpdates) invalidateZoneCache(workspaceId);
      // M37 phase 0: withdrawing research consent takes back what was already
      // contributed, rather than merely stopping the next event. Consent that
      // can only be withdrawn going forward is a subscription, not a consent —
      // and the corpus key is recomputable precisely so this is answerable.
      // Awaited, unlike the collection itself: a person who just said "stop"
      // is owed a response that means it, and the UI says the rows are gone.
      if (settingsUpdates.schemaTelemetry === false) {
        const forgotten = await forgetSchemaEvents(workspaceId);
        if (forgotten > 0) console.info(`[telemetry] forgot ${forgotten} event(s) on withdrawal`);
      }
      logAction({
        userId: currentUserId(request),
        workspaceId,
        kind: "workspace.updated",
        detail: body,
      });
      bus.publish({ scope: "workspaces", action: "updated", workspaceId });
      return updated;
    },
  );

  /** Owner-only. Purges the workspace's data-plane rows, then the control rows (cascade). */
  app.delete(
    "/workspaces/:workspaceId",
    { preHandler: requireCapability("workspace.delete") },
    async (request, reply) => {
      const { workspaceId } = request.params as { workspaceId: string };
      const [existing] = await controlDb
        .select({ id: workspaces.id })
        .from(workspaces)
        .where(eq(workspaces.id, workspaceId))
        .limit(1);
      if (!existing) return reply.code(404).send({ error: "workspace not found" });
      await purgeWorkspace(workspaceId);
      logAction({ userId: currentUserId(request), workspaceId, kind: "workspace.deleted" });
      bus.publish({ scope: "workspaces", action: "deleted", workspaceId });
      return reply.code(204).send();
    },
  );
}
