import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { controlSchema, dataSchema } from "@simitless/core";
import { auth } from "../auth/auth";
import { currentUserId, requireUser } from "../auth/session";
import { controlDb } from "../db/control";
import { dataDbForWorkspace } from "../db/routing";
import { prepareEntryData } from "../modules/entries/prepare";
import { uniqueConstraintErrors } from "../modules/entries/unique";
import { signFileUrlsInRows } from "../modules/fileUrls";
import { validateEntryData, type FieldRow } from "../modules/entries/validate";
import { scrubEntryData } from "../modules/entries/acl";
import { registry } from "../plugins";
import { bus } from "../realtime";

const { appGrants, users } = controlSchema;
const { applications, entries, types } = dataSchema;

/**
 * Simple per-IP sign-up rate limit (public endpoint abuse guard). Set high
 * enough that a classroom behind one school NAT can all sign up at once.
 */
const SIGNUP_WINDOW_MS = 60 * 60 * 1000;
const SIGNUP_MAX = 50;
const signupHits = new Map<string, number[]>();
function signupRateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (signupHits.get(ip) ?? []).filter((at) => now - at < SIGNUP_WINDOW_MS);
  if (recent.length >= SIGNUP_MAX) {
    signupHits.set(ip, recent);
    return true;
  }
  recent.push(now);
  signupHits.set(ip, recent);
  return false;
}

/** Whether the (portal) user has verified their email. */
async function isEmailVerified(userId: string): Promise<boolean> {
  const [row] = await controlDb
    .select({ verified: users.emailVerified })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return row?.verified === true;
}

const signupSchema = z.object({
  name: z.string().min(1).max(200),
  email: z.email(),
  password: z.string().min(8).max(200),
});
const entrySchema = z.object({ typeId: z.uuid(), data: z.record(z.string(), z.unknown()) });

/** The application row (data plane) if it exists in this workspace. */
async function loadApp(workspaceId: string, appId: string) {
  const { db } = await dataDbForWorkspace(workspaceId);
  const [app] = await db
    .select({ id: applications.id, name: applications.name, config: applications.config })
    .from(applications)
    .where(and(eq(applications.workspaceId, workspaceId), eq(applications.id, appId)))
    .limit(1);
  return { db, app };
}

/** A root, portal-exposed table (its config.portal is true). */
async function portalTable(
  db: Awaited<ReturnType<typeof dataDbForWorkspace>>["db"],
  workspaceId: string,
  appId: string,
  typeId: string,
) {
  const [type] = await db
    .select({ id: types.id, parentId: types.parentId, config: types.config })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.appId, appId), eq(types.id, typeId)))
    .limit(1);
  const config = (type?.config ?? {}) as { portal?: boolean };
  if (!type || type.parentId !== null || config.portal !== true) return null;
  return type;
}

async function fieldsOfType(
  db: Awaited<ReturnType<typeof dataDbForWorkspace>>["db"],
  workspaceId: string,
  typeId: string,
): Promise<FieldRow[]> {
  return db
    .select({ id: types.id, kind: types.kind, name: types.name, config: types.config })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.parentId, typeId)));
}

/** preHandler (after requireUser): 403 unless the user holds a portal grant. */
async function requirePortalAccess(request: FastifyRequest, reply: FastifyReply) {
  const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
  const [grant] = await controlDb
    .select({ id: appGrants.id })
    .from(appGrants)
    .where(
      and(
        eq(appGrants.userId, currentUserId(request)),
        eq(appGrants.workspaceId, workspaceId),
        eq(appGrants.appId, appId),
      ),
    )
    .limit(1);
  if (!grant) return reply.code(403).send({ error: "no portal access to this app" });
}

export default async function portalRoutes(app: FastifyInstance) {
  /**
   * Public portal sign-up. Creates a Better Auth account (audited password/
   * session/verification) that is NOT a workspace member, plus an app_grant.
   * Only allowed when the app enables it (`config.portalSignup`). Isolation:
   * the new user reaches nothing but this app's /portal routes.
   */
  app.post("/portal/:workspaceId/:appId/signup", async (request, reply) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    if (signupRateLimited(request.ip))
      return reply.code(429).send({ error: "too many sign-ups — please try again later" });
    const body = signupSchema.parse(request.body);
    const { app: application } = await loadApp(workspaceId, appId);
    const config = (application?.config ?? {}) as { portalSignup?: boolean };
    if (!application || config.portalSignup !== true)
      return reply.code(404).send({ error: "this app does not accept sign-ups" });

    // Create the account via Better Auth; asResponse gives us the session cookie.
    const response = await auth.api.signUpEmail({
      body: { email: body.email, password: body.password, name: body.name },
      asResponse: true,
    });
    if (!response.ok) {
      // Do NOT echo Better Auth's reason ("user already exists" vs other): on an
      // unauthenticated endpoint that turns sign-up into an account-existence
      // oracle. Return one generic message regardless. (Fully closing the oracle
      // — status/Set-Cookie also differ between new and existing emails — needs
      // the out-of-band "check your email" flow + a shared rate-limit store;
      // tracked separately.)
      await response.json().catch(() => ({}));
      return reply.code(400).send({ error: "could not complete sign-up" });
    }
    const result = (await response.json()) as { user?: { id?: string } };
    const userId = result.user?.id;
    if (!userId) return reply.code(500).send({ error: "sign-up returned no user" });

    await controlDb.insert(appGrants).values({ userId, workspaceId, appId }).onConflictDoNothing();

    for (const cookie of response.headers.getSetCookie()) reply.header("set-cookie", cookie);
    return reply.code(201).send({ ok: true, name: body.name });
  });

  // Everything below requires a session + a portal grant for this app.
  app.register(async (portal) => {
    portal.addHook("preHandler", requireUser);
    portal.addHook("preHandler", requirePortalAccess);

    /** Data routes additionally require a verified email (not /me). */
    const requireVerified = async (request: FastifyRequest, reply: FastifyReply) => {
      if (!(await isEmailVerified(currentUserId(request))))
        return reply.code(403).send({ error: "please verify your email first", needsVerification: true });
    };

    /** Who am I + what this portal app exposes to me (tables + their fields). */
    portal.get("/portal/:workspaceId/:appId/me", async (request) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const { db, app: application } = await loadApp(workspaceId, appId);
      const rows = await db
        .select({ id: types.id, parentId: types.parentId, kind: types.kind, name: types.name, config: types.config })
        .from(types)
        .where(and(eq(types.workspaceId, workspaceId), eq(types.appId, appId)));
      const tables = rows
        .filter((row) => row.parentId === null && (row.config as { portal?: boolean }).portal === true)
        .map((table) => ({
          id: table.id,
          name: table.name,
          fields: rows
            .filter((field) => field.parentId === table.id && field.kind !== "object")
            .map((field) => ({ id: field.id, kind: field.kind, name: field.name, config: field.config })),
        }));
      return {
        appName: application?.name ?? "App",
        appConfig: (application?.config as Record<string, unknown> | null) ?? {},
        // Portal data access requires a verified email; the page shows a notice
        // and hides the tables until then.
        verified: await isEmailVerified(currentUserId(request)),
        tables,
      };
    });

    /** My own records in a portal table (row-level security: created_by = me). */
    portal.get("/portal/:workspaceId/:appId/entries", { preHandler: requireVerified }, async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const { typeId } = request.query as { typeId?: string };
      if (!typeId) return reply.code(400).send({ error: "typeId is required" });
      const { db } = await loadApp(workspaceId, appId);
      if (!(await portalTable(db, workspaceId, appId, typeId)))
        return reply.code(403).send({ error: "not a portal table" });
      const fields = await fieldsOfType(db, workspaceId, typeId);
      const rows = await db
        .select()
        .from(entries)
        .where(
          and(
            eq(entries.workspaceId, workspaceId),
            eq(entries.appId, appId),
            eq(entries.typeId, typeId),
            eq(entries.createdBy, currentUserId(request)),
          ),
        );
      // Portal users see the data as a viewer (field ACL applies). They are not
      // workspace members, so sign any /files image URLs so they can load them.
      const scrubbed = rows.map((row) => ({
        ...row,
        data: scrubEntryData(fields, row.data as Record<string, unknown>, "viewer"),
      }));
      return signFileUrlsInRows(scrubbed, Date.now() / 1000);
    });

    /** Submit one of my records to a portal table. */
    portal.post("/portal/:workspaceId/:appId/entries", { preHandler: requireVerified }, async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const body = entrySchema.parse(request.body);
      const { db } = await loadApp(workspaceId, appId);
      if (!(await portalTable(db, workspaceId, appId, body.typeId)))
        return reply.code(403).send({ error: "not a portal table" });
      const fields = await fieldsOfType(db, workspaceId, body.typeId);
      const data = prepareEntryData(fields, body.data, registry, { isCreate: true });
      const errors = validateEntryData(fields, data, registry);
      if (errors.length > 0) return reply.code(422).send({ errors });
      const uniqueErrors = await uniqueConstraintErrors(db, workspaceId, body.typeId, fields, data);
      if (uniqueErrors.length > 0) return reply.code(422).send({ errors: uniqueErrors });
      const [entry] = await db
        .insert(entries)
        .values({ workspaceId, appId, typeId: body.typeId, data, createdBy: currentUserId(request) })
        .returning();
      if (!entry) throw new Error("insert returned no row");
      bus.publish({ scope: "entries", action: "created", workspaceId, appId, typeId: body.typeId, id: entry.id });
      return reply.code(201).send(entry);
    });

    /** Update one of my own records. */
    portal.patch("/portal/:workspaceId/:appId/entries/:entryId", { preHandler: requireVerified }, async (request, reply) => {
      const { workspaceId, appId, entryId } = request.params as {
        workspaceId: string;
        appId: string;
        entryId: string;
      };
      const body = z.object({ data: z.record(z.string(), z.unknown()) }).parse(request.body);
      const { db } = await loadApp(workspaceId, appId);
      const [existing] = await db
        .select()
        .from(entries)
        .where(and(eq(entries.workspaceId, workspaceId), eq(entries.id, entryId)))
        .limit(1);
      if (!existing) return reply.code(404).send({ error: "record not found" });
      if (existing.createdBy !== currentUserId(request))
        return reply.code(403).send({ error: "you can only edit records you created" });
      if (!(await portalTable(db, workspaceId, appId, existing.typeId)))
        return reply.code(403).send({ error: "not a portal table" });
      const fields = await fieldsOfType(db, workspaceId, existing.typeId);
      const merged = prepareEntryData(
        fields,
        { ...(existing.data as Record<string, unknown>), ...body.data },
        registry,
        { isCreate: false },
      );
      const errors = validateEntryData(fields, merged, registry);
      if (errors.length > 0) return reply.code(422).send({ errors });
      const uniqueErrors = await uniqueConstraintErrors(
        db,
        workspaceId,
        existing.typeId,
        fields,
        merged,
        entryId,
      );
      if (uniqueErrors.length > 0) return reply.code(422).send({ errors: uniqueErrors });
      const [updated] = await db
        .update(entries)
        .set({ data: merged, updatedAt: new Date() })
        .where(and(eq(entries.workspaceId, workspaceId), eq(entries.id, entryId)))
        .returning();
      bus.publish({ scope: "entries", action: "updated", workspaceId, appId, typeId: existing.typeId, id: entryId });
      return updated;
    });
  });
}
