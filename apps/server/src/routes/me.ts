import { randomBytes } from "node:crypto";
import { controlSchema, idSchema } from "@simitless/core";
import { isValidZone } from "@simitless/plugin-sdk";
import { and, desc, eq, gt, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { ATTEMPT_WINDOW_MS, stepUpAttemptBuckets } from "../auth/attemptLimits";
import {
  currentUserId,
  hashApiToken,
  refuseApiTokenWhereSessionOnly,
  requireUser,
} from "../auth/session";
import { OIDC_PROVIDER_ID } from "../auth/auth";
import { configuredOidcProvider } from "../auth/oidcProvider";
import { recordStepUp, requireStepUp, stepUpStateFor, verifyStepUp } from "../auth/stepUp";
import {
  authorizeUrl,
  decodeState,
  discover,
  encodeState,
  newNonce,
  safeReturnTo,
  verifyReauth,
} from "../auth/ssoStepUp";
import { env } from "../config";
import { controlDb } from "../db/control";
import { logAction } from "../modules/audit";
import { sendMail } from "../modules/email";
import { sendTemplated, unsubscribeSignatureMatches } from "../modules/emailTemplates";
import { geocodeHits, geocodeUrl } from "../modules/geocode";
import { escapeHtml, htmlPage, PLATFORM_PAGE_CSP } from "../modules/html";
import { tooManyAttempts } from "../modules/rateLimit";
import { verifyLinkExpiry } from "../modules/secondaryEmails";

/** P-S3 — spread into a route's options to refuse API tokens there. See `sessionOnly`. */
const SESSION_ONLY = { config: { sessionOnly: true } } as const;

const { apiTokens, termsAcceptances, userActions, userEmails, users, workspaces } = controlSchema;

/** B33: which terms version the caller is accepting. */
const acceptTermsSchema = z.object({ version: z.string().min(1).max(64) });

const createTokenSchema = z.object({
  name: z.string().min(1).max(100),
  /** M38 scopes: omit workspaceId for all-workspace access. */
  workspaceId: idSchema("workspace").nullable().optional(),
  readOnly: z.boolean().default(false),
});

const prefsSchema = z.object({
  locale: z
    .enum(["en", "fr", "de", "es", "pt", "sco", "gd", "cy", "hu", "sv", "nb", "fi"])
    .optional(),
  emailPrefs: z
    .object({
      notifications: z.boolean().optional(),
      product: z.boolean().optional(),
    })
    .optional(),
  /** Extended profile (legacy `profile.*`). */
  profile: z
    .object({
      phone: z.string().max(64).optional(),
      bio: z.string().max(2000).optional(),
      employer: z.string().max(200).optional(),
      position: z.string().max(200).optional(),
    })
    .optional(),
  /**
   * B35 P2 — how this person reads the app. `zone` is the first key; B34's
   * date format, contrast and text size join it here rather than each
   * inventing a store of its own.
   *
   * `zone: null` means "follow my browser", which is not the same as never
   * having chosen: someone who deliberately returns to their own zone should
   * keep tracking it as they travel, and a stored copy of today's zone would
   * quietly stop doing that.
   */
  displayPrefs: z
    .object({
      zone: z
        .string()
        .max(64)
        .refine((zone) => isValidZone(zone), { error: "not a valid IANA time zone" })
        .nullable()
        .optional(),
      /**
       * B34 — how dates are written. "auto" on either axis means "whatever my
       * locale does", which is the default and what almost everyone keeps.
       */
      dateOrder: z.enum(["auto", "dmy", "mdy", "ymd"]).nullable().optional(),
      dateMonth: z.enum(["auto", "numeric", "written"]).nullable().optional(),
      /**
       * B34 accessibility. Both default to "auto", which follows the device —
       * `prefers-contrast` and the browser's own font size — so someone who has
       * already told their OS what they need is not asked again here.
       */
      contrast: z.enum(["auto", "more"]).nullable().optional(),
      textSize: z.enum(["auto", "large", "larger"]).nullable().optional(),
    })
    .optional(),
  /**
   * M37 phase 0 — this person's answer to "may we learn from the structure of
   * what you build".
   *
   * A *user* preference rather than a workspace setting, because it is asked
   * at signup and a person has no workspace yet. It becomes the default for
   * every workspace they create (`routes/workspaces.ts`); the workspace
   * setting stays the authority, so changing it later on one workspace does
   * not disturb the others, and changing this does not retroactively opt in
   * workspaces that already exist.
   *
   * Absent reads as no, and stays absent unless somebody ticks a box.
   */
  schemaTelemetry: z.boolean().optional(),
});

/**
 * Merge a patch into a JSONB column **in the UPDATE itself**.
 *
 * These three columns are all "merge, don't replace", so that a client sending
 * one key cannot wipe the others — a rule B34 relies on, since its date format,
 * contrast and text size share `display_prefs` with B35's zone.
 *
 * Reading the row, merging in JavaScript and writing it back does that
 * correctly for one request and *loses writes* for two. Two settings changed in
 * quick succession — which is what the Account screen invites, since each
 * control saves on change — both read the old row, and the second write
 * clobbers the first. The symptom is a setting that appears to save and is
 * gone on the next load, and it reproduced about one run in six.
 *
 * Postgres' `||` does the same merge atomically against the row as it is being
 * written, so there is no window to interleave. `jsonb_strip_nulls` then gives
 * `display_prefs` its "an explicit null means go back to auto" rule (the client
 * has to say it out loud precisely *because* this merges) — the other two
 * columns keep plain merge semantics, where a null was never meaningful.
 */
function mergeJsonb(column: AnyPgColumn, patch: unknown, stripNulls = false) {
  const merged = sql`coalesce(${column}, '{}'::jsonb) || ${JSON.stringify(patch)}::jsonb`;
  return stripNulls ? sql`jsonb_strip_nulls(${merged})` : merged;
}

const addEmailSchema = z.object({ email: z.email() });

/** Verification mail for a secondary address (B22). */
async function sendEmailVerification(address: string, token: string): Promise<void> {
  const url = `${env.BETTER_AUTH_URL}/api/me/emails/verify?token=${token}`;
  await sendMail({
    to: address,
    subject: "Verify this email address for your Simitless account",
    text: `This address was added to a Simitless account. Confirm it belongs to you:\n\n${url}\n\nIf you didn't add it, you can ignore this email.`,
    html: `<p>This address was added to a Simitless account. Confirm it belongs to you:</p><p><a href="${url}">Verify this email address</a></p><p>If you didn't add it, you can ignore this email.</p>`,
  });
}

/** Per-user delivery preferences + the public unsubscribe landing. */
export default async function meRoutes(app: FastifyInstance) {
  await app.register(async (scoped) => {
    scoped.addHook("preHandler", requireUser);
    scoped.addHook("preHandler", refuseApiTokenWhereSessionOnly);

    /**
     * B58 — the browsers this account has signed in from.
     *
     * Ordered by last seen, because the question somebody opens this for is
     * "what is currently able to get in", not "what did I once use".
     */
    scoped.get("/me/devices", async (request) => {
      const userId = currentUserId(request);
      const rows = await controlDb
        .select({
          id: controlSchema.knownDevices.id,
          label: controlSchema.knownDevices.label,
          network: controlSchema.knownDevices.network,
          firstSeenAt: controlSchema.knownDevices.firstSeenAt,
          lastSeenAt: controlSchema.knownDevices.lastSeenAt,
        })
        .from(controlSchema.knownDevices)
        .where(eq(controlSchema.knownDevices.userId, userId))
        .orderBy(desc(controlSchema.knownDevices.lastSeenAt));
      return rows;
    });

    /**
     * B58 — forget a device.
     *
     * Not a revocation: sessions are B22's screen, and a device row grants
     * nothing. Forgetting means the next sign-in from that browser is a
     * stranger again and earns an email — which is what somebody wants after
     * lending a laptop, and what "that was not me" amounts to for a browser
     * they cannot reach.
     */
    scoped.delete("/me/devices/:deviceId", SESSION_ONLY, async (request, reply) => {
      const userId = currentUserId(request);
      const { deviceId } = request.params as { deviceId: string };
      const [gone] = await controlDb
        .delete(controlSchema.knownDevices)
        .where(
          and(
            eq(controlSchema.knownDevices.id, deviceId),
            eq(controlSchema.knownDevices.userId, userId),
          ),
        )
        .returning({ id: controlSchema.knownDevices.id });
      if (!gone) return reply.code(404).send({ error: "device not found" });
      logAction({ userId, workspaceId: null, kind: "auth.deviceForgotten", detail: {} });
      return { ok: true };
    });

    /**
     * B57 — whether this session has proved itself recently enough to export    /**
     * B57 — whether this session has proved itself recently enough to export
     * in bulk, and what it could prove with.
     *
     * A GET so the screen can ask before it offers the button, rather than
     * discovering the refusal after a download link has already opened a tab
     * on a JSON error. The server still enforces on the export route itself —
     * this is for the prompt, never for the decision.
     */
    scoped.get("/me/step-up", async (request) => {
      const userId = currentUserId(request);
      const token = request.sessionToken;
      if (!token) {
        // An API token: exempt, and saying so is more useful than pretending
        // a prompt is available to something that cannot answer one.
        return { required: false, fresh: true, methods: [], ttlMinutes: 0 };
      }
      const state = await stepUpStateFor(userId, token);
      return {
        required: state.methods.length > 0 && state.ttlMinutes > 0,
        fresh: state.fresh,
        methods: state.methods,
        ttlMinutes: state.ttlMinutes,
      };
    });

    /**
     * B61 — send the browser to the IdP to re-authenticate.
     *
     * A redirect rather than a JSON payload with a URL, because the browser
     * has to LEAVE for the IdP to be able to show a login page, and `fetch`
     * cannot do that — the same reason B6 P3's SAML button is a link.
     */
    scoped.get("/me/step-up/sso/start", async (request, reply) => {
      const token = request.sessionToken;
      if (!token) return reply.code(400).send({ error: "step-up needs a session" });
      const provider = configuredOidcProvider(env as unknown as Record<string, string | undefined>);
      if (!provider) return reply.code(400).send({ error: "no identity provider is configured" });
      const discovery = await discover(provider.issuer);
      const authorizationEndpoint = discovery?.authorization_endpoint;
      if (typeof authorizationEndpoint !== "string") {
        return reply.code(502).send({ error: "the identity provider could not be reached" });
      }
      const { returnTo } = request.query as { returnTo?: string };
      const nonce = newNonce();
      const state = encodeState({
        sessionToken: token,
        returnTo: safeReturnTo(returnTo),
        nonce,
        issuedAt: Date.now(),
      });
      return reply.redirect(
        authorizeUrl({
          authorizationEndpoint,
          provider,
          redirectUri: `${env.BETTER_AUTH_URL}/api/me/step-up/sso/callback`,
          state,
          nonce,
        }),
      );
    });

    /**
     * B61 — the IdP sent them back. Did it actually re-authenticate them?
     *
     * Four things have to hold, and the third is the one that makes this a
     * step-up rather than a decorative round trip:
     *
     * 1. the state is ours, unexpired, and belongs to THIS session — a state
     *    minted for somebody else's session must not spend into mine;
     * 2. the id_token verifies against the IdP's keys, issuer, audience and
     *    our nonce;
     * 3. its `auth_time` is fresh, which is the IdP stating that the person
     *    authenticated just now rather than reusing a months-old session;
     * 4. the identity is this account's, not merely *an* account at that IdP.
     */
    scoped.get("/me/step-up/sso/callback", async (request, reply) => {
      const userId = currentUserId(request);
      const token = request.sessionToken;
      const { code, state: raw } = request.query as { code?: string; state?: string };
      if (!token || !code || !raw) return reply.code(400).send({ error: "incomplete callback" });

      const state = decodeState(raw);
      if (!state) return reply.code(400).send({ error: "this sign-in request has expired" });
      if (state.sessionToken !== token) {
        return reply.code(403).send({ error: "this verification belongs to another session" });
      }

      const provider = configuredOidcProvider(env as unknown as Record<string, string | undefined>);
      const discovery = provider ? await discover(provider.issuer) : null;
      const tokenEndpoint = discovery?.token_endpoint;
      const jwksUri = discovery?.jwks_uri;
      if (!provider || typeof tokenEndpoint !== "string" || typeof jwksUri !== "string") {
        return reply.code(502).send({ error: "the identity provider could not be reached" });
      }

      const exchanged = await fetch(tokenEndpoint, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code,
          redirect_uri: `${env.BETTER_AUTH_URL}/api/me/step-up/sso/callback`,
          client_id: provider.clientId,
          client_secret: provider.clientSecret,
        }),
        signal: AbortSignal.timeout(10_000),
      }).catch(() => null);
      const tokens = exchanged?.ok ? ((await exchanged.json()) as { id_token?: string }) : null;
      if (!tokens?.id_token) {
        return reply.code(502).send({ error: "the identity provider refused the exchange" });
      }

      const claims = await verifyReauth({
        idToken: tokens.id_token,
        issuer: provider.issuer,
        jwksUri,
        clientId: provider.clientId,
        nonce: state.nonce,
      });
      if (!claims) {
        return reply
          .code(403)
          .send({ error: "the identity provider did not confirm a fresh sign-in" });
      }

      // The identity has to be THIS account's. Without this, anybody with any
      // account at the same IdP could step up as anybody else.
      const [linked] = await controlDb
        .select({ id: controlSchema.accounts.id })
        .from(controlSchema.accounts)
        .where(
          and(
            eq(controlSchema.accounts.userId, userId),
            eq(controlSchema.accounts.providerId, OIDC_PROVIDER_ID),
            eq(controlSchema.accounts.accountId, claims.subject),
          ),
        )
        .limit(1);
      if (!linked) {
        return reply.code(403).send({ error: "that identity belongs to a different account" });
      }

      // B149 — the session can have ended while the person was at their
      // identity provider. There is then nothing to mark as proved, and
      // where they land will ask them to sign in.
      if (await recordStepUp(userId, token)) {
        logAction({
          userId,
          workspaceId: null,
          kind: "auth.stepUp",
          detail: { method: "sso" },
        });
      }
      return reply.redirect(`${env.WEB_URL}${state.returnTo}`);
    });

    /**
     * B57 — offer the proof. A TOTP code where the account has one, the
     * password otherwise; a recovery code is refused on purpose (see
     * `verifyStepUp`).
     */
    scoped.post("/me/step-up", async (request, reply) => {
      const userId = currentUserId(request);
      const token = request.sessionToken;
      if (!token) return reply.code(400).send({ error: "step-up needs a session" });
      // L1 — this answers "is that the password?" to anybody holding the
      // session cookie, which makes it a password oracle for a stolen one.
      const buckets = stepUpAttemptBuckets(
        { ip: request.ip, userId },
        { perIp: env.RATE_LIMIT_SIGNIN_PER_IP, perAccount: env.RATE_LIMIT_SIGNIN_PER_ACCOUNT },
      );
      if (await tooManyAttempts(reply, buckets, ATTEMPT_WINDOW_MS)) return reply;
      const { password, code } = (request.body ?? {}) as { password?: string; code?: string };
      const result = await verifyStepUp(request, userId, { password, code });
      if (!result.ok) return reply.code(400).send({ error: result.reason });
      // B149 — checking a password takes long enough for the same person to
      // sign out in another tab. The proof was good and there is no session
      // left for it to be about: the answer any request without one gets.
      if (!(await recordStepUp(userId, token))) {
        return reply.code(401).send({ error: "authentication required" });
      }
      // Audited: a step-up is somebody asserting it is still them in front of
      // an action that hands over data, so it belongs in the account activity
      // log whether or not the export that follows ever happens. `method`,
      // never the proof itself.
      logAction({
        userId,
        workspaceId: null,
        kind: "auth.stepUp",
        detail: { method: code ? "totp" : "password" },
      });
      return { ok: true };
    });

    /**
     * B33 — where this user stands against the current platform terms.
     * `required` is false for anonymous guest accounts: they never chose to
     * sign up, so the prompt waits for the claim (which goes through the
     * signup form and its checkbox).
     */
    scoped.get("/me/terms", async (request) => {
      const userId = currentUserId(request);
      const [user] = await controlDb
        .select({ isAnonymous: users.isAnonymous })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);
      const [acceptance] = await controlDb
        .select({ acceptedAt: termsAcceptances.acceptedAt })
        .from(termsAcceptances)
        .where(
          and(eq(termsAcceptances.userId, userId), eq(termsAcceptances.version, env.TERMS_VERSION)),
        )
        .limit(1);
      return {
        currentVersion: env.TERMS_VERSION,
        accepted: Boolean(acceptance),
        required: user?.isAnonymous !== true,
        termsUrl: env.PLATFORM_TERMS_URL || null,
        privacyUrl: env.PLATFORM_PRIVACY_URL || null,
      };
    });

    /** B33 — record an acceptance. Idempotent per (user, version). */
    scoped.post(
      "/me/terms/accept",
      { schema: { zodBody: acceptTermsSchema } },
      async (request, reply) => {
        const { version } = acceptTermsSchema.parse(request.body);
        await controlDb
          .insert(termsAcceptances)
          .values({ userId: currentUserId(request), version })
          .onConflictDoNothing();
        return reply.code(201).send({ accepted: version === env.TERMS_VERSION });
      },
    );

    /**
     * B32 — what this account has been doing, shown to the account itself.
     *
     * The activity log already existed; only platform admins could read it.
     * That is backwards for the person it is about: "was that me?" is a
     * question you ask about your own account, usually right after something
     * looks wrong, and it pairs with the session list B22 already offers.
     *
     * Strictly own rows. `detail` is returned because the reader was the actor
     * — it describes what they themselves did, and they saw the data at the
     * time — but it is never widened to anybody else's actions.
     */
    scoped.get("/me/activity", async (request) => {
      const query = request.query as { limit?: string };
      const limit = Math.min(Math.max(Number(query.limit) || 50, 1), 200);
      return controlDb
        .select({
          id: userActions.id,
          kind: userActions.kind,
          detail: userActions.detail,
          at: userActions.at,
          // B142: the custom domain it was done through, if any.
          viaDomain: userActions.viaDomain,
          workspaceId: userActions.workspaceId,
          // Left join: an action outlives the workspace it happened in, and
          // dropping those rows would quietly rewrite the history.
          workspaceName: workspaces.name,
        })
        .from(userActions)
        .leftJoin(workspaces, eq(workspaces.id, userActions.workspaceId))
        .where(eq(userActions.userId, currentUserId(request)))
        .orderBy(desc(userActions.at))
        .limit(limit);
    });

    scoped.get("/me/prefs", async (request) => {
      const [user] = await controlDb
        .select({
          locale: users.locale,
          emailPrefs: users.emailPrefs,
          profile: users.profile,
          displayPrefs: users.displayPrefs,
          schemaTelemetry: users.schemaTelemetry,
        })
        .from(users)
        .where(eq(users.id, currentUserId(request)))
        .limit(1);
      return {
        // null (not "en") when the user never chose: the client must be able
        // to tell "no preference" from "prefers English", or account sync
        // would override correct browser detection with English.
        locale: user?.locale ?? null,
        emailPrefs: user?.emailPrefs ?? {},
        profile: user?.profile ?? {},
        displayPrefs: user?.displayPrefs ?? {},
        // null rather than false when never answered: "declined" and "never
        // got the question" are different facts, and the account screen shows
        // a different thing for each.
        schemaTelemetry: user?.schemaTelemetry ?? null,
      };
    });

    scoped.post(
      "/me/prefs",
      { schema: { summary: "Update your preferences", zodBody: prefsSchema } },
      async (request) => {
        const body = prefsSchema.parse(request.body);
        const userId = currentUserId(request);
        await controlDb
          .update(users)
          .set({
            ...(body.locale ? { locale: body.locale } : {}),
            ...(body.emailPrefs
              ? { emailPrefs: mergeJsonb(users.emailPrefs, body.emailPrefs) }
              : {}),
            ...(body.profile ? { profile: mergeJsonb(users.profile, body.profile) } : {}),
            ...(body.displayPrefs
              ? { displayPrefs: mergeJsonb(users.displayPrefs, body.displayPrefs, true) }
              : {}),
            // Stamped whenever it is *answered*, including a withdrawal —
            // "when did they say no" is as much a consent record as "when did
            // they say yes", and it is the question asked if a corpus row
            // turns out to postdate an opt-out.
            ...(body.schemaTelemetry === undefined
              ? {}
              : { schemaTelemetry: body.schemaTelemetry, schemaTelemetryAt: new Date() }),
            updatedAt: new Date(),
          })
          .where(eq(users.id, userId));
        return { ok: true };
      },
    );

    // ---- personal API tokens (M33) ----------------------------------------
    // All of them session-only: a token listing, minting or revoking tokens
    // is a credential managing credentials, and a leaked one should not be
    // able to mint itself a sturdier successor or revoke the owner's others.
    scoped.get("/me/tokens", SESSION_ONLY, async (request) => {
      return controlDb
        .select({
          id: apiTokens.id,
          name: apiTokens.name,
          workspaceId: apiTokens.workspaceId,
          readOnly: apiTokens.readOnly,
          createdAt: apiTokens.createdAt,
          lastUsedAt: apiTokens.lastUsedAt,
        })
        .from(apiTokens)
        .where(eq(apiTokens.userId, currentUserId(request)))
        .orderBy(desc(apiTokens.createdAt));
    });

    /** The clear-text token appears exactly once, in this response. */
    scoped.post(
      "/me/tokens",
      {
        ...SESSION_ONLY,
        schema: {
          summary: "Create an API token",
          description:
            "The token value is returned once, in this response. Sessions only — a token " +
            "cannot mint further tokens.",
          zodBody: createTokenSchema,
        },
      },
      async (request, reply) => {
        const { name, workspaceId, readOnly } = createTokenSchema.parse(request.body);
        if (workspaceId) {
          const member = await controlDb
            .select({ userId: controlSchema.workspaceMembers.userId })
            .from(controlSchema.workspaceMembers)
            .where(
              and(
                eq(controlSchema.workspaceMembers.workspaceId, workspaceId),
                eq(controlSchema.workspaceMembers.userId, currentUserId(request)),
              ),
            )
            .limit(1);
          if (member.length === 0)
            return reply.code(403).send({ error: "not a member of that workspace" });
        }
        const token = `sim_${randomBytes(24).toString("hex")}`;
        const [created] = await controlDb
          .insert(apiTokens)
          .values({
            userId: currentUserId(request),
            name,
            tokenHash: hashApiToken(token),
            workspaceId: workspaceId ?? null,
            readOnly,
          })
          .returning({
            id: apiTokens.id,
            name: apiTokens.name,
            workspaceId: apiTokens.workspaceId,
            readOnly: apiTokens.readOnly,
            createdAt: apiTokens.createdAt,
          });
        return reply.code(201).send({ ...created, token });
      },
    );

    scoped.delete("/me/tokens/:tokenId", SESSION_ONLY, async (request, reply) => {
      const { tokenId } = request.params as { tokenId: string };
      const deleted = await controlDb
        .delete(apiTokens)
        .where(and(eq(apiTokens.id, tokenId), eq(apiTokens.userId, currentUserId(request))))
        .returning({ id: apiTokens.id });
      if (deleted.length === 0) return reply.code(404).send({ error: "token not found" });
      return reply.code(204).send();
    });

    // ---- secondary emails (B22, legacy multi-email) ------------------------
    // Session-only throughout (P-S3), and the two writes that decide where a
    // password reset goes — adding an address and promoting one — want a
    // fresh step-up too: a session cookie lifted from an unlocked laptop is
    // otherwise enough to redirect the account's recovery to somebody else.
    scoped.get("/me/emails", SESSION_ONLY, async (request) => {
      return controlDb
        .select({
          id: userEmails.id,
          email: userEmails.email,
          verifiedAt: userEmails.verifiedAt,
          createdAt: userEmails.createdAt,
        })
        .from(userEmails)
        .where(eq(userEmails.userId, currentUserId(request)))
        .orderBy(desc(userEmails.createdAt));
    });

    scoped.post(
      "/me/emails",
      {
        ...SESSION_ONLY,
        preHandler: requireStepUp,
        schema: {
          summary: "Add a secondary email address",
          zodBody: addEmailSchema,
        },
      },
      async (request, reply) => {
        const { email } = addEmailSchema.parse(request.body);
        const address = email.trim().toLowerCase();
        const userId = currentUserId(request);
        const [primary] = await controlDb
          .select({ email: users.email })
          .from(users)
          .where(eq(users.id, userId))
          .limit(1);
        if (primary?.email.toLowerCase() === address)
          return reply.code(400).send({ error: "that is already your primary address" });
        const inUse = await Promise.all([
          controlDb.select({ id: users.id }).from(users).where(eq(users.email, address)).limit(1),
          controlDb
            .select({ id: userEmails.id })
            .from(userEmails)
            .where(eq(userEmails.email, address))
            .limit(1),
        ]);
        if (inUse.some((rows) => rows.length > 0))
          return reply.code(409).send({ error: "that address is already in use" });
        const token = randomBytes(24).toString("hex");
        const [created] = await controlDb
          .insert(userEmails)
          .values({
            userId,
            email: address,
            verifyToken: token,
            verifyExpiresAt: verifyLinkExpiry(),
          })
          .returning({
            id: userEmails.id,
            email: userEmails.email,
            verifiedAt: userEmails.verifiedAt,
            createdAt: userEmails.createdAt,
          });
        await sendEmailVerification(address, token);
        return reply.code(201).send(created);
      },
    );

    // A fresh link rather than the old one again: the old one may be the very
    // thing that went astray, and it would carry its old expiry anyway.
    scoped.post("/me/emails/:emailId/resend", SESSION_ONLY, async (request, reply) => {
      const { emailId } = request.params as { emailId: string };
      const [row] = await controlDb
        .select({
          email: userEmails.email,
          verifiedAt: userEmails.verifiedAt,
        })
        .from(userEmails)
        .where(and(eq(userEmails.id, emailId), eq(userEmails.userId, currentUserId(request))))
        .limit(1);
      if (!row) return reply.code(404).send({ error: "email not found" });
      if (row.verifiedAt) return reply.code(400).send({ error: "already verified" });
      const token = randomBytes(24).toString("hex");
      await controlDb
        .update(userEmails)
        .set({ verifyToken: token, verifyExpiresAt: verifyLinkExpiry() })
        .where(eq(userEmails.id, emailId));
      await sendEmailVerification(row.email, token);
      return { ok: true };
    });

    scoped.delete("/me/emails/:emailId", SESSION_ONLY, async (request, reply) => {
      const { emailId } = request.params as { emailId: string };
      const deleted = await controlDb
        .delete(userEmails)
        .where(and(eq(userEmails.id, emailId), eq(userEmails.userId, currentUserId(request))))
        .returning({ id: userEmails.id });
      if (deleted.length === 0) return reply.code(404).send({ error: "email not found" });
      return reply.code(204).send();
    });

    /**
     * Promote a verified secondary to primary: the two addresses swap, so
     * the old primary stays reachable (and removable) as a secondary.
     * Password login follows `users.email`, so it moves with the promotion.
     *
     * The address being replaced is told (P-S3). It is the one place the real
     * owner is still certain to be reading, and after this the password-reset
     * mail goes elsewhere — if the change was not theirs, this message is the
     * only chance they get to notice before recovery stops reaching them.
     */
    scoped.post(
      "/me/emails/:emailId/primary",
      { ...SESSION_ONLY, preHandler: requireStepUp },
      async (request, reply) => {
        const { emailId } = request.params as { emailId: string };
        const userId = currentUserId(request);
        const [row] = await controlDb
          .select({ email: userEmails.email, verifiedAt: userEmails.verifiedAt })
          .from(userEmails)
          .where(and(eq(userEmails.id, emailId), eq(userEmails.userId, userId)))
          .limit(1);
        if (!row) return reply.code(404).send({ error: "email not found" });
        if (!row.verifiedAt)
          return reply.code(400).send({ error: "verify this address before making it primary" });
        const [previous] = await controlDb
          .select({
            email: users.email,
            emailVerified: users.emailVerified,
            name: users.name,
            locale: users.locale,
          })
          .from(users)
          .where(eq(users.id, userId))
          .limit(1);
        if (!previous) return reply.code(404).send({ error: "user not found" });
        await controlDb.transaction(async (tx) => {
          await tx
            .update(users)
            .set({ email: row.email, emailVerified: true, updatedAt: new Date() })
            .where(eq(users.id, userId));
          await tx
            .update(userEmails)
            .set({
              email: previous.email,
              verifiedAt: previous.emailVerified ? new Date() : null,
              verifyToken: previous.emailVerified ? null : randomBytes(24).toString("hex"),
              verifyExpiresAt: previous.emailVerified ? null : verifyLinkExpiry(),
            })
            .where(eq(userEmails.id, emailId));
        });
        logAction({
          userId,
          workspaceId: null,
          kind: "auth.primaryEmailChanged",
          detail: { from: previous.email, to: row.email },
        });
        // After the commit, and never failing the request: the change has
        // happened, and a mail server hiccup must not report it as undone.
        await sendTemplated(
          "primaryEmailChanged",
          {
            id: userId,
            email: previous.email,
            name: previous.name,
            locale: previous.locale ?? "en",
          },
          {
            name: previous.name || previous.email,
            newEmail: row.email,
            url: `${env.WEB_URL}/account`,
          },
        ).catch((error) => request.log.error({ err: error }, "primary-change notice failed"));
        return { ok: true, primary: row.email };
      },
    );

    /**
     * Address → coordinates (legacy tools/maps geocoder), through whichever
     * geocoder `GEOCODER_URL` names — OSM's public Nominatim unless an
     * operator said otherwise, and nothing at all if they emptied it.
     */
    scoped.get("/geocode", async (request, reply) => {
      const { q } = request.query as { q?: string };
      if (!q || q.trim().length < 3)
        return reply.code(400).send({ error: "q must be at least 3 characters" });
      const url = geocodeUrl(env.GEOCODER_URL, q);
      // 501 rather than 502: nothing failed. This deployment has chosen not to
      // send the addresses its members type to anybody, and a client that told
      // a person "the geocoder is down" would be misreporting a decision as a
      // fault.
      if (!url)
        return reply
          .code(501)
          .send({ error: "this deployment has no geocoder configured (GEOCODER_URL)" });
      try {
        const response = await fetch(url, {
          headers: { "User-Agent": "Simitless-Platform/1.0 (self-hosted)" },
          signal: AbortSignal.timeout(8000),
        });
        if (!response.ok)
          return reply.code(502).send({ error: `geocoder returned ${response.status}` });
        return geocodeHits(await response.json());
      } catch (error) {
        return reply
          .code(502)
          .send({ error: error instanceof Error ? error.message : String(error) });
      }
    });
  });

  /** Verification landing for secondary emails (token link, no session). */
  app.get("/me/emails/verify", async (request, reply) => {
    const { token } = request.query as { token?: string };
    htmlPage(reply, PLATFORM_PAGE_CSP);
    const page = (title: string, body: string) =>
      `<!doctype html><html><body style="font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;text-align:center"><h2>${title}</h2><p>${body}</p></body></html>`;
    if (!token || !/^[a-f0-9]{48}$/.test(token))
      return reply.code(400).send(page("Invalid link", "This verification link is not valid."));
    // Expiry in the WHERE rather than read-then-check, so a link cannot be
    // spent in the gap between the two; `verifyLinkUsable` states the same
    // rule for the unit test.
    const updated = await controlDb
      .update(userEmails)
      .set({ verifiedAt: new Date(), verifyToken: null, verifyExpiresAt: null })
      .where(and(eq(userEmails.verifyToken, token), gt(userEmails.verifyExpiresAt, new Date())))
      .returning({ email: userEmails.email });
    if (updated.length === 0)
      return reply
        .code(400)
        .send(page("Link expired", "This link was already used or is no longer valid."));
    return reply.send(
      page(
        "Email verified",
        `${escapeHtml(updated[0]!.email)} is now a verified address on your account. You can close this page.`,
      ),
    );
  });

  /** One-click unsubscribe from email footers (signed link, no session). */
  app.get("/unsubscribe", async (request, reply) => {
    const { u, c, sig } = request.query as { u?: string; c?: string; sig?: string };
    const valid =
      typeof u === "string" &&
      (c === "notifications" || c === "product") &&
      typeof sig === "string" &&
      unsubscribeSignatureMatches(u, c, sig);
    if (!valid) return reply.code(400).send({ error: "invalid unsubscribe link" });
    const [user] = await controlDb
      .select({ emailPrefs: users.emailPrefs })
      .from(users)
      .where(eq(users.id, u))
      .limit(1);
    if (user) {
      await controlDb
        .update(users)
        .set({
          emailPrefs: { ...((user.emailPrefs ?? {}) as Record<string, unknown>), [c]: false },
        })
        .where(eq(users.id, u));
    }
    htmlPage(reply, PLATFORM_PAGE_CSP);
    return reply.send(
      `<!doctype html><html><body style="font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;text-align:center"><h2>Unsubscribed</h2><p>You will no longer receive ${c} emails. You can re-enable them any time from your account settings.</p></body></html>`,
    );
  });
}
