/**
 * B6 P3 — signing in through a SAML 2.0 IdP.
 *
 * This is the piece B6 P2 deliberately left out, and the reason it waited:
 * everything here turns bytes an unauthenticated caller posted into a session,
 * so a mistake is an authentication bypass rather than a bug. It is written as
 * a Better Auth plugin — not as Fastify routes beside it — precisely so the
 * session at the end is minted by the same `internalAdapter.createSession` and
 * `setSessionCookie` the magic-link plugin uses. Hand-rolling a session cookie
 * next to a framework that owns them is how the two drift apart.
 *
 * Three endpoints, matching what an IdP administrator expects:
 *
 *   GET  /api/auth/saml/metadata  — our SP metadata, to paste into the IdP
 *   GET  /api/auth/saml/login     — redirect the browser to the IdP
 *   POST /api/auth/saml/acs       — the assertion comes back here
 *
 * What the ACS checks before anybody is signed in, and why each one matters:
 *
 *   1. **Signature**, against the configured certificate. Without it the
 *      endpoint accepts any XML anybody posts. `samlify` is configured to
 *      demand a signed assertion (`wantAssertionsSigned`) and will not treat
 *      an unsigned one as valid.
 *   2. **Issuer**, against the configured IdP entity id. A validly signed
 *      assertion from a DIFFERENT IdP is still not ours.
 *   3. **Audience**, against our own entity id — an assertion minted for
 *      another service provider is not a licence to enter this one. samlify
 *      checks this from the SP's `entityID`.
 *   4. **Time window** (NotBefore / NotOnOrAfter), which samlify enforces.
 *   5. **Replay**: the assertion id is spent exactly once, enforced by a
 *      primary key so it holds across instances (`saml_assertions`).
 *   6. **An actual email address**, which is what the account is keyed on. A
 *      transient or persistent NameID is an identifier, not an address, and
 *      is refused rather than turned into an account per sign-in.
 *
 * Only then is a user found or created and a session minted. The email is
 * marked verified for the same reason OIDC's is: the directory being the
 * authority on who somebody is IS the feature being bought.
 */

import type { BetterAuthPlugin } from "better-auth";
import { createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { lt } from "drizzle-orm";
import { controlSchema } from "@simitless/core";
import { controlDb } from "../db/control";
import { type LoginResponseExtract, saml } from "./samlifyModule";
import { emailFromAssertion, type SamlProvider } from "./samlProvider";
import { claimUnprovenAccount } from "./unprovenAccess";

/** Where the browser lands once it is signed in. */
const AFTER_SIGN_IN = "/";

/**
 * The IdP as samlify understands it. Built per request rather than once at
 * boot: it is cheap, and a long-lived instance holding a parsed certificate
 * is state that has to be invalidated when nothing else here has any.
 */
function idpFor(provider: SamlProvider) {
  return saml.IdentityProvider({
    entityID: provider.issuer,
    signingCert: provider.cert,
    singleSignOnService: [
      {
        Binding: saml.Constants.namespace.binding.redirect,
        Location: provider.entryPoint,
      },
    ],
  });
}

function spFor(provider: SamlProvider, acsUrl: string) {
  return saml.ServiceProvider({
    entityID: provider.spEntityId,
    // The two that matter. `wantAssertionsSigned` is the difference between
    // verifying the IdP's signature and accepting whatever was posted;
    // `allowCreate` only affects the NameIDPolicy we ask for.
    wantAssertionsSigned: true,
    allowCreate: true,
    assertionConsumerService: [
      {
        Binding: saml.Constants.namespace.binding.post,
        Location: acsUrl,
      },
    ],
  });
}

/**
 * Spend the assertion id, returning false if it was already spent.
 *
 * The insert IS the check. A `select` followed by an `insert` would leave a
 * window two concurrent replays could both pass through, and a deployment
 * running two instances is exactly where that window is widest.
 */
async function spendAssertion(id: string, expiresAt: Date): Promise<boolean> {
  const { samlAssertions } = controlSchema;
  const inserted = await controlDb
    .insert(samlAssertions)
    .values({ id, expiresAt })
    .onConflictDoNothing()
    .returning({ id: samlAssertions.id });
  if (inserted.length === 0) return false;
  // Opportunistic sweep, on the one request that has just proved the table is
  // in use. A cron for a table with a handful of rows per sign-in would be
  // more machinery than the problem.
  await controlDb.delete(samlAssertions).where(lt(samlAssertions.expiresAt, new Date()));
  return true;
}

export function samlPlugin(provider: SamlProvider, baseUrl: string): BetterAuthPlugin {
  const acsUrl = `${baseUrl.replace(/\/+$/, "")}/api/auth/saml/acs`;
  return {
    id: "saml",
    endpoints: {
      /**
       * Our metadata, for the administrator configuring the IdP. Public and
       * unauthenticated by design — it contains our entity id and ACS URL and
       * nothing secret, and it is needed by somebody who by definition cannot
       * yet sign in.
       */
      samlMetadata: createAuthEndpoint(
        "/saml/metadata",
        { method: "GET", metadata: { isAction: false } },
        async () => {
          const metadata = spFor(provider, acsUrl).getMetadata();
          return new Response(metadata, {
            status: 200,
            headers: { "content-type": "application/xml; charset=utf-8" },
          });
        },
      ),

      /** Send the browser to the IdP (HTTP-Redirect binding). */
      samlLogin: createAuthEndpoint(
        "/saml/login",
        { method: "GET", metadata: { isAction: false } },
        async (ctx) => {
          const { context: redirectContext } = spFor(provider, acsUrl).createLoginRequest(
            idpFor(provider),
            "redirect",
          );
          throw ctx.redirect(redirectContext);
        },
      ),

      /**
       * The assertion comes back here, as a form POST from the IdP.
       *
       * Every refusal below is deliberately the same shape to the caller — a
       * redirect to the sign-in page with a generic marker — because the
       * caller is unauthenticated and the differences between "bad signature",
       * "wrong audience" and "already used" are an oracle. The reason goes to
       * the server log, where the administrator debugging their IdP will
       * actually look for it.
       */
      samlAcs: createAuthEndpoint(
        "/saml/acs",
        { method: "POST", metadata: { isAction: false } },
        async (ctx) => {
          const refuse = (reason: string) => {
            ctx.context.logger.error(`[saml] assertion refused: ${reason}`);
            return ctx.redirect("/?sso=failed");
          };

          const body = ctx.body as Record<string, unknown> | undefined;
          const samlResponse = body?.SAMLResponse;
          if (typeof samlResponse !== "string" || samlResponse === "")
            throw await refuse("no SAMLResponse in the post body");

          let parsed: { extract: LoginResponseExtract };
          try {
            // This is the verification: signature against the configured
            // certificate, audience against our entity id, and the assertion's
            // own time window. It throws on every one of those failing.
            parsed = await spFor(provider, acsUrl).parseLoginResponse(idpFor(provider), "post", {
              body: { SAMLResponse: samlResponse },
            });
          } catch (cause) {
            throw await refuse(
              `signature or conditions rejected it — ${
                cause instanceof Error ? cause.message : String(cause)
              }`,
            );
          }

          const extract = parsed.extract;

          /**
           * samlify checks the audience and the signature; it does not refuse
           * a valid assertion from an issuer we never configured. Two IdPs
           * both trusted by the same certificate store is not a hypothetical
           * in federated deployments, so the issuer is checked here.
           */
          if (extract.issuer !== provider.issuer)
            throw await refuse(`issuer ${extract.issuer} is not the configured IdP`);

          const assertionId = extract.assertionId ?? extract.response?.id;
          if (!assertionId) throw await refuse("no assertion id to spend");

          // If the assertion carries no NotOnOrAfter, samlify has already
          // refused it on its conditions; the fallback only bounds how long
          // the spent-id row is kept.
          const expiresAt = extract.conditions?.notOnOrAfter
            ? new Date(extract.conditions.notOnOrAfter)
            : new Date(Date.now() + 10 * 60_000);
          if (!(await spendAssertion(assertionId, expiresAt)))
            throw await refuse(`assertion ${assertionId} has already been used`);

          const email = emailFromAssertion(
            extract.nameID,
            extract.attributes ?? {},
            provider.emailAttribute,
          );
          if (!email) throw await refuse("the assertion carries no email address");

          const adapter = ctx.context.internalAdapter;
          let user = await adapter.findUserByEmail(email).then((found) => found?.user);
          if (!user) {
            const created = await adapter.createUser(
              {
                email,
                // The directory is the authority on the name too, when it says
                // one; the address is a serviceable fallback and better than
                // an empty string in every colleague picker.
                name: String((provider.emailAttribute && extract.attributes?.displayName) || email),
                emailVerified: true,
              },
              // Better Auth 1.7 asks every caller where a user came from, so a
              // deployment's `validateUserInfo` gate can refuse one route and
              // allow another. Naming the provider and handing over the raw
              // assertion attributes is what makes "only this IdP, and only
              // these claims" expressible; withholding them would silently
              // narrow what a self-host can decide.
              {
                method: "sso-saml",
                sso: { providerId: provider.issuer, profile: extract.attributes ?? {} },
              },
            );
            user = created;
          } else if (!user.emailVerified) {
            // The IdP has just proved this address, so the person should not
            // be left hunting for a confirmation mail — but the account was
            // registered by somebody who never proved it, and that may not be
            // this person. Marking it verified alone handed the directory's
            // user an account whose squatter still held a working password
            // (the pre-account hijack). The claim discards every credential,
            // session and enrolment the account had, then marks it proved.
            await claimUnprovenAccount(user.id, { keepPassword: false });
            const claimed = await adapter.findUserById(user.id);
            if (!claimed) throw await refuse("the account disappeared while being claimed");
            user = claimed;
          }

          const session = await adapter.createSession(user.id);
          if (!session) throw await refuse("could not create a session");
          await setSessionCookie(ctx, { session, user });
          throw ctx.redirect(AFTER_SIGN_IN);
        },
      ),
    },
  };
}
