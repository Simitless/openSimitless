import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { FastifyReply, FastifyRequest } from "fastify";
import { fromNodeHeaders } from "better-auth/node";
import {
  type CapabilityKey,
  controlSchema,
  dataSchema,
  effectiveCapabilities,
  normaliseScopedGrants,
  scopedCapabilities,
  type ScopedGrants,
} from "@simitless/core";
import { controlDb } from "../db/control";
import { dataDbForWorkspace } from "../db/routing";
import { auth } from "./auth";
import { confinedVerdict, type SessionScope, scopeOfSession } from "./confinement";
import { sayVia } from "../modules/requestContext";
import { roleAtLeast, type Role } from "./roles";

declare module "fastify" {
  interface FastifyRequest {
    userId?: string;
    memberRole?: string;
    /** M56: effective capability set in the route's workspace (role floor +
     * any custom-role grants). Populated by requireWorkspaceMember. */
    capabilities?: Set<string>;
    /**
     * M56 P2: the custom role's grants narrowed to one app or one table.
     * Kept raw rather than folded into `capabilities`, because whether they
     * apply depends on what the route is about — which `capabilities` alone
     * cannot express. Absent for the overwhelming majority of members, and
     * that absence is what keeps `requireCapability` free of extra reads.
     */
    scopedGrants?: ScopedGrants;
    /**
     * B57: the session's own token, kept so the step-up gate can key a proof
     * to THIS session. Absent for API-token requests, which have no session
     * and are exempt from step-up for the reasons in `auth/stepUp.ts`.
     */
    sessionToken?: string;
    /** True when authenticated with an API token instead of a session. */
    viaApiToken?: boolean;
    /** M38 token scope: set only when viaApiToken. */
    tokenScope?: { workspaceId: string | null; readOnly: boolean };
    /**
     * B130: the one workspace this session is good for, when it was made on a
     * custom domain. Absent for a session made on the platform's own host and
     * for an API token.
     */
    sessionScope?: SessionScope;
  }
  interface FastifyContextConfig {
    /**
     * M60 P2: this route is open to a `viewer`, even though it writes.
     *
     * "Read-only" is about the *app's data* — records, schema, settings — not
     * about being unable to speak. A viewer who may read a record may say
     * something about it, which is the Notion-style "can comment, cannot edit"
     * position and the one most workspaces actually want: reviewers, clients
     * and stakeholders need a voice without an edit button.
     *
     * Declared by the route rather than sniffed from the URL here, so the
     * exception is visible where it is taken and `grep viewersMayWrite` finds
     * every one of them. It only skips the read-only refusal: membership, the
     * record's own read access, and read-only API tokens (refused earlier, in
     * `requireUser`) all still apply.
     */
    viewersMayWrite?: boolean;
    /**
     * M56 P3: the capability this route requires, declared so the blanket
     * viewer refusal can defer to it.
     *
     * Set by `requireDataCapability`, never by hand — the point is that the
     * declaration and the guard are the same statement. A route that said it
     * needed `data.edit` while guarding something else would be worse than
     * one that said nothing.
     */
    capability?: CapabilityKey;
    /**
     * P-S3: this route changes who the account IS — its addresses, its
     * tokens, the devices it trusts — and refuses API tokens outright.
     *
     * A token is scoped by workspace and by read/write, and neither scope
     * means anything to an identity route: a token scoped to one workspace
     * could add an address, verify it, promote it to primary and then reset
     * the password through it — every workspace the account belongs to, taken
     * with a credential that was handed out to reach one. Declared by the
     * route, like `viewersMayWrite`, so `grep sessionOnly` finds them all and
     * `identityRoutes.test.ts` can hold the list.
     */
    sessionOnly?: boolean;
  }
}

/** Why an API token may not use this route, or null when it may. Pure, for the test. */
export function apiTokenRefusal(request: {
  viaApiToken?: boolean;
  sessionOnly?: boolean;
}): string | null {
  return request.viaApiToken && request.sessionOnly
    ? "API tokens cannot change account identity — sign in to the web app to do this"
    : null;
}

/** preHandler (after requireUser): enforce `sessionOnly`. */
export async function refuseApiTokenWhereSessionOnly(request: FastifyRequest, reply: FastifyReply) {
  const refusal = apiTokenRefusal({
    viaApiToken: request.viaApiToken,
    sessionOnly: request.routeOptions?.config?.sessionOnly,
  });
  if (refusal) return reply.code(403).send({ error: refusal });
}

export function hashApiToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** last_used_at write throttle: once per token per minute is plenty. */
const lastUsedWritten = new Map<string, number>();

interface ResolvedToken {
  userId: string;
  workspaceId: string | null;
  readOnly: boolean;
}

async function resolveApiToken(header: string | undefined): Promise<ResolvedToken | null> {
  if (!header?.startsWith("Bearer sim_")) return null;
  const token = header.slice("Bearer ".length);
  const { apiTokens } = controlSchema;
  const [row] = await controlDb
    .select({
      id: apiTokens.id,
      userId: apiTokens.userId,
      workspaceId: apiTokens.workspaceId,
      readOnly: apiTokens.readOnly,
    })
    .from(apiTokens)
    .where(eq(apiTokens.tokenHash, hashApiToken(token)))
    .limit(1);
  if (!row) return null;
  const last = lastUsedWritten.get(row.id) ?? 0;
  if (Date.now() - last > 60_000) {
    lastUsedWritten.set(row.id, Date.now());
    void controlDb
      .update(apiTokens)
      .set({ lastUsedAt: new Date() })
      .where(eq(apiTokens.id, row.id))
      .catch(() => {});
  }
  return { userId: row.userId, workspaceId: row.workspaceId, readOnly: row.readOnly };
}

/** Who a request's session cookie says it is, and what that session is good for. */
export interface ResolvedSession {
  userId: string;
  token: string;
  /** B130: null for a session made on the platform's own host. */
  scope: SessionScope | null;
}

/**
 * The session a request carries, or null.
 *
 * **The only place the server asks Better Auth for a session** (B130, and
 * `confinement.test.ts` holds it to that). A session made on a custom domain
 * is good for one workspace, and that is only true if nothing reads a
 * session without also reading what it is good for. Six call sites used to
 * ask Better Auth directly; each would have had to remember.
 */
export async function sessionOf(
  headers: FastifyRequest["headers"],
): Promise<ResolvedSession | null> {
  const found = await auth.api.getSession({ headers: fromNodeHeaders(headers) });
  if (!found) return null;
  const scope = scopeOfSession(found.session);
  // B142 — whatever this request goes on to write down, it did through this
  // domain. Said here because this is where a session is read, by every
  // path that reads one; a route that had to say it would be a route that
  // could forget.
  sayVia(scope?.domain);
  return { userId: found.user.id, token: found.session.token, scope };
}

/**
 * The same, for a route that is about one workspace and reads the session
 * itself (a file, a socket, an optional sign-in on a public page): a session
 * confined to another workspace is nobody here.
 */
export async function sessionForWorkspace(
  headers: FastifyRequest["headers"],
  workspaceId: string,
): Promise<ResolvedSession | null> {
  const session = await sessionOf(headers);
  if (session?.scope && session.scope.workspaceId !== workspaceId) return null;
  return session;
}

/**
 * The one workspace this request is held to, if it is held to one: by a
 * workspace-scoped API token (M38) or by a session made on a custom domain
 * (B130). The routes that answer across workspaces — the list of them,
 * search — narrow to it.
 */
export function heldToWorkspace(request: FastifyRequest): string | null {
  return request.tokenScope?.workspaceId ?? request.sessionScope?.workspaceId ?? null;
}

/**
 * preHandler: authenticate the request — a personal API token
 * (`Authorization: Bearer sim_…`, M33) or the Better Auth session cookie.
 * 401 when neither resolves.
 */
export async function requireUser(request: FastifyRequest, reply: FastifyReply) {
  const resolved = await resolveApiToken(request.headers.authorization);
  if (resolved) {
    // M38 scope: read-only tokens may only read, everywhere.
    if (resolved.readOnly && request.method !== "GET" && request.method !== "HEAD") {
      return reply.code(403).send({ error: "this token is read-only" });
    }
    request.userId = resolved.userId;
    request.viaApiToken = true;
    request.tokenScope = { workspaceId: resolved.workspaceId, readOnly: resolved.readOnly };
    return;
  }
  const session = await sessionOf(request.headers);
  if (!session) {
    return reply.code(401).send({ error: "authentication required" });
  }
  // B130 — a session made on a custom domain, anywhere but in its own
  // workspace. Decided here, on the route Fastify matched, so that it holds
  // for every route that authenticates and not only for the ones that go on
  // to check membership: the portal's routes are under a workspace and never
  // call `requireWorkspaceMember`.
  if (session.scope) {
    const { workspaceId } = (request.params ?? {}) as { workspaceId?: string };
    const verdict = confinedVerdict(session.scope, {
      method: request.method,
      pattern: request.routeOptions.url ?? "",
      workspaceId,
    });
    if (!verdict.allowed) return reply.code(403).send({ error: verdict.error, confined: true });
    request.sessionScope = session.scope;
  }
  request.userId = session.userId;
  request.sessionToken = session.token;
}

/**
 * preHandler (after requireUser): 403 unless the user is a member of the
 * workspace in the route params. No-op on routes without :workspaceId.
 */
export async function requireWorkspaceMember(request: FastifyRequest, reply: FastifyReply) {
  const { workspaceId } = (request.params ?? {}) as { workspaceId?: string };
  if (!workspaceId || !request.userId) return;

  // M38 scope: workspace-scoped tokens cannot leave their workspace.
  if (request.tokenScope?.workspaceId && request.tokenScope.workspaceId !== workspaceId) {
    return reply.code(403).send({ error: "this token is scoped to another workspace" });
  }

  const rows = await controlDb
    .select({
      role: controlSchema.workspaceMembers.role,
      customBaseRole: controlSchema.customRoles.baseRole,
      customCapabilities: controlSchema.customRoles.capabilities,
      customScoped: controlSchema.customRoles.scopedCapabilities,
    })
    .from(controlSchema.workspaceMembers)
    .leftJoin(
      controlSchema.customRoles,
      eq(controlSchema.workspaceMembers.customRoleId, controlSchema.customRoles.id),
    )
    .where(
      and(
        eq(controlSchema.workspaceMembers.workspaceId, workspaceId),
        eq(controlSchema.workspaceMembers.userId, request.userId),
      ),
    )
    .limit(1);
  if (rows.length === 0) {
    return reply.code(403).send({ error: "not a member of this workspace" });
  }
  request.memberRole = rows[0]?.role;
  // M56: effective capabilities = built-in role floor + custom-role grants.
  // A custom role can only ADD to its base role, so we take the higher of the
  // member's role and the custom role's base role as the floor.
  const custom = rows[0];
  const grants = Array.isArray(custom?.customCapabilities)
    ? (custom.customCapabilities as string[])
    : [];
  const floorRole =
    custom?.customBaseRole && roleAtLeast(custom.customBaseRole, request.memberRole as Role)
      ? custom.customBaseRole
      : request.memberRole;
  request.capabilities = effectiveCapabilities(floorRole, grants);
  // M56 P2. Normalised once here rather than at each check: the value is
  // JSONB that has travelled through imports and backups, and a guard is the
  // wrong place to be discovering that.
  const scoped = normaliseScopedGrants(custom?.customScoped);
  if (Object.keys(scoped).length > 0) request.scopedGrants = scoped;
  // Viewers are read-only across the whole workspace surface — except
  // removing their own membership (leaving the workspace), and except routes
  // that declare themselves open to them (`viewersMayWrite`, above).
  const params = (request.params ?? {}) as { userId?: string };
  const isSelfLeave =
    request.method === "DELETE" &&
    request.url.includes("/members/") &&
    params.userId === request.userId;
  /**
   * M56 P3 — the one way a below-member role may write.
   *
   * A custom role is a base role plus **additive** grants, and the whole
   * promise of that is "a viewer who may also edit invoices". This blanket
   * rule broke the promise: it refused every non-GET from a below-member role
   * before any capability was consulted, so granting `data.edit` to a
   * viewer-based role did precisely nothing. The capability was declared, the
   * UI offered it, and the request died here.
   *
   * The deferral is deliberately narrow: only for a route that DECLARES the
   * capability it requires, and only when the member actually holds it. A
   * mutating route with no declaration is still refused outright, so a grant
   * of `data.edit` cannot be spent on workspace settings or anything else
   * that never opted in. That containment is the reason this is a per-route
   * declaration rather than "does this role hold any write capability".
   */
  const declared = request.routeOptions?.config?.capability;
  const permittedByGrant = declared !== undefined && (request.capabilities?.has(declared) ?? false);
  if (
    !roleAtLeast(request.memberRole, "member") &&
    !isSelfLeave &&
    !permittedByGrant &&
    request.routeOptions?.config?.viewersMayWrite !== true &&
    request.method !== "GET" &&
    request.method !== "HEAD"
  ) {
    return reply.code(403).send({ error: "your role is read-only in this workspace" });
  }
}

/**
 * A route gated by a capability that a viewer-based custom role may hold.
 *
 * Returns both halves at once — the guard and the declaration the read-only
 * rule above reads — because they are one fact and keeping them in two places
 * is how they would come apart. Spread it into the route options:
 *
 * ```ts
 * app.post(path, { ...requireDataCapability("data.create"), schema }, handler)
 * ```
 */
export function requireDataCapability(capability: CapabilityKey) {
  return { config: { capability }, preHandler: requireCapability(capability) };
}

/**
 * Route-level preHandler factory (after requireWorkspaceMember): 403 unless
 * the member's role is at least `minimum`.
 */
export function requireRole(minimum: Role) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (!roleAtLeast(request.memberRole, minimum)) {
      return reply.code(403).send({ error: `requires the ${minimum} role` });
    }
  };
}

/**
 * M56 P2 — what the route in hand is *about*, for scoped grants.
 *
 * The app comes from the path. The type is read from the path, then the query,
 * then the body, because that is where each family of routes puts it: schema
 * routes name it in the path, entries routes in `?typeId=` or the JSON body
 * (M61 gave every type its own table, and that field is how one is addressed).
 *
 * **The invariant this depends on:** a route acts on the type it names. The
 * guard authorises exactly the id the handler will go on to use, so a request
 * cannot name one table to get past the check and touch another — it would be
 * touching the one it named. Any future route that derives its target from
 * somewhere else must not be guarded by a type-scoped capability.
 */
function namedIds(request: FastifyRequest): { appId?: string; typeIds: string[] } {
  const params = (request.params ?? {}) as { appId?: string; typeId?: string };
  const query = (request.query ?? {}) as { typeId?: unknown };
  const body = (request.body ?? {}) as { typeId?: unknown; parentId?: unknown };
  // `parentId` too, because adding a field to a table names the table there
  // and nowhere else — and a grant on a table that did not cover adding a
  // field to it would be a rights panel lying about what it granted. On the
  // entries routes the same key holds an *entry* id, which simply never
  // matches a `type:` scope: ids carry their own prefixes.
  const candidates = [params.typeId, query.typeId, body.typeId, body.parentId];
  return {
    appId: params.appId,
    typeIds: candidates.filter(
      (value): value is string => typeof value === "string" && value !== "",
    ),
  };
}

/**
 * The parent of a named type, so a grant on a table covers its fields.
 *
 * Editing a field IS editing that table's schema; a rights panel offering
 * "schema.edit on Invoices" and then refusing the field editor would be lying
 * about what it granted. Costs one indexed read, and only for the members who
 * have a type-scoped grant that did not already match — nobody else reaches
 * this line.
 */
async function parentTypeOf(
  workspaceId: string,
  typeId: string | undefined,
): Promise<string | undefined> {
  if (!typeId) return undefined;
  try {
    const { db } = await dataDbForWorkspace(workspaceId);
    const [row] = await db
      .select({ parentId: dataSchema.types.parentId })
      .from(dataSchema.types)
      .where(and(eq(dataSchema.types.workspaceId, workspaceId), eq(dataSchema.types.id, typeId)))
      .limit(1);
    return row?.parentId ?? undefined;
  } catch (error) {
    // A lookup failure must deny, never widen: returning undefined leaves the
    // scoped check with one fewer id to match, which is the safe direction.
    console.error("[capabilities] parent type lookup failed:", error);
    return undefined;
  }
}

/**
 * Route-level preHandler factory (after requireWorkspaceMember): 403 unless the
 * member's effective capabilities include `capability`. For members without a
 * custom role this is identical to the built-in role's floor, so it is a safe
 * drop-in for requireRole where finer, capability-level control is wanted.
 *
 * M56 P2: a member whose custom role grants the capability *only inside one
 * app or one table* passes when the route is about that app or that table.
 * Checked after the workspace-wide set, so the common path is one Set lookup
 * and nothing else.
 */
export function requireCapability(capability: CapabilityKey) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (request.capabilities?.has(capability)) return;
    if (await hasScopedCapability(request, capability)) return;
    return reply.code(403).send({ error: `requires the "${capability}" capability` });
  };
}

/** Does a scoped grant cover this capability on this particular route? */
async function hasScopedCapability(
  request: FastifyRequest,
  capability: CapabilityKey,
): Promise<boolean> {
  const scoped = request.scopedGrants;
  if (!scoped) return false;
  const { workspaceId } = (request.params ?? {}) as { workspaceId?: string };
  const { appId, typeIds } = namedIds(request);
  if (scopedCapabilities(scoped, { appId, typeIds }).has(capability)) return true;
  // Only now are the parents worth a read: the direct ids did not match.
  if (!workspaceId || typeIds.length === 0) return false;
  const parents = await Promise.all(typeIds.map((typeId) => parentTypeOf(workspaceId, typeId)));
  return scopedCapabilities(scoped, { typeIds: parents }).has(capability);
}

/**
 * Whether the member has a capability in the route's workspace (post-member).
 *
 * Workspace-wide only — a synchronous answer cannot resolve a scope, and the
 * callers are privilege-escalation checks that must reason about what somebody
 * holds *everywhere* before letting them hand it to someone else.
 */
export function hasCapability(request: FastifyRequest, capability: CapabilityKey): boolean {
  return request.capabilities?.has(capability) ?? false;
}

/** The member's role in the route's workspace; only after requireWorkspaceMember ran. */
export function currentRole(request: FastifyRequest): string {
  return request.memberRole ?? "member";
}

/** The authenticated user id; only call after requireUser ran. */
export function currentUserId(request: FastifyRequest): string {
  if (!request.userId) throw new Error("route is missing the requireUser preHandler");
  return request.userId;
}
