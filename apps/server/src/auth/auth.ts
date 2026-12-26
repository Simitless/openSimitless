import { passkey } from "@better-auth/passkey";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { generateRandomString } from "better-auth/crypto";
import { anonymous, genericOAuth, magicLink, twoFactor } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import { controlSchema, newId } from "@simitless/core";
import { env } from "../config";
import { controlDb } from "../db/control";
import { decodeScope, SCOPE_HEADER } from "./confinement";
import { isSignIn } from "./domainHandover";
import { bindToken, domainLinkMail, domainLinkRequest, domainLinkUrl } from "./domainLink";
import { domainHandoverPlugin } from "./domainHandoverPlugin";
import { configuredOidcProvider } from "./oidcProvider";
import { samlPlugin } from "./samlPlugin";
import { configuredSamlProvider } from "./samlProvider";
import { relyingPartyOf } from "./passkeyRelyingParty";
import { recordSignIn } from "./recordSignIn";
import { configuredSocialProviders, type OAuthCredentials } from "./socialProviders";

/**
 * The providers to hand Better Auth, and the list the portal draws buttons
 * from. Both come from one place — see `socialProviders.ts` for what "offered"
 * means and why the credentials are deployment-wide.
 */
function socialProviders(): Record<string, OAuthCredentials> {
  return configuredSocialProviders(env as unknown as Record<string, string | undefined>);
}

/** Which providers are on offer — read by the portal to draw its buttons. */
export function portalSocialProviders(): string[] {
  return Object.keys(socialProviders());
}

/**
 * B6 — the deployment's own IdP for MAKER sign-in, or null. The provider id
 * is what the client passes to `signIn.social`; the name is what the button
 * says. Resolved once at boot, like the social providers: an auth config is
 * not a thing to rebuild per request.
 */
export const OIDC_PROVIDER_ID = "oidc";
const oidcProvider = configuredOidcProvider(env as unknown as Record<string, string | undefined>);

/**
 * B6 P3 — the deployment's SAML IdP for maker sign-in, or null.
 *
 * Independent of the OIDC provider above rather than exclusive with it: they
 * are configured from different variables, and a deployment migrating from one
 * federation to the other wants both live for the length of the migration.
 */
const samlProvider = configuredSamlProvider(env as unknown as Record<string, string | undefined>);

/**
 * What the sign-in form should advertise — read by `/api/meta/auth`.
 *
 * Two shapes rather than one, because the button they draw differs: OIDC's
 * goes through the client's `signIn.social`, while SAML's is a plain link to
 * a redirect endpoint (the browser must leave with a GET, and there is no
 * client method for that).
 */
export function configuredSso(): { name: string } | null {
  return oidcProvider ? { name: oidcProvider.name } : null;
}

export function configuredSamlSso(): { name: string } | null {
  return samlProvider ? { name: samlProvider.name } : null;
}

/**
 * B56 — the domain passkeys are bound to, or null where WebAuthn cannot work.
 * Resolved once at boot, like the federation providers above, so a deployment
 * that cannot host passkeys simply does not mount their routes.
 */
const passkeyRelyingParty = relyingPartyOf(env.WEB_URL);

/** Whether this deployment can offer passkeys — read by `/api/meta/auth`. */
export function passkeysAvailable(): boolean {
  return passkeyRelyingParty !== null;
}

/**
 * The header the `/api/auth/*` route writes the resolved client address into
 * (`app.ts`). Overwritten on every request, so whatever a caller sent under
 * this name never reaches Better Auth.
 */
export const CLIENT_IP_HEADER = "x-simitless-client-ip";

/**
 * B158 — the host a request to `/api/auth/*` arrived on. The bridge in
 * `app.ts` hands Better Auth a request on the platform's own URL, so the
 * host it came to is carried here, set by the bridge and never forwarded,
 * for `trustedOrigins` to trust a tenant's origin on its own host only.
 */
export const REQUEST_HOST_HEADER = "x-simitless-request-host";

/** Every field Better Auth reads a post-auth destination from. */
const REDIRECT_FIELDS = ["callbackURL", "redirectTo", "errorCallbackURL", "newUserCallbackURL"];

export const auth = betterAuth({
  plugins: [
    // Legacy auto-created guest accounts: visitors can start working
    // immediately and claim the account later by signing up — their
    // workspaces move with them.
    anonymous({
      onLinkAccount: async ({ anonymousUser, newUser }) => {
        const { workspaceMembers, workspaces } = controlSchema;
        const memberships = await controlDb
          .select()
          .from(workspaceMembers)
          .where(eq(workspaceMembers.userId, anonymousUser.user.id));
        for (const membership of memberships) {
          await controlDb
            .insert(workspaceMembers)
            .values({ ...membership, userId: newUser.user.id })
            .onConflictDoNothing();
        }
        await controlDb
          .update(workspaces)
          .set({ createdBy: newUser.user.id })
          .where(eq(workspaces.createdBy, anonymousUser.user.id));
      },
    }),
    // M48 P2 passwordless sign-in: requested via the portal routes (which add
    // their own rate limit and a neutral response); verifying a link marks the
    // email verified, which is exactly the portal's data-access gate.
    magicLink({
      /**
       * B133 — a link asked for on a customer's own domain gets a token that
       * says, in its own text, which workspace and domain it is for
       * (`auth/domainLink.ts`). Every other link gets exactly the token this
       * plugin would have made by itself.
       */
      generateToken: () => {
        const secret = generateRandomString(32, "a-z", "A-Z");
        const forDomain = domainLinkRequest.getStore();
        return forDomain ? bindToken(forDomain.scope, secret) : secret;
      },
      sendMagicLink: async ({ email, url, token }) => {
        const { sendMail, sendInBackground } = await import("../modules/email");
        // B133 — and the link in the email is on that domain, landing on the
        // portal's address there. `url` is the platform's, which is right
        // for every other link. Read here, in the request, before the send
        // leaves it (B159).
        const forDomain = domainLinkRequest.getStore();
        const mail = forDomain
          ? { to: email, ...domainLinkMail(forDomain, domainLinkUrl(forDomain, token)) }
          : {
              to: email,
              subject: "Your sign-in link",
              text:
                `Follow this link to sign in:\n\n${url}\n\n` +
                "The link expires in a few minutes and can be used once. " +
                `If you didn't request it, you can ignore this email.`,
            };
        sendInBackground("sign-in link", () => sendMail(mail));
      },
    }),
    // B6 — maker sign-in through the deployment's own IdP. Mounted only when
    // configured, so an instance without SSO carries no route that could only
    // fail. Discovery does the endpoint work: the four variables are all a
    // Keycloak/Entra/Okta admin has to hand over.
    ...(oidcProvider
      ? [
          genericOAuth({
            config: [
              {
                providerId: OIDC_PROVIDER_ID,
                discoveryUrl: `${oidcProvider.issuer}/.well-known/openid-configuration`,
                clientId: oidcProvider.clientId,
                clientSecret: oidcProvider.clientSecret,
                scopes: oidcProvider.scopes,
              },
            ],
          }),
        ]
      : []),
    // B6 P3 — SAML 2.0, for the ADFS/Shibboleth-era directories OIDC does not
    // reach. Mounted only when configured, so an instance without it carries
    // no endpoint that could only fail — and, more to the point, no ACS
    // accepting posts it has no certificate to check them against.
    ...(samlProvider ? [samlPlugin(samlProvider, env.BETTER_AUTH_URL)] : []),
    // B134 — being signed in to on a custom domain through the platform:
    // the two routes the domain serves (`domainHandoverPlugin.ts`). Always
    // mounted; on a deployment with no custom domains nothing leads to them.
    domainHandoverPlugin(env.WEB_URL),
    /**
     * B55 — a second factor for maker accounts: TOTP, plus recovery codes.
     *
     * Always mounted, unlike the SSO plugins above, because this is not a
     * deployment's choice to offer — it is an account holder's choice to
     * make, and an instance where nobody *can* turn it on is an instance
     * where nobody can protect themselves.
     *
     * `issuer` is what an authenticator app shows beside the code, and it is
     * the product name for the same reason the email subjects are: this repo
     * has no deployment-name setting, and inventing one for a single label
     * would be half a feature. A self-hoster wanting their own name on the
     * phone needs it on the emails too — one key, one PR, when somebody asks.
     */
    twoFactor({
      issuer: "Simitless",
      // The window either side of the current 30-second step that still
      // verifies. One step covers the ordinary case — a code typed as it
      // rolls over, or a phone clock a little out — without materially
      // widening the guess space.
      totpOptions: { period: 30, digits: 6 },
      // Ten codes, each usable once. Enough to survive a lost phone and a
      // few panicked attempts; few enough that they stay a last resort
      // rather than a second password people keep in a note.
      backupCodeOptions: { amount: 10, length: 10 },
    }),
    /**
     * B56 — passkeys, and the only credential here that cannot be phished.
     *
     * A TOTP can be read aloud to somebody on the phone claiming to be
     * support; a passkey cannot, because the browser checks the domain before
     * it will use the key at all. That check is `rpID`, which is why it is
     * derived from where the web app actually lives rather than from the API's
     * own origin — in development those are different ports, and in a split
     * deployment different hosts.
     *
     * Absent rather than misconfigured when `WEB_URL` is not an https origin
     * (or localhost): WebAuthn is a secure-context API, so enrolling there
     * would mint credentials the browser later refuses to use — a failure that
     * surfaces at sign-in, long after somebody believed they were protected.
     */
    ...(passkeyRelyingParty
      ? [
          passkey({
            ...passkeyRelyingParty,
            rpName: "Simitless",
            // No `authenticatorSelection`: demanding a platform authenticator
            // would refuse hardware keys, and demanding user verification
            // would refuse the older ones. The point is to accept whatever
            // the person already carries.
          }),
        ]
      : []),
  ],
  /**
   * B28 (M48 P3) — OAuth sign-in, offered to **portal end-users**.
   *
   * Built from whichever providers the deployment configured; an unconfigured
   * one is not listed, so Better Auth never mounts a route that could only
   * fail. See `config.ts` for why the credentials are deployment-wide rather
   * than per app, and `portalSocialProviders()` for what the portal shows.
   *
   * A social sign-in produces a session and nothing else — no workspace
   * membership, and no portal grant. The grant is claimed afterwards by the
   * portal page through the `/claim` route the magic link already uses, which
   * is what keeps "who is this person" and "what may they reach" separate.
   */
  socialProviders: socialProviders(),
  /**
   * An OAuth provider has already proved the address it hands over, and
   * Better Auth records that on the account. Trusting it is what makes social
   * sign-in useful for a portal at all: the portal's data routes gate on a
   * verified email, and a user who has just proved their identity to Google
   * should not then be asked to find a confirmation mail.
   */
  account: {
    accountLinking: {
      enabled: true,
      // The deployment's own IdP is trusted for the same reason the social
      // providers are — it has proved the email it hands over — and with a
      // stronger claim: for enterprise SSO, the directory being the authority
      // on who someone is IS the feature being bought.
      //
      // Identity providers only. `"email-password"` used to sit here too; no
      // provider has that id (the password one is `credential`), so it
      // matched nothing — but a list that reads as "a typed-in, never-proved
      // address is as good as Google's word" is one refactor from meaning it.
      trustedProviders: [...portalSocialProviders(), ...(oidcProvider ? [OIDC_PROVIDER_ID] : [])],
      // Pinned rather than inherited, because it is the half of the
      // pre-account hijack Better Auth closes for us: an OAuth sign-in never
      // attaches itself to a local account whose address nobody has proved.
      // Otherwise somebody registers `victim@x` with a password, the victim
      // later "Signs in with Google", the two are linked — and the squatter's
      // password still opens the victim's account. The victim is refused
      // instead and recovers through a password reset, which proves the
      // address and discards what the squatter enrolled (`onPasswordReset`).
      requireLocalEmailVerified: true,
    },
  },
  baseURL: env.BETTER_AUTH_URL,
  basePath: "/api/auth",
  secret: env.BETTER_AUTH_SECRET,
  // Resolved per request rather than fixed at boot: a portal on a customer's
  // own hostname (M49) is an origin nobody could have listed in the
  // environment, and an expired or deleted domain has to lose that trust
  // without a restart. Cookies stay host-only regardless — see
  // modules/domainOrigins.ts for why that matters.
  //
  // That trust is for *requests* — which pages may carry a session. Where an
  // emailed link may send its token is a narrower list, enforced in
  // `hooks.before` below (P-S9).
  trustedOrigins: async (request) => {
    const { trustedOriginsFor } = await import("../modules/domainOrigins");
    // B158 — the platform's origins, and the tenant origins of the host this
    // request arrived on, which is the only host a tenant's page talks to.
    return trustedOriginsFor(request?.headers.get(REQUEST_HOST_HEADER) ?? undefined);
  },
  /**
   * P-S9 — auth redirects land on the platform, never on a tenant's domain.
   *
   * Better Auth checks `callbackURL` / `redirectTo` against `trustedOrigins`,
   * which includes every tenant-verified custom domain; a tenant could then
   * ask for a stranger's password reset with `redirectTo` on their own domain
   * and receive the token when the stranger clicked. Rewriting here, before
   * Better Auth's own check runs, keeps its validation as the second line.
   */
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      const { platformOrigins, platformRedirectTarget } = await import("../modules/domainOrigins");
      const own = platformOrigins();
      const rewrite = (source: Record<string, unknown> | undefined) => {
        if (!source || typeof source !== "object") return undefined;
        let changed: Record<string, unknown> | undefined;
        for (const field of REDIRECT_FIELDS) {
          const moved = platformRedirectTarget(source[field], own, env.WEB_URL);
          if (moved !== undefined) changed = { ...(changed ?? source), [field]: moved };
        }
        return changed;
      };
      const body = rewrite(ctx.body as Record<string, unknown> | undefined);
      const query = rewrite(ctx.query as Record<string, unknown> | undefined);
      if (!body && !query) return;
      return { context: { ...(body ? { body } : {}), ...(query ? { query } : {}) } };
    }),
  },
  emailAndPassword: {
    enabled: true,
    // B159 — in the background, like every mail sent from a sign-in path:
    // the answer to "send me a link" must not wait on the mail server, and
    // its timing must not say whether the address has an account either.
    sendResetPassword: async ({ user, url }) => {
      const { sendInBackground } = await import("../modules/email");
      sendInBackground("password reset", async () => {
        const { emailProfileOf, sendTemplated } = await import("../modules/emailTemplates");
        const profile = (await emailProfileOf(user.id)) ?? { email: user.email, name: user.name };
        await sendTemplated("passwordReset", profile, { name: user.name || "", url });
      });
    },
    // A reset is somebody proving they read this address's mail, so whoever
    // was signed in before it — possibly the person who guessed or squatted
    // the old password — is signed out.
    revokeSessionsOnPasswordReset: true,
    /**
     * A reset on an account whose address was never proved is the owner
     * arriving for the first time — the recovery path `requireLocalEmailVerified`
     * sends a refused Google sign-in down. Whoever registered the account
     * before them may have linked their own provider or enrolled a token, a
     * passkey or a TOTP; all of it goes, and the address is marked proved,
     * which is what the reset link just demonstrated.
     */
    onPasswordReset: async ({ user }) => {
      if (user.emailVerified) return;
      const { claimUnprovenAccount } = await import("./unprovenAccess");
      await claimUnprovenAccount(user.id, { keepPassword: true });
    },
  },
  user: {
    deleteUser: {
      enabled: true,
      // Ownership rules (legacy deleteUser): a sole member's workspaces are
      // purged with the account; being the last owner of a shared workspace
      // blocks deletion until ownership is transferred.
      beforeDelete: async (user) => {
        const { APIError } = await import("better-auth");
        const { releaseUserOwnerships } = await import("../modules/accounts");
        try {
          await releaseUserOwnerships(user.id);
        } catch (error) {
          throw new APIError("BAD_REQUEST", {
            message: error instanceof Error ? error.message : String(error),
          });
        }
      },
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    // B159 — the sign-up is answered without waiting for this mail.
    sendVerificationEmail: async ({ user, url }) => {
      const { sendInBackground } = await import("../modules/email");
      sendInBackground("email verification", async () => {
        const { emailProfileOf, sendTemplated } = await import("../modules/emailTemplates");
        const profile = (await emailProfileOf(user.id)) ?? { email: user.email, name: user.name };
        await sendTemplated("emailVerification", profile, { name: user.name || "", url });
      });
    },
  },
  database: drizzleAdapter(controlDb, {
    provider: "pg",
    usePlural: true,
    schema: {
      users: controlSchema.users,
      sessions: controlSchema.sessions,
      accounts: controlSchema.accounts,
      verifications: controlSchema.verifications,
      twoFactors: controlSchema.twoFactors,
      passkeys: controlSchema.passkeys,
    },
  }),
  /**
   * B58 — every way into an account converges here: password, magic link,
   * SSO, a passkey, the second factor's final step. Hooking each sign-in
   * route instead would mean finding them all again every time one is added.
   *
   * Deliberately not awaited into the sign-in's own success: `recordSignIn`
   * swallows its own failures, because a person who has just authenticated
   * must not be refused because an email bounced.
   */
  databaseHooks: {
    /**
     * The magic-link half of the pre-account hijack. Better Auth's verify
     * has already stripped the unproven account's credentials and sessions
     * by the time it flips the verified flag; what it cannot know about are
     * the platform's own enrolments — see `unprovenAccess.ts`.
     */
    user: {
      update: {
        after: async (user, context) => {
          const { provesUnprovenAccount, revokePlatformEnrolments } = await import(
            "./unprovenAccess"
          );
          if (!user.emailVerified || !provesUnprovenAccount(context?.path)) return;
          await revokePlatformEnrolments(user.id);
        },
      },
    },
    session: {
      create: {
        /**
         * B130 — every session says what it is good for at birth.
         *
         * Whoever hands a request to Better Auth says, in `SCOPE_HEADER`,
         * where the sign-in was asked for: the platform's own host, or a
         * custom domain and its workspace. Here that becomes two columns on
         * the session, and the rest of the server reads them
         * (`auth/confinement.ts`).
         *
         * **No header, no session.** The safe-looking default — "nothing was
         * said, so it is an ordinary session" — is the dangerous one: a
         * sign-in path that forgot to say would mint a whole-account session
         * from a tenant's domain, and nothing would look wrong. Refusing
         * makes the forgotten case fail the first time anybody runs it.
         */
        before: async (session, context) => {
          const scope = decodeScope(
            (context?.headers ?? context?.request?.headers)?.get(SCOPE_HEADER),
          );
          if (scope === undefined) {
            throw new APIError("INTERNAL_SERVER_ERROR", {
              message: "a session cannot be created without saying where it was asked for",
            });
          }
          return {
            data: {
              ...session,
              scopeWorkspaceId: scope?.workspaceId ?? null,
              scopeDomain: scope?.domain ?? null,
            },
          };
        },
        after: async (session, context) => {
          // B144 — a session the platform hands to a custom domain is not
          // somebody signing in; see `isSignIn`.
          if (!isSignIn(context?.path)) return;
          await recordSignIn(session, context).catch((error) =>
            console.error("[auth] sign-in device record failed:", error),
          );
        },
      },
    },
  },
  /**
   * B130 — the two columns above, declared so `getSession` carries them.
   * `input: false`: nothing a client sends can set them.
   */
  session: {
    additionalFields: {
      scopeWorkspaceId: { type: "string", required: false, input: false },
      scopeDomain: { type: "string", required: false, input: false },
    },
  },
  advanced: {
    /**
     * B59 — where the client address comes from.
     *
     * Behind a reverse proxy the socket address is the proxy's, so every
     * sign-in looks like 127.0.0.1 and B58's network history and B60's
     * country signals are all dead. Reading `X-Forwarded-For` fixes that and
     * costs the ability to trust the value at all if anything can reach the
     * server directly — which is why it is a deployment's explicit choice
     * rather than a default.
     *
     * L1 — so the address is the one Fastify already resolved under
     * `TRUST_PROXY`, handed over in a header the `/api/auth/*` route sets
     * itself. Pointing Better Auth at `X-Forwarded-For` was a second, looser
     * reading of the same fact: it takes the header's single value whatever
     * `TRUST_PROXY` says — and with no `ipAddressHeaders` at all it read that
     * header anyway, by default — so a caller could name any address they
     * liked on their own session and in Better Auth's limiter.
     */
    ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
    database: {
      // Typed ids per model (TypeID); unknown models get the opaque prefix.
      generateId: ({ model }) => {
        const entity =
          model === "user"
            ? "user"
            : model === "session"
              ? "session"
              : model === "account"
                ? "account"
                : model === "verification"
                  ? "verification"
                  : model === "twoFactor"
                    ? "twoFactor"
                    : model === "passkey"
                      ? "passkey"
                      : "opaque";
        return newId(entity);
      },
    },
  },
});
