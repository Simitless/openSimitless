import { controlSchema, dataSchema, idSchema } from "@simitless/core";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { requireAppAccess } from "../auth/appAccess";
import { auth, portalSocialProviders } from "../auth/auth";
import { encodeScope, SCOPE_HEADER } from "../auth/confinement";
import { domainOrigin } from "../auth/domainHandover";
import { type DomainLinkRequest, domainLinkRequest } from "../auth/domainLink";
import { passwordRefusal } from "../auth/passwordHost";
import {
  currentUserId,
  requireCapability,
  requireUser,
  requireWorkspaceMember,
} from "../auth/session";
import { env } from "../config";
import { controlDb } from "../db/control";
import { dataDbForWorkspace } from "../db/routing";
import { normaliseDomain } from "../modules/domains";
import { appsOriginOf, hostSiteOf, publicPathOn, siteNames } from "../modules/hostSite";
import { resolvePublicAddress } from "../modules/publicAddress";
import { scopeForHost } from "../modules/sessionScope";
import { logAction, recordEntryHistory } from "../modules/audit";
import { sendMail } from "../modules/email";
import { sendTemplated } from "../modules/emailTemplates";
import { readOnlyFieldErrors } from "../modules/entries/acl";
import { contentLangsOf } from "../modules/entries/i18n";
import { entryTableFor } from "../modules/entries/entryTable";
import { translateFilters } from "../modules/entries/filters";
import { resolveRequestZone, resolveScopeZone } from "../modules/requestZone";
import { writeRulesOf } from "../modules/entries/constraints";
import { aggregateRuleErrors } from "../modules/entries/childAggregates";
import { periodLockErrors } from "../modules/entries/periodLock";
import { prepareEntryData } from "../modules/entries/prepare";
import { atVersion, rowVersion, WRITE_ATTEMPTS } from "../modules/entries/versionedWrite";
import { entryQuotaError } from "../modules/quota";
import { applySequences } from "../modules/entries/sequence";
import { fromStorage, toStorage } from "../modules/entries/storageEncoding";
import { uniqueConstraintErrors } from "../modules/entries/unique";
import { type FieldRow, validateEntryData } from "../modules/entries/validate";
import { toWire } from "../modules/entries/wire";
import { signConfigFileUrls, signFileUrlsInRows } from "../modules/fileUrls";
import { type PortalIdentity, portalAccessOf, substituteMeTokens } from "../modules/portalAccess";
import {
  domainForPortal,
  invitationLink,
  invitedRole,
  MAX_ADDRESSES,
  normaliseAddress,
  parseAddresses,
  portalUrl,
  provenAddresses,
  sortInvites,
} from "../modules/portalInvitations";
import { endUserRoleOf, ownerIdsForScope } from "../modules/portalOrgs";
import { erasureModeOf } from "../modules/portalPrivacy";
import { forgetComments } from "../modules/comments";
import { forgetEntryLinks } from "../modules/entryLinks";
import { markOrphans } from "../modules/orphanObjects";
import { purgeEntryHistory } from "../modules/purge";
import { fileUrlsIn } from "../modules/storageKeys";
import { loadPublicPage, pageTitles, pageTypeIdOf } from "../modules/publicPage";
import { HOUR_MS, rateLimit } from "../modules/rateLimit";
import { type RecomputeEvent, scheduleRecompute } from "../modules/entries/recompute";
import { registry } from "../plugins";
import { bus } from "../realtime";

const { appGrants, customDomains, portalInvitations, portalOrgs, userEmails, users, workspaces } =
  controlSchema;
const { applications, types } = dataSchema;

/**
 * Per-IP sign-up rate limit (public endpoint abuse guard). Set high enough that
 * a classroom behind one school NAT can all sign up at once. Backed by the
 * shared store, so the limit holds across API instances and restarts.
 */
const SIGNUP_WINDOW_MS = 60 * 60 * 1000;
const SIGNUP_MAX = 50;
async function signupRateLimited(ip: string): Promise<boolean> {
  const { limited } = await rateLimit(`portal-signup:${ip}`, SIGNUP_WINDOW_MS, SIGNUP_MAX);
  return limited;
}

/**
 * Whether portal sign-up can use the out-of-band ("check your inbox") flow.
 *
 * That flow is the secure default: the response is identical for a new and an
 * existing email, so the public endpoint stops being an account-existence
 * oracle. It only works if we can actually deliver mail — without SMTP the
 * verification link would never arrive and nobody could ever complete sign-up,
 * so we fall back to instant sign-up (which does leak existence) and warn the
 * app maker in the UI. See GET /portal/:ws/:app/signup-mode.
 */
function outOfBandSignup(): boolean {
  return registry.emailTransport()?.isConfigured() ?? false;
}

/**
 * Courtesy notice when someone tries to sign up with an email that already has
 * an account: tell THEM (over email, out of band) rather than telling the
 * caller — that is what keeps the endpoint response identical either way.
 */
async function sendExistingAccountNotice(
  email: string,
  name: string,
  appName: string,
): Promise<void> {
  await sendMail({
    to: email,
    subject: `Your ${appName} account`,
    text:
      `Hello ${name || ""},\n\n` +
      `Someone (probably you) tried to sign up for ${appName} with this email ` +
      "address, but an account already exists for it.\n\n" +
      "You can simply log in instead. If you have forgotten your password, use " +
      "the password-reset link on the login page.\n\n" +
      `If this wasn't you, no action is needed — no account was created or changed.`,
  });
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

/**
 * B133 — what a sign-in link asked for on this request's host should be, if
 * the host is a verified custom domain that is a name for this app; null
 * otherwise, and the link is the platform's.
 *
 * "A name for this app" and not merely "a custom domain": a request for app
 * A's link arriving on app B's domain is somebody typing an address by hand,
 * and the portal's address on that domain would be B's.
 */
async function domainLinkFor(
  request: FastifyRequest,
  workspaceId: string,
  appId: string,
  appName: string,
): Promise<DomainLinkRequest | null> {
  const host = request.headers.host;
  const site = await hostSiteOf(host, env.WEB_URL);
  const domain = host ? normaliseDomain(host) : null;
  if (!site || !domain || !siteNames(site, { workspaceId, appId })) return null;
  // The app's name in the address, on a workspace's domain. Null for an app
  // that is not public, which a portal's app is by having a portal.
  const address = await resolvePublicAddress(workspaceId, appId);
  if (!address) return null;
  return {
    scope: { workspaceId, domain },
    origin: `${request.protocol}://${host}`,
    path: publicPathOn(site, "portal", address),
    appName,
  };
}

/**
 * B147 — where this app's portal is, as its customers reach it: on the
 * workspace's own domain where it has one that is a name for the app, and
 * on the platform otherwise.
 *
 * Written from what is stored, never from the request: this is the address
 * that goes in an email to somebody outside, and a maker reading the panel
 * on the platform's host must be given the same one as a maker reading it
 * anywhere else.
 */
async function portalAddressOf(workspaceId: string, appId: string): Promise<string> {
  const domains = await controlDb
    .select({
      domain: customDomains.domain,
      appId: customDomains.appId,
      verifiedAt: customDomains.verifiedAt,
    })
    .from(customDomains)
    .where(and(eq(customDomains.workspaceId, workspaceId), isNotNull(customDomains.verifiedAt)));
  const own = domainForPortal(domains, appId);
  const address = await resolvePublicAddress(workspaceId, appId);
  // An app with a portal has a public address; this is for the one that
  // lost its portal between the check and here. The ids always arrive.
  if (!address) return `${env.WEB_URL}/portal/${workspaceId}/${appId}`;
  if (own) {
    return portalUrl({
      origin: domainOrigin(own.domain, env.WEB_URL),
      site: { workspaceId, appId: own.appId },
      address,
    });
  }
  // B156 — no domain of the workspace's own: its host on the apps domain,
  // where the deployment has one, before the platform's.
  const apps = appsOriginOf(address.workspaceSlug);
  return portalUrl({
    origin: apps ?? env.WEB_URL,
    site: apps ? { workspaceId, appId: null } : null,
    address,
  });
}

/**
 * B147 — what a signed-in account may redeem here: the invitation for an
 * address it has **proved**, turned into a grant in one transaction.
 *
 * The delete is what decides it: of two requests arriving together only one
 * gets the row back, so an invitation becomes one grant and is never spent
 * twice. Somebody invited at two of their addresses gets the earlier
 * invitation's place, and both are spent — a second one left behind would
 * sit in the maker's list as a person still to arrive.
 */
async function redeemInvitation(
  userId: string,
  workspaceId: string,
  appId: string,
): Promise<{ id: string; email: string } | null> {
  const [account] = await controlDb
    .select({ email: users.email, emailVerified: users.emailVerified })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  const secondaries = await controlDb
    .select({ email: userEmails.email })
    .from(userEmails)
    .where(and(eq(userEmails.userId, userId), isNotNull(userEmails.verifiedAt)));
  const proved = provenAddresses(
    account,
    secondaries.map((row) => row.email),
  );
  if (proved.length === 0) return null;
  return controlDb.transaction(async (tx) => {
    const spent = await tx
      .delete(portalInvitations)
      .where(
        and(
          eq(portalInvitations.workspaceId, workspaceId),
          eq(portalInvitations.appId, appId),
          inArray(portalInvitations.email, proved),
        ),
      )
      .returning({
        id: portalInvitations.id,
        email: portalInvitations.email,
        orgId: portalInvitations.orgId,
        role: portalInvitations.role,
        createdAt: portalInvitations.createdAt,
      });
    const [first] = spent.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    if (!first) return null;
    await tx
      .insert(appGrants)
      .values({
        userId,
        workspaceId,
        appId,
        orgId: first.orgId,
        role: invitedRole(first.role),
      })
      .onConflictDoNothing();
    return { id: first.id, email: first.email };
  });
}

/**
 * B147 — the mail one workspace's invitations may send in an hour.
 *
 * An invitation goes to an address its sender chose, from this deployment's
 * own mail domain, so the feature is a way to make the platform write to
 * strangers. The budget is what bounds that. It is spent per message and
 * not per request: running out stops the mail and nothing else — the
 * invitation stands, is listed as not emailed, and can be sent again.
 */
const INVITE_MAIL_PER_HOUR = 500;
/** How often one workspace may send a list: a guard on the work, not the mail. */
const INVITE_CALLS_PER_HOUR = 30;
/** How often one invitation may be mailed again: nobody is nagged hourly. */
const INVITE_RESEND_PER_HOUR = 3;

/**
 * Mail the invitations, one after another.
 *
 * Not awaited by the route that invites a list: two hundred messages
 * through one SMTP connection is a minute, and the maker's list should not
 * wait on it. What was mailed is read back from `last_sent_at`. (Sending
 * one again does wait, and answers with whether it left.) A message that
 * fails is logged and the rest go on — one bad address must not cost the
 * other 199. Returns how many were handed to the mailer.
 */
async function mailInvitations(
  workspaceId: string,
  appId: string,
  invitations: readonly { id: string; email: string }[],
  inviter: { locale?: string | null },
): Promise<number> {
  if (invitations.length === 0) return 0;
  const { app: application } = await loadApp(workspaceId, appId);
  if (!application) return 0;
  const [workspace] = await controlDb
    .select({ name: workspaces.name })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);
  const portal = await portalAddressOf(workspaceId, appId);
  const delivered = outOfBandSignup();
  // In the invited person's language where they have an account that says
  // one, and the inviter's otherwise: a maker writing to their customers
  // mostly shares a language with them.
  const known = await controlDb
    .select({ email: users.email, locale: users.locale })
    .from(users)
    .where(
      inArray(
        users.email,
        invitations.map((each) => each.email),
      ),
    );
  const localeOf = new Map(known.map((row) => [normaliseAddress(row.email), row.locale]));
  let sent = 0;
  for (const invitation of invitations) {
    const { limited } = await rateLimit(
      `portal-invite-mail:${workspaceId}`,
      HOUR_MS,
      INVITE_MAIL_PER_HOUR,
    );
    if (limited) break;
    try {
      await sendTemplated(
        "portalInvitation",
        {
          email: invitation.email,
          locale: localeOf.get(invitation.email) ?? inviter.locale ?? "en",
        },
        {
          workspaceName: workspace?.name ?? "",
          appName: application.name,
          url: invitationLink(portal, invitation.email),
          email: invitation.email,
        },
      );
      // Only where a message actually left. With no mail server it went to
      // the server's log, and "emailed" in the maker's list would be a lie.
      if (delivered) {
        await controlDb
          .update(portalInvitations)
          .set({ lastSentAt: new Date() })
          .where(eq(portalInvitations.id, invitation.id));
      }
      sent += 1;
    } catch (error) {
      console.error("[portal] invitation mail failed:", (error as Error).message);
    }
  }
  return sent;
}

const signupSchema = z.object({
  name: z.string().min(1).max(200),
  email: z.email(),
  password: z.string().min(8).max(200),
});
const magicLinkSchema = z.object({ email: z.email(), name: z.string().max(200).optional() });
const entrySchema = z.object({ typeId: idSchema("type"), data: z.record(z.string(), z.unknown()) });
const portalUpdateSchema = z.object({ data: z.record(z.string(), z.unknown()) });
/** M48: an organisation of portal end-users. */
const portalOrgSchema = z.object({ name: z.string().min(1).max(200) });
/** M48: a grant's place in an organisation, and its role there. */
const portalGrantSchema = z.object({
  orgId: z.string().max(64).nullable().optional(),
  role: z.enum(["admin", "member"]).optional(),
});
/**
 * B147: the addresses to let in, as typed or pasted, and the place each is
 * given. The text is bounded for what two hundred addresses with names
 * beside them come to; the count is checked after parsing, where it can be
 * said in the maker's terms.
 */
const portalInviteSchema = z.object({
  addresses: z.union([z.string().max(40_000), z.array(z.string().max(400)).max(1000)]),
  orgId: z.string().max(64).nullable().optional(),
  role: z.enum(["admin", "member"]).optional(),
});
/** M58 P2: the stored content-language choice. Null = the app's default. */
const portalLangSchema = z.object({ lang: z.string().min(2).max(10).nullable() });

/**
 * The grant's stored content language, re-validated against what the app
 * declares NOW — a maker withdrawing a language must not leave stale
 * preferences half-applying it through old grants.
 */
async function grantLangOf(
  userId: string,
  workspaceId: string,
  appId: string,
  appConfig: unknown,
): Promise<string | null> {
  const [grant] = await controlDb
    .select({ lang: appGrants.lang })
    .from(appGrants)
    .where(
      and(
        eq(appGrants.userId, userId),
        eq(appGrants.workspaceId, workspaceId),
        eq(appGrants.appId, appId),
      ),
    )
    .limit(1);
  const lang = grant?.lang ?? null;
  return lang && contentLangsOf(appConfig).includes(lang) ? lang : null;
}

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

/**
 * Whether a table of this app is exposed to its portal — one half of "this
 * app has a portal"; the other is accepting sign-ups (`config.portalSignup`).
 */
async function exposesATable(
  db: Awaited<ReturnType<typeof dataDbForWorkspace>>["db"],
  workspaceId: string,
  appId: string,
): Promise<boolean> {
  const rows = await db
    .select({ parentId: types.parentId, config: types.config })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.appId, appId)));
  return rows.some(
    (row) => row.parentId === null && (row.config as { portal?: boolean }).portal === true,
  );
}

/**
 * The pages the maker put in this app's portal.
 *
 * Read defensively rather than trusted: the value has travelled through
 * exports, templates and backups, and a config that arrives holding something
 * other than a list of ids should show no pages, not throw on the way to
 * showing none.
 */
function portalPageIdsOf(config: unknown): string[] {
  const value = (config ?? {}) as { portalPageIds?: unknown };
  if (!Array.isArray(value.portalPageIds)) return [];
  return value.portalPageIds.filter((id): id is string => typeof id === "string" && id !== "");
}

/** A root, portal-exposed table (its config.portal is true). */
async function portalTable(
  db: Awaited<ReturnType<typeof dataDbForWorkspace>>["db"],
  workspaceId: string,
  appId: string,
  typeId: string,
) {
  const [type] = await db
    .select({
      id: types.id,
      parentId: types.parentId,
      config: types.config,
      storageKey: types.storageKey,
    })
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
    .select({
      id: types.id,
      kind: types.kind,
      name: types.name,
      config: types.config,
      storageKey: types.storageKey,
    })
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
  app.post(
    "/portal/:workspaceId/:appId/signup",
    { schema: { zodBody: signupSchema } },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      if (await signupRateLimited(request.ip))
        return reply.code(429).send({ error: "too many sign-ups — please try again later" });
      const body = signupSchema.parse(request.body);
      // B135 — this is the one route of the platform's own that takes an
      // account's password from somebody not yet signed in, and no password
      // is taken on a custom domain (`auth/passwordHost.ts`). A portal there
      // signs its customers up by emailed link (B133) or through the
      // platform (B134).
      const onDomain = await scopeForHost(request.headers.host);
      if (onDomain) return reply.code(403).send(passwordRefusal(onDomain, env.WEB_URL));
      const { app: application } = await loadApp(workspaceId, appId);
      const config = (application?.config ?? {}) as { portalSignup?: boolean };
      if (!application || config.portalSignup !== true)
        return reply.code(404).send({ error: "this app does not accept sign-ups" });

      // Create the account via Better Auth; asResponse gives us the session cookie.
      const response = await auth.api.signUpEmail({
        body: { email: body.email, password: body.password, name: body.name },
        // B130: a call made here does not pass through the `/api/auth/*`
        // mount, so this is where the session it may create is told which
        // host asked for it. Since B135 that is always the platform's own
        // — a custom domain was refused above — but it is still said from
        // the host and not assumed: if that refusal were ever lifted, the
        // session made here would be confined, and not quietly a whole one.
        headers: new Headers({ [SCOPE_HEADER]: encodeScope(onDomain) }),
        asResponse: true,
      });

      if (outOfBandSignup()) {
        // SECURE PATH. Every outcome returns the SAME neutral 202 with no session
        // cookie, so a new email and an already-registered one are
        // indistinguishable to the caller — the enumeration oracle is closed.
        // Better Auth already mailed the verification link (sendOnSignUp); an
        // existing account instead gets a "you already have an account" notice so
        // a legitimate user who forgot isn't left stuck.
        if (response.ok) {
          const result = (await response.json().catch(() => ({}))) as { user?: { id?: string } };
          const userId = result.user?.id;
          if (userId) {
            await controlDb
              .insert(appGrants)
              .values({ userId, workspaceId, appId })
              .onConflictDoNothing();
          }
        } else {
          await response.json().catch(() => ({}));
          // Best-effort courtesy notice; never surfaced in the response.
          void sendExistingAccountNotice(body.email, body.name, application.name).catch(() => {});
        }
        return reply.code(202).send({ ok: true, pending: true, name: body.name });
      }

      // FALLBACK PATH (no SMTP configured): instant sign-up, because a
      // verification link would never arrive and nobody could complete sign-up.
      // This DOES leak account existence (status + Set-Cookie differ); the maker
      // UI warns about it via /signup-mode. Configure SMTP to close it.
      if (!response.ok) {
        await response.json().catch(() => ({}));
        return reply.code(400).send({ error: "could not complete sign-up" });
      }
      const result = (await response.json()) as { user?: { id?: string } };
      const userId = result.user?.id;
      if (!userId) return reply.code(500).send({ error: "sign-up returned no user" });

      await controlDb
        .insert(appGrants)
        .values({ userId, workspaceId, appId })
        .onConflictDoNothing();

      for (const cookie of response.headers.getSetCookie()) reply.header("set-cookie", cookie);
      return reply.code(201).send({ ok: true, name: body.name });
    },
  );

  /**
   * What the portal's front door needs before anybody is signed in.
   *
   * Read by the portal page and by the maker's app settings (to warn that
   * portal sign-up is running in the less-secure instant mode). It was
   * `/signup-mode` and answered deployment-wide flags only, which left the
   * sign-in card with no idea which app it belonged to: an end user arriving
   * from their supplier's email met an unlabelled "Create account" box on a
   * white page, and was offered a sign-up that half of all apps refuse.
   *
   * `mode` and `magicLink` and `social` stay deployment-wide facts — the card
   * cannot offer a way in this server has not been configured to answer.
   * `name`/`brandColor`/`signup` are this app's, and are answered ONLY for an
   * app that actually has a portal: somebody holding the URL is being invited
   * to sign in to it, so its name is exactly what they need, but an app that
   * publishes no portal tells a stranger nothing at all.
   */
  app.get("/portal/:workspaceId/:appId/meta", async (request) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const deployment = {
      mode: outOfBandSignup() ? "verify-email" : "instant",
      magicLink: registry.emailTransport()?.isConfigured() ?? false,
      social: portalSocialProviders(),
    };
    const { db, app: application } = await loadApp(workspaceId, appId).catch(() => ({
      db: null,
      app: null,
    }));
    const config = (application?.config ?? {}) as {
      portalSignup?: boolean;
      brandColor?: unknown;
    };
    const signup = config.portalSignup === true;
    // A portal exists if somebody can sign up for it OR there is something to
    // read once inside. Sign-up alone is a portal (the tables may come later);
    // an exposed table alone is a portal for the people already granted.
    const exposed = db && application ? await exposesATable(db, workspaceId, appId) : false;
    const portal = Boolean(application) && (signup || exposed);
    if (!portal) return { ...deployment, portal: false, signup: false };
    return {
      ...deployment,
      portal: true,
      signup,
      name: application?.name ?? "",
      brandColor: typeof config.brandColor === "string" ? config.brandColor : null,
    };
  });

  /**
   * M48 P2 — passwordless sign-in. Always answers the SAME neutral 202 (no
   * existence or configuration oracle); a link is actually sent only when the
   * app accepts sign-ups, or the email already belongs to a granted user.
   * Verifying the link signs the user in with a verified email and redirects
   * back to the portal page, which then claims its grant (see /claim).
   */
  app.post(
    "/portal/:workspaceId/:appId/magic-link",
    {
      schema: {
        summary: "Request a portal sign-in link",
        description:
          "Public and rate-limited per address. The response never reveals whether the " +
          "address is known — a link is only actually sent when it is.",
        zodBody: magicLinkSchema,
      },
    },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      if (await signupRateLimited(request.ip))
        return reply.code(429).send({ error: "too many requests — please try again later" });
      const body = magicLinkSchema.parse(request.body);
      // As it is stored, for an account and for an invitation alike. Typed
      // with a capital, an address used to match neither: the person was
      // answered 202 and sent nothing.
      const email = normaliseAddress(body.email);
      const { app: application } = await loadApp(workspaceId, appId);
      const config = (application?.config ?? {}) as { portalSignup?: boolean };

      let allowed = Boolean(application) && config.portalSignup === true;
      if (!allowed && application) {
        // Closed sign-up: only existing portal users may request a link.
        const [existing] = await controlDb
          .select({ id: users.id })
          .from(users)
          .where(eq(users.email, email))
          .limit(1);
        if (existing) {
          const [grant] = await controlDb
            .select({ id: appGrants.id })
            .from(appGrants)
            .where(
              and(
                eq(appGrants.userId, existing.id),
                eq(appGrants.workspaceId, workspaceId),
                eq(appGrants.appId, appId),
              ),
            )
            .limit(1);
          allowed = Boolean(grant);
        }
      }
      if (!allowed && application) {
        // B147 — or somebody the maker has invited. The link is how an
        // invited address proves itself; the answer below is the same 202
        // either way, so asking tells nobody who has been invited.
        const [invited] = await controlDb
          .select({ id: portalInvitations.id })
          .from(portalInvitations)
          .where(
            and(
              eq(portalInvitations.workspaceId, workspaceId),
              eq(portalInvitations.appId, appId),
              eq(portalInvitations.email, email),
            ),
          )
          .limit(1);
        allowed = Boolean(invited);
      }
      if (allowed && application) {
        const headers = new Headers(
          Object.entries(request.headers).flatMap(([key, value]) =>
            typeof value === "string" ? [[key, value] as [string, string]] : [],
          ),
        );
        // B133 — asked for on the portal's own domain: the link goes there,
        // and its token is bound to that domain's workspace. Asked for
        // anywhere else — the platform's host, or a domain that is not a
        // name for this app — it is the platform's link, as it always was.
        const forDomain = await domainLinkFor(request, workspaceId, appId, application.name);
        const send = (callbackURL: string) =>
          auth.api
            .signInMagicLink({ body: { email, name: body.name, callbackURL }, headers })
            .catch(() => {});
        if (forDomain) await domainLinkRequest.run(forDomain, () => send(forDomain.path));
        else await send(`${env.WEB_URL}/portal/${workspaceId}/${appId}`);
      }
      return reply.code(202).send({ ok: true, pending: true });
    },
  );

  /**
   * Claim portal access for the signed-in user (no grant yet). Used after a
   * magic-link sign-in lands back on the portal page. Grants what the public
   * signup endpoint would have granted — access to an app that has sign-ups
   * enabled — and, since B147, what the maker granted ahead of time: the
   * place an invitation holds for an address this account has proved.
   *
   * The invitation is looked for before the sign-up rule, on an app that
   * accepts sign-ups too: it carries an organisation and a role, and
   * somebody invited as their company's admin must not arrive as nobody in
   * particular because the door happened to be open as well.
   *
   * An address that is invited and **not proved** is answered exactly as one
   * that is not invited. Saying "verify it first" would tell whoever signed
   * up with somebody else's address that the address is on the list.
   */
  app.post(
    "/portal/:workspaceId/:appId/claim",
    { preHandler: requireUser },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const { app: application } = await loadApp(workspaceId, appId);
      if (!application) return reply.code(404).send({ error: "app not found" });
      const userId = currentUserId(request);
      const [existing] = await controlDb
        .select({ id: appGrants.id })
        .from(appGrants)
        .where(
          and(
            eq(appGrants.userId, userId),
            eq(appGrants.workspaceId, workspaceId),
            eq(appGrants.appId, appId),
          ),
        )
        .limit(1);
      if (existing) return reply.code(200).send({ ok: true });
      const redeemed = await redeemInvitation(userId, workspaceId, appId);
      if (redeemed) {
        logAction({
          userId,
          workspaceId,
          kind: "portal.invitationRedeemed",
          detail: { appId, invitationId: redeemed.id, email: redeemed.email },
        });
        return reply.code(201).send({ ok: true });
      }
      const config = (application.config ?? {}) as { portalSignup?: boolean };
      if (config.portalSignup !== true) {
        // A second look before refusing: of two claims arriving together
        // (a page opened in two tabs), the one that lost the invitation to
        // the other finds nothing to redeem, and its account has just been
        // let in all the same.
        const [meanwhile] = await controlDb
          .select({ id: appGrants.id })
          .from(appGrants)
          .where(
            and(
              eq(appGrants.userId, userId),
              eq(appGrants.workspaceId, workspaceId),
              eq(appGrants.appId, appId),
            ),
          )
          .limit(1);
        if (meanwhile) return reply.code(200).send({ ok: true });
        return reply.code(403).send({ error: "this app does not accept sign-ups" });
      }
      await controlDb
        .insert(appGrants)
        .values({ userId, workspaceId, appId })
        .onConflictDoNothing();
      return reply.code(201).send({ ok: true });
    },
  );

  // Everything below requires a session + a portal grant for this app.
  app.register(async (portal) => {
    portal.addHook("preHandler", requireUser);
    portal.addHook("preHandler", requirePortalAccess);

    /** Data routes additionally require a verified email (not /me). */
    const requireVerified = async (request: FastifyRequest, reply: FastifyReply) => {
      if (!(await isEmailVerified(currentUserId(request))))
        return reply
          .code(403)
          .send({ error: "please verify your email first", needsVerification: true });
    };

    /** Who am I + what this portal app exposes to me (tables + their fields). */
    portal.get("/portal/:workspaceId/:appId/me", async (request) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const { db, app: application } = await loadApp(workspaceId, appId);
      const rows = await db
        .select({
          id: types.id,
          parentId: types.parentId,
          kind: types.kind,
          name: types.name,
          config: types.config,
          storageKey: types.storageKey,
        })
        .from(types)
        .where(and(eq(types.workspaceId, workspaceId), eq(types.appId, appId)));
      const tables = rows
        .filter(
          (row) => row.parentId === null && (row.config as { portal?: boolean }).portal === true,
        )
        .map((table) => {
          const access = portalAccessOf(table.config);
          return {
            id: table.id,
            name: table.name,
            // What the page may show: "own" | "filter" | "all" rows, and
            // whether this table takes submissions. Informational only — the
            // entry routes re-enforce both server-side.
            access: access.mode,
            submit: access.submit,
            fields: rows
              .filter((field) => field.parentId === table.id && field.kind !== "object")
              .map((field) => ({
                id: field.id,
                kind: field.kind,
                name: field.name,
                config: field.config,
              })),
          };
        });
      return {
        appName: application?.name ?? "App",
        // Portal users are not workspace members — sign the branding image URL.
        appConfig:
          (signConfigFileUrls(application?.config, Date.now() / 1000) as Record<
            string,
            unknown
          > | null) ?? {},
        // Portal data access requires a verified email; the page shows a notice
        // and hides the tables until then.
        verified: await isEmailVerified(currentUserId(request)),
        // M58 P2: what the language switcher offers, and where it last landed.
        contentLangs: contentLangsOf(application?.config),
        lang: await grantLangOf(currentUserId(request), workspaceId, appId, application?.config),
        tables,
      };
    });

    /**
     * M58 P2 — remember which content language this end-user reads this app
     * in. Stored on the grant, not the account: languages are declared per
     * app, so "my language" is an answer per portal. Null returns to the
     * app's default; an undeclared language is refused rather than stored,
     * so the preference can never name something the switcher does not offer.
     */
    portal.put(
      "/portal/:workspaceId/:appId/lang",
      { schema: { zodBody: portalLangSchema } },
      async (request, reply) => {
        const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
        const { lang } = portalLangSchema.parse(request.body);
        const { app: application } = await loadApp(workspaceId, appId);
        if (lang !== null && !contentLangsOf(application?.config).includes(lang))
          return reply.code(422).send({ error: `"${lang}" is not a declared content language` });
        await controlDb
          .update(appGrants)
          .set({ lang })
          .where(
            and(
              eq(appGrants.userId, currentUserId(request)),
              eq(appGrants.workspaceId, workspaceId),
              eq(appGrants.appId, appId),
            ),
          );
        return { lang };
      },
    );

    /** The signed-in user's identity, for {{me.*}} filter substitution. */
    const portalIdentity = async (userId: string): Promise<PortalIdentity> => {
      const [row] = await controlDb
        .select({ email: users.email, name: users.name })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);
      return { id: userId, email: row?.email ?? "", name: row?.name ?? "" };
    };

    /** The app's root portal-exposed tables, with their fields. */
    const portalTablesOf = async (
      db: Awaited<ReturnType<typeof dataDbForWorkspace>>["db"],
      workspaceId: string,
      appId: string,
    ) => {
      const rows = await db
        .select({
          id: types.id,
          parentId: types.parentId,
          kind: types.kind,
          name: types.name,
          config: types.config,
          storageKey: types.storageKey,
        })
        .from(types)
        .where(and(eq(types.workspaceId, workspaceId), eq(types.appId, appId)));
      return rows
        .filter(
          (row) => row.parentId === null && (row.config as { portal?: boolean }).portal === true,
        )
        .map((table) => ({
          table,
          fields: rows.filter(
            (field) => field.parentId === table.id && field.kind !== "object",
          ) as FieldRow[],
        }));
    };

    /**
     * The user ids sharing my organisation in this app — me included, and
     * empty when I belong to none. Two hops rather than a join across the
     * planes: the grant says which org I am in, and the org says who else
     * is in it, both in the control plane.
     */
    const orgMemberIdsFor = async (userId: string, workspaceId: string, appId: string) => {
      const [mine] = await controlDb
        .select({ orgId: appGrants.orgId })
        .from(appGrants)
        .where(
          and(
            eq(appGrants.userId, userId),
            eq(appGrants.workspaceId, workspaceId),
            eq(appGrants.appId, appId),
          ),
        )
        .limit(1);
      if (!mine?.orgId) return [];
      const rows = await controlDb
        .select({ userId: appGrants.userId })
        .from(appGrants)
        .where(
          and(
            eq(appGrants.workspaceId, workspaceId),
            eq(appGrants.appId, appId),
            eq(appGrants.orgId, mine.orgId),
          ),
        );
      return rows.map((row) => row.userId);
    };

    /**
     * M48 — who else is in my organisation, for an org ADMIN.
     *
     * This is what makes the role more than a column: once rows are shared
     * inside an organisation, somebody has to be able to see who that
     * includes. A plain member is refused — they can already see the org's
     * records, and the roster of people is a different fact.
     */
    portal.get("/portal/:workspaceId/:appId/org", async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const [mine] = await controlDb
        .select({ orgId: appGrants.orgId, role: appGrants.role })
        .from(appGrants)
        .where(
          and(
            eq(appGrants.userId, currentUserId(request)),
            eq(appGrants.workspaceId, workspaceId),
            eq(appGrants.appId, appId),
          ),
        )
        .limit(1);
      if (!mine?.orgId) return reply.code(404).send({ error: "you are not in an organisation" });
      if (endUserRoleOf(mine.role) !== "admin")
        return reply.code(403).send({ error: "only an organisation admin can see its people" });
      const [org] = await controlDb
        .select({ id: portalOrgs.id, name: portalOrgs.name })
        .from(portalOrgs)
        .where(eq(portalOrgs.id, mine.orgId))
        .limit(1);
      const members = await controlDb
        .select({
          userId: appGrants.userId,
          name: users.name,
          email: users.email,
          role: appGrants.role,
          joinedAt: appGrants.createdAt,
        })
        .from(appGrants)
        .innerJoin(users, eq(users.id, appGrants.userId))
        .where(
          and(
            eq(appGrants.workspaceId, workspaceId),
            eq(appGrants.appId, appId),
            eq(appGrants.orgId, mine.orgId),
          ),
        )
        .orderBy(appGrants.createdAt);
      return {
        org: { id: org?.id ?? mine.orgId, name: org?.name ?? "" },
        members: members.map((member) => ({ ...member, role: endUserRoleOf(member.role) })),
      };
    });

    /**
     * M48 — everything this app holds about me, for me (GDPR art. 15/20).
     *
     * "Mine" is what I CREATED, not what I can see: a table published to the
     * portal with access "all" is the maker's data that I am allowed to
     * read, and handing me a copy of it under the banner of my own subject
     * access would be a leak dressed as a right. Scrubbed as a viewer for
     * the same reason every other portal read is — I cannot export a field
     * I cannot read — and translations come along, since a record's French
     * title is as much my submission as its English one.
     */
    portal.get(
      "/portal/:workspaceId/:appId/export",
      { preHandler: requireVerified },
      async (request, reply) => {
        const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
        const userId = currentUserId(request);
        // Assembling this reads every portal table; a modest per-user budget
        // keeps a download button from becoming a way to spin the database.
        const { limited } = await rateLimit(`portal-export:${userId}`, 60 * 60 * 1000, 20);
        if (limited) return reply.code(429).send({ error: "too many exports, try again later" });

        const { db, app: application } = await loadApp(workspaceId, appId);
        const [me] = await controlDb
          .select({
            email: users.email,
            name: users.name,
            emailVerified: users.emailVerified,
            locale: users.locale,
          })
          .from(users)
          .where(eq(users.id, userId))
          .limit(1);
        const [grant] = await controlDb
          .select({ grantedAt: appGrants.createdAt, lang: appGrants.lang })
          .from(appGrants)
          .where(
            and(
              eq(appGrants.userId, userId),
              eq(appGrants.workspaceId, workspaceId),
              eq(appGrants.appId, appId),
            ),
          )
          .limit(1);

        const tables = [];
        for (const { table, fields } of await portalTablesOf(db, workspaceId, appId)) {
          const entryTable = entryTableFor(table.id);
          const rows = await db
            .select()
            .from(entryTable)
            .where(
              and(
                eq(entryTable.workspaceId, workspaceId),
                eq(entryTable.appId, appId),
                eq(entryTable.createdBy, userId),
              ),
            );
          tables.push({
            id: table.id,
            name: table.name,
            records: signFileUrlsInRows(
              rows.map((row) =>
                toWire(row, {
                  fields,
                  registry,
                  typeId: table.id,
                  role: "viewer",
                  withI18n: true,
                }),
              ),
              Date.now() / 1000,
            ),
          });
        }

        return {
          app: { id: appId, name: application?.name ?? "" },
          account: {
            email: me?.email ?? "",
            name: me?.name ?? "",
            emailVerified: me?.emailVerified ?? false,
            locale: me?.locale ?? "en",
            grantedAt: grant?.grantedAt ?? null,
            contentLang: grant?.lang ?? null,
          },
          tables,
        };
      },
    );

    /**
     * M48 — end my relationship with this app (GDPR art. 17).
     *
     * The grant always goes: access is mine to give up. What happens to the
     * records I submitted is the CONTROLLER's call, not mine — the maker
     * keeps the books, and a supplier must not be able to take the orders
     * they placed out of them. So `erasureModeOf` decides: detach by
     * default (the rows survive, `created_by` severed, so they stop
     * pointing at a person), or delete where the maker has opted in
     * knowing their own retention obligations.
     *
     * The platform ACCOUNT is deliberately untouched — it may hold other
     * portals, or be somebody's maker account elsewhere. This erases a
     * relationship with one app, which is exactly what it is asked for.
     *
     * Not gated on email verification, unlike the reads: verification
     * protects the maker's data from a stranger, and there is no such risk
     * in letting somebody end their own access.
     */
    portal.delete("/portal/:workspaceId/:appId/me", async (request) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const userId = currentUserId(request);
      const { db, app: application } = await loadApp(workspaceId, appId);
      const mode = erasureModeOf(application?.config);

      let records = 0;
      let historyRows = 0;
      const erased: RecomputeEvent[] = [];
      for (const { table } of await portalTablesOf(db, workspaceId, appId)) {
        const entryTable = entryTableFor(table.id);
        const scope = and(
          eq(entryTable.workspaceId, workspaceId),
          eq(entryTable.appId, appId),
          eq(entryTable.createdBy, userId),
        );
        if (mode === "delete") {
          const gone = await db
            .delete(entryTable)
            .where(scope)
            .returning({ id: entryTable.id, data: entryTable.data });
          records += gone.length;
          // B155 — what hangs off the records goes with them, as for any
          // deleted record (its thread, its links, its files), and so does
          // their history, which a member's delete keeps: what the person
          // asked to have removed is in every one of them.
          const goneIds = gone.map((row) => row.id);
          for (const row of gone) {
            markOrphans(workspaceId, fileUrlsIn(row.data));
            erased.push({
              workspaceId,
              appId,
              typeId: table.id,
              entryId: row.id,
              before: row.data,
            });
          }
          await forgetEntryLinks(db, workspaceId, goneIds);
          await forgetComments(db, workspaceId, goneIds);
          historyRows += await purgeEntryHistory(db, workspaceId, goneIds);
        } else {
          const touched = await db
            .update(entryTable)
            .set({ createdBy: null })
            .where(scope)
            .returning({ id: entryTable.id });
          records += touched.length;
        }
      }

      await controlDb
        .delete(appGrants)
        .where(
          and(
            eq(appGrants.userId, userId),
            eq(appGrants.workspaceId, workspaceId),
            eq(appGrants.appId, appId),
          ),
        );
      logAction({
        userId,
        workspaceId,
        kind: "portal.erased",
        // How many rows left the workspace's history chain, so that its
        // count stays accounted for (B155).
        detail: { appId, mode, records, historyRows },
      });
      bus.publish({ scope: "entries", action: "updated", workspaceId, appId });
      scheduleRecompute({ db }, registry, erased);

      return {
        mode,
        records,
        app: application?.name ?? "",
        /**
         * Said out loud because it is the honest limit: severing
         * `created_by` unlinks a record from the platform's idea of who
         * made it, and reaches nothing the maker modelled INSIDE the row.
         * An "email" column still holds an address, and only the maker can
         * decide whether their records may lose it.
         */
        note:
          mode === "delete"
            ? "Your access and the records you submitted have been deleted."
            : "Your access is removed. Records you submitted stay with the app's owner, no longer linked to your account — ask them directly about anything stored inside those records.",
      };
    });

    /**
     * My visible records in a portal table. Row-level security is decided by
     * the maker's per-table rule (portalAccess): own rows (default), a filter
     * over the data with {{me.*}} substituted, or all rows. Always enforced
     * here, never taken from the client.
     */
    portal.get(
      "/portal/:workspaceId/:appId/entries",
      { preHandler: requireVerified },
      async (request, reply) => {
        const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
        const { typeId, lang } = request.query as { typeId?: string; lang?: string };
        if (!typeId) return reply.code(400).send({ error: "typeId is required" });
        const { db, app: application } = await loadApp(workspaceId, appId);
        // M58 P2: explicit ?lang= wins ("" says the default, out loud), else
        // the grant's stored preference. Both only resolve to a declared
        // language — a stray value is a no-op, same rule as the open page.
        const declared = contentLangsOf(application?.config);
        const contentLang =
          lang !== undefined
            ? declared.includes(lang)
              ? lang
              : undefined
            : ((await grantLangOf(
                currentUserId(request),
                workspaceId,
                appId,
                application?.config,
              )) ?? undefined);
        const table = await portalTable(db, workspaceId, appId, typeId);
        if (!table) return reply.code(403).send({ error: "not a portal table" });
        const fields = await fieldsOfType(db, workspaceId, typeId);
        const access = portalAccessOf(table.config);
        const entryTable = entryTableFor(typeId);
        const conditions = [eq(entryTable.workspaceId, workspaceId), eq(entryTable.appId, appId)];
        if (access.mode === "own" || access.mode === "org") {
          // M48 — whose rows I may see. `ownerIdsForScope` is the pure
          // decision (and the one place the org-less fallback is spelled
          // out); this only supplies the org's membership to it.
          const owners = ownerIdsForScope(
            access,
            currentUserId(request),
            access.mode === "org"
              ? await orgMemberIdsFor(currentUserId(request), workspaceId, appId)
              : [],
          );
          if (owners) conditions.push(inArray(entryTable.createdBy, owners));
        } else if (access.mode === "filter") {
          const me = await portalIdentity(currentUserId(request));
          // B35 P2: an access rule is evaluated in the workspace's zone. The
          // requester must not be able to move a day boundary and widen it.
          const translated = translateFilters(
            fields,
            substituteMeTokens(access.filters, me),
            registry,
            await resolveScopeZone(workspaceId),
          );
          // A broken rule must fail CLOSED (no rows), not open.
          if (translated.errors.length > 0 || translated.conditions.length === 0)
            return reply.code(200).send([]);
          conditions.push(...translated.conditions);
        } // "all": no extra condition — the maker published the table.
        const rows = await db
          .select()
          .from(entryTable)
          .where(and(...conditions));
        // Portal users see the data as a viewer (field ACL applies). They are not
        // workspace members, so sign any /files image URLs so they can load them.
        // Portal users are not members: they read as a viewer, so the field
        // ACL applies to them like anyone else.
        const scrubbed = rows.map((row) =>
          toWire(row, { fields, registry, typeId, role: "viewer", lang: contentLang }),
        );
        return signFileUrlsInRows(scrubbed, Date.now() / 1000);
      },
    );

    /** Submit one of my records to a portal table. */
    portal.post(
      "/portal/:workspaceId/:appId/entries",
      {
        preHandler: requireVerified,
        schema: {
          summary: "Submit a record through the portal",
          description: "Only tables the app exposes to the portal with submit access accept this.",
          zodBody: entrySchema,
        },
      },
      async (request, reply) => {
        const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
        const body = entrySchema.parse(request.body);
        const { db } = await loadApp(workspaceId, appId);
        const table = await portalTable(db, workspaceId, appId, body.typeId);
        if (!table) return reply.code(403).send({ error: "not a portal table" });
        if (!portalAccessOf(table.config).submit)
          return reply.code(403).send({ error: "this table does not accept submissions" });
        // The entry quota binds here too, and this is the path where it
        // matters most: an app with `portalSignup` open mints accounts from
        // unauthenticated requests, so "how many records may this workspace
        // hold" was being asked of every door except the one strangers use.
        // Same omission the workflow engine had, found by the same audit.
        const quotaError = await entryQuotaError(db, workspaceId, 1);
        if (quotaError) return reply.code(422).send({ errors: [{ message: quotaError }] });
        const fields = await fieldsOfType(db, workspaceId, body.typeId);
        const data = prepareEntryData(fields, body.data, registry, {
          isCreate: true,
          zone: await resolveRequestZone(request, workspaceId),
          workspaceZone: await resolveScopeZone(workspaceId),
        });
        await applySequences(workspaceId, fields, data);
        const errors = validateEntryData(
          fields,
          data,
          registry,
          await writeRulesOf(db, workspaceId, body.typeId),
        );
        if (errors.length > 0) return reply.code(422).send({ errors });
        const uniqueErrors = await uniqueConstraintErrors(
          db,
          workspaceId,
          body.typeId,
          fields,
          data,
        );
        if (uniqueErrors.length > 0) return reply.code(422).send({ errors: uniqueErrors });
        const aggregateErrors = await aggregateRuleErrors(
          db,
          workspaceId,
          { typeId: body.typeId, entryId: null, parentId: null, data },
          registry,
        );
        if (aggregateErrors.length > 0) return reply.code(422).send({ errors: aggregateErrors });
        const periodErrors = await periodLockErrors(db, workspaceId, {
          typeId: body.typeId,
          entryId: null,
          parentId: null,
          data,
        });
        if (periodErrors.length > 0) return reply.code(422).send({ errors: periodErrors });
        const entryTable = entryTableFor(body.typeId);
        const [entry] = await db
          .insert(entryTable)
          .values({
            workspaceId,
            appId,
            data: toStorage(fields, data),
            createdBy: currentUserId(request),
          })
          .returning();
        if (!entry) throw new Error("insert returned no row");
        // B154 — the customer is a signed-in person, so this is the same row
        // a member's create writes, under the customer's account and the
        // domain they came in on.
        recordEntryHistory(db, {
          workspaceId,
          entryId: entry.id,
          typeId: body.typeId,
          action: "created",
          data: entry.data,
          changedBy: currentUserId(request),
        });
        bus.publish({
          scope: "entries",
          action: "created",
          workspaceId,
          appId,
          typeId: body.typeId,
          id: entry.id,
        });
        scheduleRecompute({ db }, registry, {
          workspaceId,
          appId,
          typeId: body.typeId,
          entryId: entry.id,
        });
        return reply
          .code(201)
          .send(toWire(entry, { fields, registry, typeId: body.typeId, role: "viewer" }));
      },
    );

    /** Update one of my own records. */
    portal.patch(
      "/portal/:workspaceId/:appId/entries/:entryId",
      {
        preHandler: requireVerified,
        schema: {
          summary: "Update a record through the portal",
          zodBody: portalUpdateSchema,
        },
      },
      /**
       * `attempt` is this handler calling itself when the record was written
       * between its read and its write — see the same shape on the edit
       * route in routes/entries.ts, and modules/entries/versionedWrite.ts
       * for why.
       */
      async function editOwnRecord(request, reply, attempt = 0): Promise<unknown> {
        const { workspaceId, appId, entryId } = request.params as {
          workspaceId: string;
          appId: string;
          entryId: string;
        };
        const body = portalUpdateSchema.parse(request.body);
        const { typeId } = request.query as { typeId?: string };
        if (!typeId) return reply.code(400).send({ error: "typeId query param is required" });
        const { db } = await loadApp(workspaceId, appId);
        const entryTable = entryTableFor(typeId);
        const [found] = await db
          .select({ entry: entryTable, version: rowVersion(entryTable) })
          .from(entryTable)
          .where(and(eq(entryTable.workspaceId, workspaceId), eq(entryTable.id, entryId)))
          .limit(1);
        const existing = found?.entry;
        if (!found || !existing) return reply.code(404).send({ error: "record not found" });
        if (existing.createdBy !== currentUserId(request))
          return reply.code(403).send({ error: "you can only edit records you created" });
        const table = await portalTable(db, workspaceId, appId, typeId);
        if (!table) return reply.code(403).send({ error: "not a portal table" });
        if (!portalAccessOf(table.config).submit)
          return reply.code(403).send({ error: "this table does not accept submissions" });
        const fields = await fieldsOfType(db, workspaceId, typeId);
        const roErrors = readOnlyFieldErrors(fields, fromStorage(fields, existing.data), body.data);
        if (roErrors.length > 0) return reply.code(403).send({ errors: roErrors });
        const merged = prepareEntryData(
          fields,
          { ...fromStorage(fields, existing.data), ...body.data },
          registry,
          {
            isCreate: false,
            zone: await resolveRequestZone(request, workspaceId),
            workspaceZone: await resolveScopeZone(workspaceId),
          },
        );
        const errors = validateEntryData(
          fields,
          merged,
          registry,
          await writeRulesOf(db, workspaceId, typeId),
        );
        if (errors.length > 0) return reply.code(422).send({ errors });
        const uniqueErrors = await uniqueConstraintErrors(
          db,
          workspaceId,
          typeId,
          fields,
          merged,
          entryId,
        );
        if (uniqueErrors.length > 0) return reply.code(422).send({ errors: uniqueErrors });
        const aggregateErrors = await aggregateRuleErrors(
          db,
          workspaceId,
          { typeId, entryId, parentId: existing.parentId ?? null, data: merged },
          registry,
        );
        if (aggregateErrors.length > 0) return reply.code(422).send({ errors: aggregateErrors });
        const periodErrors = await periodLockErrors(db, workspaceId, {
          typeId,
          entryId,
          parentId: existing.parentId ?? null,
          data: merged,
          storedData: fromStorage(fields, existing.data),
        });
        if (periodErrors.length > 0) return reply.code(422).send({ errors: periodErrors });
        const [updated] = await db
          .update(entryTable)
          .set({ data: toStorage(fields, merged), updatedAt: new Date() })
          .where(
            and(
              eq(entryTable.workspaceId, workspaceId),
              eq(entryTable.id, entryId),
              // Still the record the customer's change was merged onto.
              atVersion(entryTable, found.version),
            ),
          )
          .returning();
        if (!updated) {
          // Written meanwhile — by a member working the same record from
          // inside the app, most likely. Done again from the read, so the
          // customer's field is laid over what the member left.
          if (attempt < WRITE_ATTEMPTS - 1)
            return editOwnRecord.call(this, request, reply, attempt + 1);
          return reply
            .code(409)
            .send({ error: "this record kept changing while it was being saved — try again" });
        }
        // B154 — as for a member's edit: the record before the change, and
        // only once the versioned write has landed, so a retried attempt
        // leaves no row for a change that never happened.
        recordEntryHistory(db, {
          workspaceId,
          entryId,
          typeId,
          action: "updated",
          data: existing.data,
          changedBy: currentUserId(request),
        });
        bus.publish({
          scope: "entries",
          action: "updated",
          workspaceId,
          appId,
          typeId,
          id: entryId,
        });
        scheduleRecompute({ db }, registry, {
          workspaceId,
          appId,
          typeId,
          entryId,
          before: existing.data,
        });
        return toWire(updated, { fields, registry, typeId, role: "viewer" });
      },
    );

    /**
     * M60 — the notebook pages this portal shows: a customer-facing knowledge
     * base, in the same notebook the makers write their runbooks in.
     *
     * **Not gated on a verified email**, unlike the data routes above, and
     * deliberately: verification guards *records*. Prose the maker chose to put
     * in front of their customers is the thing an unverified user most needs to
     * read — including, quite often, the page explaining what verification is.
     *
     * The list is the maker's list, in the maker's order. There is no tree
     * here: a portal reader is being shown a handful of chosen pages, not given
     * the run of the notebook, and reconstructing the authoring hierarchy would
     * imply a completeness the selection does not have.
     */
    portal.get("/portal/:workspaceId/:appId/pages", async (request) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const { db, app: application } = await loadApp(workspaceId, appId);
      const chosen = portalPageIdsOf(application?.config);
      if (chosen.length === 0) return { pages: [] };
      const pageTypeId = await pageTypeIdOf(db, workspaceId, appId);
      if (!pageTypeId) return { pages: [] };
      return { pages: await pageTitles(db, { workspaceId, appId, pageTypeId }, chosen) };
    });

    /**
     * One page, read exactly as the public reader reads it.
     *
     * `loadPublicPage` rather than a second reader, which carries M60 P2's
     * composition rule across for free: an embed draws live data **only if the
     * thing embedded is published in its own right**. So putting a page in the
     * portal grants prose and nothing else — a portal grant is not a set of
     * data permissions, and a page must not become the door that turns it into
     * one.
     *
     * What a portal reader gets that a stranger does not is the *page*: it has
     * no public token, and the grant is what reaches it.
     */
    portal.get("/portal/:workspaceId/:appId/pages/:pageId", async (request, reply) => {
      const { workspaceId, appId, pageId } = request.params as {
        workspaceId: string;
        appId: string;
        pageId: string;
      };
      const { db, app: application } = await loadApp(workspaceId, appId);
      // Membership of the maker's list is the whole permission check: a page id
      // from elsewhere in the notebook is not "forbidden", it is not on offer.
      if (!portalPageIdsOf(application?.config).includes(pageId))
        return reply.code(404).send({ error: "page not found" });
      const pageTypeId = await pageTypeIdOf(db, workspaceId, appId);
      if (!pageTypeId) return reply.code(404).send({ error: "page not found" });
      const page = await loadPublicPage(db, { workspaceId, pageTypeId, pageId });
      if (!page) return reply.code(404).send({ error: "page not found" });
      return page;
    });
  });

  // ---- Maker side: portal end-user management (admin+) ---------------------
  app.register(async (maker) => {
    maker.addHook("preHandler", requireUser);
    maker.addHook("preHandler", requireWorkspaceMember);
    maker.addHook("preHandler", requireAppAccess);
    maker.addHook("preHandler", requireCapability("portal.manage"));

    /** Who holds a portal grant for this app. */
    maker.get("/workspaces/:workspaceId/applications/:appId/portal-users", async (request) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      return controlDb
        .select({
          userId: appGrants.userId,
          name: users.name,
          email: users.email,
          emailVerified: users.emailVerified,
          grantedAt: appGrants.createdAt,
          orgId: appGrants.orgId,
          role: appGrants.role,
        })
        .from(appGrants)
        .innerJoin(users, eq(users.id, appGrants.userId))
        .where(and(eq(appGrants.workspaceId, workspaceId), eq(appGrants.appId, appId)))
        .orderBy(appGrants.createdAt);
    });

    /** M48 — the organisations this app's portal knows. */
    maker.get("/workspaces/:workspaceId/applications/:appId/portal-orgs", async (request) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      return controlDb
        .select({ id: portalOrgs.id, name: portalOrgs.name, createdAt: portalOrgs.createdAt })
        .from(portalOrgs)
        .where(and(eq(portalOrgs.workspaceId, workspaceId), eq(portalOrgs.appId, appId)))
        .orderBy(portalOrgs.name);
    });

    maker.post(
      "/workspaces/:workspaceId/applications/:appId/portal-orgs",
      { schema: { zodBody: portalOrgSchema } },
      async (request, reply) => {
        const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
        const { name } = portalOrgSchema.parse(request.body);
        const [org] = await controlDb
          .insert(portalOrgs)
          .values({ workspaceId, appId, name })
          .returning();
        logAction({
          userId: currentUserId(request),
          workspaceId,
          kind: "portal.orgCreated",
          detail: { appId, orgId: org?.id },
        });
        return reply.code(201).send(org);
      },
    );

    /**
     * Deleting an organisation leaves its people with their access — the
     * grant's `org_id` goes null (ON DELETE SET NULL). Losing the group is
     * not losing the relationship, and an end-user must not be signed out
     * of a supplier portal because somebody tidied up a list.
     */
    maker.delete(
      "/workspaces/:workspaceId/applications/:appId/portal-orgs/:orgId",
      async (request, reply) => {
        const { workspaceId, appId, orgId } = request.params as {
          workspaceId: string;
          appId: string;
          orgId: string;
        };
        const gone = await controlDb
          .delete(portalOrgs)
          .where(
            and(
              eq(portalOrgs.id, orgId),
              eq(portalOrgs.workspaceId, workspaceId),
              eq(portalOrgs.appId, appId),
            ),
          )
          .returning({ id: portalOrgs.id });
        if (gone.length === 0) return reply.code(404).send({ error: "no such organisation" });
        return reply.code(204).send();
      },
    );

    /**
     * M48 — put an end-user in an organisation, and set their role in it.
     *
     * The org is re-checked against THIS app before it is stored: an id
     * from another app's portal (or another workspace's) must not become a
     * grant's org, or one maker's roster would leak through the other's
     * member list.
     */
    maker.patch(
      "/workspaces/:workspaceId/applications/:appId/portal-users/:userId",
      { schema: { zodBody: portalGrantSchema } },
      async (request, reply) => {
        const { workspaceId, appId, userId } = request.params as {
          workspaceId: string;
          appId: string;
          userId: string;
        };
        const body = portalGrantSchema.parse(request.body);
        if (body.orgId) {
          const [org] = await controlDb
            .select({ id: portalOrgs.id })
            .from(portalOrgs)
            .where(
              and(
                eq(portalOrgs.id, body.orgId),
                eq(portalOrgs.workspaceId, workspaceId),
                eq(portalOrgs.appId, appId),
              ),
            )
            .limit(1);
          if (!org) return reply.code(422).send({ error: "no such organisation in this app" });
        }
        const [updated] = await controlDb
          .update(appGrants)
          .set({
            ...(body.orgId !== undefined ? { orgId: body.orgId } : {}),
            ...(body.role !== undefined ? { role: body.role } : {}),
          })
          .where(
            and(
              eq(appGrants.userId, userId),
              eq(appGrants.workspaceId, workspaceId),
              eq(appGrants.appId, appId),
            ),
          )
          .returning({ id: appGrants.id, orgId: appGrants.orgId, role: appGrants.role });
        if (!updated) return reply.code(404).send({ error: "no such portal user" });
        logAction({
          userId: currentUserId(request),
          workspaceId,
          kind: "portal.grantUpdated",
          detail: { appId, portalUserId: userId, orgId: updated.orgId, role: updated.role },
        });
        return updated;
      },
    );

    /** Revoke a portal grant (the platform account itself is untouched). */
    maker.delete(
      "/workspaces/:workspaceId/applications/:appId/portal-users/:userId",
      async (request, reply) => {
        const { workspaceId, appId, userId } = request.params as {
          workspaceId: string;
          appId: string;
          userId: string;
        };
        const gone = await controlDb
          .delete(appGrants)
          .where(
            and(
              eq(appGrants.userId, userId),
              eq(appGrants.workspaceId, workspaceId),
              eq(appGrants.appId, appId),
            ),
          )
          .returning({ id: appGrants.id });
        if (gone.length === 0) return reply.code(404).send({ error: "no such portal user" });
        logAction({
          userId: currentUserId(request),
          workspaceId,
          kind: "portal.revoked",
          detail: { appId, portalUserId: userId },
        });
        return reply.code(204).send();
      },
    );

    // ---- B147: letting a named person in ---------------------------------

    const invitationsOf = (workspaceId: string, appId: string) =>
      and(eq(portalInvitations.workspaceId, workspaceId), eq(portalInvitations.appId, appId));

    /**
     * Who has been invited and has not arrived, and what the maker needs to
     * tell them by hand: where the portal is, and whether this deployment
     * can write to them itself.
     *
     * `address` is null for an app with no portal — there is nowhere to
     * send anybody, and the panel says what to do about that instead.
     */
    maker.get(
      "/workspaces/:workspaceId/applications/:appId/portal-invitations",
      async (request, reply) => {
        const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
        const { db, app: application } = await loadApp(workspaceId, appId);
        if (!application) return reply.code(404).send({ error: "app not found" });
        const config = (application.config ?? {}) as { portalSignup?: boolean };
        const portal =
          config.portalSignup === true || (await exposesATable(db, workspaceId, appId));
        const invitations = await controlDb
          .select({
            id: portalInvitations.id,
            email: portalInvitations.email,
            orgId: portalInvitations.orgId,
            role: portalInvitations.role,
            createdAt: portalInvitations.createdAt,
            lastSentAt: portalInvitations.lastSentAt,
          })
          .from(portalInvitations)
          .where(invitationsOf(workspaceId, appId))
          .orderBy(portalInvitations.createdAt, portalInvitations.email);
        return {
          portal,
          address: portal ? await portalAddressOf(workspaceId, appId) : null,
          mail: outOfBandSignup(),
          max: MAX_ADDRESSES,
          invitations,
        };
      },
    );

    /**
     * Invite the addresses in a typed or pasted list.
     *
     * All of a list or none of an over-long one: a list cut at two hundred
     * would leave the maker working out which of their customers fell off
     * the end. Within the limit every address is answered for by name —
     * invited, already invited, already in, or not an address — because
     * "184 invited" about a list of 190 is a question, not an answer.
     *
     * Refused for an app with no portal: the invitation would be an email
     * pointing at a page that says there is nothing here.
     */
    maker.post(
      "/workspaces/:workspaceId/applications/:appId/portal-invitations",
      { schema: { zodBody: portalInviteSchema } },
      async (request, reply) => {
        const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
        const body = portalInviteSchema.parse(request.body);
        const userId = currentUserId(request);
        const { limited } = await rateLimit(
          `portal-invite:${workspaceId}`,
          HOUR_MS,
          INVITE_CALLS_PER_HOUR,
        );
        if (limited)
          return reply.code(429).send({ error: "too many invitations — please try again later" });
        const { db, app: application } = await loadApp(workspaceId, appId);
        if (!application) return reply.code(404).send({ error: "app not found" });
        const config = (application.config ?? {}) as { portalSignup?: boolean };
        if (config.portalSignup !== true && !(await exposesATable(db, workspaceId, appId)))
          return reply.code(409).send({
            error: "this app has no portal yet — show a table in the portal first",
            noPortal: true,
          });

        const parsed = parseAddresses(body.addresses);
        if (parsed.addresses.length > MAX_ADDRESSES)
          return reply.code(422).send({
            error: `that is ${parsed.addresses.length} addresses — at most ${MAX_ADDRESSES} at a time`,
            tooMany: true,
          });
        if (parsed.addresses.length === 0)
          return reply.code(422).send({
            error: "there is no email address in that",
            invalid: parsed.invalid,
          });
        // The same check a grant's organisation gets, for the same reason:
        // an id from another app's portal must not become a place here.
        if (body.orgId) {
          const [org] = await controlDb
            .select({ id: portalOrgs.id })
            .from(portalOrgs)
            .where(
              and(
                eq(portalOrgs.id, body.orgId),
                eq(portalOrgs.workspaceId, workspaceId),
                eq(portalOrgs.appId, appId),
              ),
            )
            .limit(1);
          if (!org) return reply.code(422).send({ error: "no such organisation in this app" });
        }

        // Who is already in — by the address they sign in with, or by
        // another they have proved. Either would redeem the invitation, and
        // neither ever will: `claim` answers somebody with access before it
        // looks for one.
        const holders = await controlDb
          .select({ email: users.email })
          .from(appGrants)
          .innerJoin(users, eq(users.id, appGrants.userId))
          .where(
            and(
              eq(appGrants.workspaceId, workspaceId),
              eq(appGrants.appId, appId),
              inArray(users.email, parsed.addresses),
            ),
          );
        const holdersByOther = await controlDb
          .select({ email: userEmails.email })
          .from(appGrants)
          .innerJoin(userEmails, eq(userEmails.userId, appGrants.userId))
          .where(
            and(
              eq(appGrants.workspaceId, workspaceId),
              eq(appGrants.appId, appId),
              isNotNull(userEmails.verifiedAt),
              inArray(userEmails.email, parsed.addresses),
            ),
          );
        const pending = await controlDb
          .select({ email: portalInvitations.email })
          .from(portalInvitations)
          .where(
            and(
              invitationsOf(workspaceId, appId),
              inArray(portalInvitations.email, parsed.addresses),
            ),
          );
        const outcome = sortInvites(parsed.addresses, {
          pending: new Set(pending.map((row) => row.email)),
          withAccess: new Set(
            [...holders, ...holdersByOther].map((row) => normaliseAddress(row.email)),
          ),
        });

        const created =
          outcome.invited.length > 0
            ? await controlDb
                .insert(portalInvitations)
                .values(
                  outcome.invited.map((email) => ({
                    workspaceId,
                    appId,
                    email,
                    orgId: body.orgId ?? null,
                    role: invitedRole(body.role),
                    invitedBy: userId,
                  })),
                )
                // Somebody else inviting the same address in the same
                // second: theirs stands, and it is reported as already there.
                .onConflictDoNothing()
                .returning({ id: portalInvitations.id, email: portalInvitations.email })
            : [];
        const invited = created.map((row) => row.email);
        const already = [
          ...outcome.already,
          ...outcome.invited.filter((email) => !invited.includes(email)),
        ];
        // Naming somebody again is how their place is changed before they
        // arrive. Only what was said: a list pasted a second time with no
        // organisation chosen does not take everybody out of theirs.
        if (already.length > 0 && (body.orgId !== undefined || body.role !== undefined)) {
          await controlDb
            .update(portalInvitations)
            .set({
              ...(body.orgId !== undefined ? { orgId: body.orgId } : {}),
              ...(body.role !== undefined ? { role: body.role } : {}),
            })
            .where(
              and(invitationsOf(workspaceId, appId), inArray(portalInvitations.email, already)),
            );
        }
        if (invited.length > 0) {
          logAction({
            userId,
            workspaceId,
            kind: "portal.invited",
            detail: { appId, emails: invited, orgId: body.orgId ?? null, role: body.role },
          });
        }
        const [inviter] = await controlDb
          .select({ locale: users.locale })
          .from(users)
          .where(eq(users.id, userId))
          .limit(1);
        // Only the new ones are written to: somebody invited last week is
        // not mailed again because their name was in this week's list.
        void mailInvitations(workspaceId, appId, created, { locale: inviter?.locale }).catch(
          (error) => console.error("[portal] invitation mail failed:", (error as Error).message),
        );
        return reply.code(invited.length > 0 ? 201 : 200).send({
          invited,
          already,
          hasAccess: outcome.hasAccess,
          invalid: parsed.invalid,
          mailed: outOfBandSignup(),
          address: await portalAddressOf(workspaceId, appId),
        });
      },
    );

    /** Take an invitation back. Nobody is told; the address is simply not let in. */
    maker.delete(
      "/workspaces/:workspaceId/applications/:appId/portal-invitations/:invitationId",
      async (request, reply) => {
        const { workspaceId, appId, invitationId } = request.params as {
          workspaceId: string;
          appId: string;
          invitationId: string;
        };
        const gone = await controlDb
          .delete(portalInvitations)
          .where(and(invitationsOf(workspaceId, appId), eq(portalInvitations.id, invitationId)))
          .returning({ id: portalInvitations.id, email: portalInvitations.email });
        if (gone.length === 0) return reply.code(404).send({ error: "no such invitation" });
        logAction({
          userId: currentUserId(request),
          workspaceId,
          kind: "portal.invitationRevoked",
          detail: { appId, invitationId, email: gone[0]?.email },
        });
        return reply.code(204).send();
      },
    );

    /**
     * Write to an invited address again. Refused where this deployment has
     * no mail server, rather than answered as done: the maker has to be the
     * one to tell them, and must know it.
     */
    maker.post(
      "/workspaces/:workspaceId/applications/:appId/portal-invitations/:invitationId/send",
      async (request, reply) => {
        const { workspaceId, appId, invitationId } = request.params as {
          workspaceId: string;
          appId: string;
          invitationId: string;
        };
        const [invitation] = await controlDb
          .select({ id: portalInvitations.id, email: portalInvitations.email })
          .from(portalInvitations)
          .where(and(invitationsOf(workspaceId, appId), eq(portalInvitations.id, invitationId)))
          .limit(1);
        if (!invitation) return reply.code(404).send({ error: "no such invitation" });
        if (!outOfBandSignup())
          return reply.code(409).send({ error: "this server sends no email", noMail: true });
        const { limited } = await rateLimit(
          `portal-invite-resend:${invitation.id}`,
          HOUR_MS,
          INVITE_RESEND_PER_HOUR,
        );
        if (limited)
          return reply
            .code(429)
            .send({ error: "this invitation was just sent — please try again later" });
        const [inviter] = await controlDb
          .select({ locale: users.locale })
          .from(users)
          .where(eq(users.id, currentUserId(request)))
          .limit(1);
        const sent = await mailInvitations(workspaceId, appId, [invitation], {
          locale: inviter?.locale,
        });
        if (sent === 0)
          return reply.code(503).send({ error: "the email could not be sent — try again later" });
        return reply.code(202).send({ ok: true });
      },
    );
  });
}
