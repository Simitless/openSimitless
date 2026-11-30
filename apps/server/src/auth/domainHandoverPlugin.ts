/**
 * B134 — the two routes a custom domain serves to be signed in to through
 * the platform. The design, and what each check is for, is at the top of
 * `domainHandover.ts`; this is the half that touches cookies and sessions.
 *
 *   GET /api/auth/domain/begin   — remember this browser, go to the platform
 *   GET /api/auth/domain/accept  — spend the code, make the session
 *
 * A Better Auth plugin and not Fastify routes beside it, for the reason the
 * SAML plugin is one: the session at the end is made by the same
 * `createSession` and `setSessionCookie` as every other, so it passes
 * through the same hooks — the one that confines it (B130) above all.
 *
 * Which domain a request is on is never asked of the request. The mount
 * (`app.ts`) has already decided it and said so in `SCOPE_HEADER`: from the
 * `Host` for `begin`, and from the code's own text for `accept`.
 */

import type { BetterAuthPlugin } from "better-auth";
import { createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { generateRandomString } from "better-auth/crypto";
import { and, eq, gt } from "drizzle-orm";
import { z } from "zod";
import { controlSchema } from "@simitless/core";
import { controlDb } from "../db/control";
import { logAction } from "../modules/audit";
import { sayVia } from "../modules/requestContext";
import { decodeScope, SCOPE_HEADER, type SessionScope } from "./confinement";
import {
  ACCEPT_PATH,
  BEGIN_PATH,
  decodeRecord,
  endsWithHandover,
  handoverPageUrl,
  hashOf,
  type HandoverRecord,
  identifierOf,
  landingOn,
  scopeOfCode,
  STATE_COOKIE,
  STATE_TTL_SECONDS,
  stateMatches,
  wantsProof,
} from "./domainHandover";

const { customDomains, sessions, verifications } = controlSchema;

/** Neither route is something a client calls as an action: both redirect. */
const NOT_AN_ACTION = { isAction: false } as const;

/** Where a refused hand-over leaves the browser: the sign-in page, saying so. */
const REFUSED = "/?handover=failed";

/**
 * Take a code's record out of the table, or null if there is none to take.
 *
 * The delete IS the check, as spending a SAML assertion is: a select and
 * then a delete would let two requests carrying the same code both find it.
 * A code is spent by being *presented*, whatever happens next — one that
 * arrived in the wrong browser is gone, not waiting for the right one.
 */
async function spendCode(code: string): Promise<HandoverRecord | null> {
  const [row] = await controlDb
    .delete(verifications)
    .where(eq(verifications.identifier, identifierOf(code)))
    .returning({ value: verifications.value, expiresAt: verifications.expiresAt });
  if (!row || row.expiresAt.getTime() <= Date.now()) return null;
  return decodeRecord(row.value);
}

/**
 * B143 — the session this browser's own cookie names, if it names one.
 *
 * Read from the signed cookie and then from the table, and nothing more
 * asked of it: the two things wanted are whether the row is still there
 * and whether it is confined. Whether it has expired does not matter to
 * ending it.
 */
async function presentedSession(ctx: {
  getSignedCookie: (name: string, secret: string) => Promise<string | undefined | false | null>;
  context: { secret: string; authCookies: { sessionToken: { name: string } } };
}): Promise<{ token: string; scopeWorkspaceId: string | null } | null> {
  const signed = await ctx
    .getSignedCookie(ctx.context.authCookies.sessionToken.name, ctx.context.secret)
    .catch(() => null);
  if (!signed) return null;
  const [row] = await controlDb
    .select({ token: sessions.token, scopeWorkspaceId: sessions.scopeWorkspaceId })
    .from(sessions)
    .where(eq(sessions.token, signed))
    .limit(1);
  return row ?? null;
}

/** Whether the domain is still a verified name for the workspace. */
async function stillNames(scope: SessionScope): Promise<boolean> {
  const [row] = await controlDb
    .select({ verifiedAt: customDomains.verifiedAt })
    .from(customDomains)
    .where(
      and(eq(customDomains.domain, scope.domain), eq(customDomains.workspaceId, scope.workspaceId)),
    )
    .limit(1);
  return Boolean(row?.verifiedAt);
}

export function domainHandoverPlugin(platformUrl: string): BetterAuthPlugin {
  const secure = platformUrl.startsWith("https:");
  /**
   * The domain's cookie. Not readable by the page, sent only to these two
   * routes, and `lax` because the browser comes back from the platform by a
   * redirect — a navigation from another site, which `strict` would leave
   * the cookie out of and so refuse every hand-over there is.
   */
  const stateCookie = {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/api/auth/domain",
  } as const;

  return {
    id: "domain-handover",
    endpoints: {
      domainHandoverBegin: createAuthEndpoint(
        BEGIN_PATH,
        {
          method: "GET",
          query: z.object({ to: z.string().optional(), proof: z.string().optional() }),
          metadata: NOT_AN_ACTION,
        },
        async (ctx) => {
          const to = landingOn(ctx.query.to);
          const scope = decodeScope(ctx.headers?.get(SCOPE_HEADER));
          // On the platform's own host there is nothing to hand over to: the
          // sign-in page there is the sign-in. Go to where they were going.
          if (!scope) throw ctx.redirect(to);
          const secret = generateRandomString(32, "a-z", "A-Z", "0-9");
          ctx.setCookie(STATE_COOKIE, secret, { ...stateCookie, maxAge: STATE_TTL_SECONDS });
          throw ctx.redirect(
            handoverPageUrl(platformUrl, {
              domain: scope.domain,
              stateHash: hashOf(secret),
              to,
              // B136 — a proof is asked for, here; whether one is given is
              // decided on the platform.
              proof: wantsProof(ctx.query.proof),
            }),
          );
        },
      ),

      /**
       * Every refusal is the same redirect, for the reason the SAML ACS's
       * are: the caller is unauthenticated, and the difference between "no
       * such code", "spent", "expired" and "not your browser" is an oracle.
       * The reason goes to the log.
       */
      domainHandoverAccept: createAuthEndpoint(
        ACCEPT_PATH,
        // Optional, so that a link with no code is refused like any other
        // bad one — by the redirect below — and not by a validation error.
        {
          method: "GET",
          query: z.object({ code: z.string().optional() }),
          metadata: NOT_AN_ACTION,
        },
        async (ctx) => {
          const refuse = (reason: string) => {
            ctx.context.logger.warn(`[domain-handover] refused: ${reason}`);
            return ctx.redirect(REFUSED);
          };
          const code = ctx.query.code ?? "";
          const bound = scopeOfCode(code);
          if (!bound) throw refuse("not a code");

          // The mount read the same scope out of the same code and that is
          // what the session hook will confine by. If the two ever disagree
          // the session would be made for something this code does not say,
          // so nothing is made.
          const said = decodeScope(ctx.headers?.get(SCOPE_HEADER));
          if (!said || said.workspaceId !== bound.workspaceId || said.domain !== bound.domain)
            throw refuse("the request's scope is not the code's");

          const secret = ctx.getCookie(STATE_COOKIE);
          // Spent before the browser is checked: see `spendCode`.
          const record = await spendCode(code);
          ctx.setCookie(STATE_COOKIE, "", { ...stateCookie, maxAge: 0 });
          if (!record) throw refuse("no such code, or it was spent or has expired");
          if (!stateMatches(secret, record.stateHash))
            throw refuse("presented by a browser that did not begin this hand-over");

          // A minute is long enough for a domain to be withdrawn in.
          if (!(await stillNames(bound))) throw refuse(`${bound.domain} is no longer verified`);

          const user = await ctx.context.internalAdapter.findUserById(record.userId);
          if (!user) throw refuse("the account no longer exists");

          const session = await ctx.context.internalAdapter.createSession(user.id);
          if (!session) throw refuse("could not create a session");
          // What this whole route exists to guarantee, checked on the row
          // that was written and not on the intention to write it.
          const [stored] = await controlDb
            .select({ scopeWorkspaceId: sessions.scopeWorkspaceId })
            .from(sessions)
            .where(and(eq(sessions.token, session.token), gt(sessions.expiresAt, new Date())))
            .limit(1);
          if (stored?.scopeWorkspaceId !== bound.workspaceId) {
            await ctx.context.internalAdapter.deleteSession(session.token);
            throw refuse("the session made was not confined to the code's workspace");
          }
          // B136 — the person proved themselves on the platform a moment ago
          // (`routes/handover.ts` checked, and marked the record). The
          // session made here starts out fresh, so the export they came back
          // for goes through. Imported late: `stepUp.ts` imports the auth
          // instance this plugin is part of.
          if (record.proved) {
            const { recordStepUp } = await import("./stepUp");
            await recordStepUp(user.id, session.token);
          }
          // B143 — the session this browser had here ends as the new one
          // begins (`endsWithHandover`). Here and not earlier: a hand-over
          // that was refused has ended nothing. And not allowed to fail the
          // hand-over: a session left behind is the fault this mends, and
          // no reason to turn away somebody who has just proved themselves.
          const previous = await presentedSession(ctx).catch(() => null);
          if (previous && previous.token !== session.token && endsWithHandover(previous)) {
            await ctx.context.internalAdapter.deleteSession(previous.token).catch((error) => {
              ctx.context.logger.warn(`[domain-handover] previous session not ended: ${error}`);
            });
          }
          // B142 — written down, for the person's own activity: a session of
          // theirs now exists on this domain. Said through the domain even
          // when the code was presented somewhere else, because that is what
          // the session is for.
          sayVia(bound.domain);
          logAction({
            userId: user.id,
            workspaceId: bound.workspaceId,
            kind: "auth.handover",
            detail: { domain: bound.domain, proved: record.proved },
          });
          await setSessionCookie(ctx, { session, user });
          throw ctx.redirect(record.to);
        },
      ),
    },
  };
}
