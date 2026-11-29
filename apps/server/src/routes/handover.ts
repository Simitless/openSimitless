import { controlSchema } from "@simitless/core";
import { generateRandomString } from "better-auth/crypto";
import { and, eq, like, lt } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  acceptUrl,
  CODE_TTL_MS,
  domainOrigin,
  encodeRecord,
  fromPlatformItself,
  HANDOVER_PREFIX,
  type HandoverAnswer,
  identifierOf,
  isKnown,
  landingOn,
  needsAsking,
  newCode,
} from "../auth/domainHandover";
import { currentUserId, refuseApiTokenWhereSessionOnly, requireUser } from "../auth/session";
import { stepUpStateFor } from "../auth/stepUp";
import { env } from "../config";
import { controlDb } from "../db/control";
import { normaliseDomain } from "../modules/domains";
import { HOUR_MS, rateLimit } from "../modules/rateLimit";

/**
 * B134 — the platform's half of signing in on a custom domain: the route
 * its `/handover` page asks, signed in, "may I send this browser back to
 * that domain as me?" The design is at the top of `auth/domainHandover.ts`.
 *
 * Not under a workspace and not on the list of routes a confined session
 * may call outside one, so a session that was itself made on a custom
 * domain is refused here by `requireUser` without this file saying so: a
 * hand-over starts from the whole account or it does not start.
 */

const { appGrants, customDomains, users, verifications, workspaceMembers } = controlSchema;

const handoverSchema = z.object({
  /** The custom domain that asked, as its `begin` route named it. */
  domain: z.string().min(1).max(253),
  /** The hash of the secret that domain's browser holds. */
  state: z.string().min(16).max(128),
  /** Where on the domain to land afterwards. */
  to: z.string().max(2000).optional(),
  /** The person's own yes, when they were asked. */
  agreed: z.boolean().optional(),
  /**
   * B136 — the domain asked for a proof to ride along: the session it makes
   * should start out recently verified (B57). Granted only if this session
   * is, which is decided here and not by the caller.
   */
  proof: z.boolean().optional(),
});

export default async function handoverRoutes(app: FastifyInstance) {
  await app.register(async (scoped) => {
    scoped.addHook("preHandler", requireUser);
    // An API token is somebody's script. A hand-over ends in a browser
    // session, and only a person at a browser can be asked whether they
    // meant it.
    scoped.addHook("preHandler", refuseApiTokenWhereSessionOnly);

    scoped.post(
      "/handover",
      {
        schema: {
          summary: "Hand this sign-in over to a custom domain",
          description:
            "Asked by the platform's own `/handover` page. Answers with where to send " +
            "the browser (`go`), or with a question to put to the person first (`ask`) " +
            "when the domain's workspace does not already know them.",
          zodBody: handoverSchema,
        },
      },
      async (request, reply) => {
        const body = handoverSchema.parse(request.body);
        const userId = currentUserId(request);

        // The answer to this request can be a yes on somebody's behalf, so
        // it is only taken from the platform's own page. The session cookie
        // already stays home on a cross-site request; this is for the day a
        // custom domain shares a registrable name with the platform and the
        // browser stops calling that cross-site.
        if (!fromPlatformItself(request.headers.origin, env.WEB_URL))
          return reply
            .code(403)
            .send({ error: "a hand-over is started from this site's own page" });

        const { limited } = await rateLimit(`handover:${userId}`, HOUR_MS, 120);
        if (limited) return reply.code(429).send({ error: "too many sign-ins, try again later" });

        const domain = normaliseDomain(body.domain);
        const [site] = domain
          ? await controlDb
              .select({
                workspaceId: customDomains.workspaceId,
                appId: customDomains.appId,
                verifiedAt: customDomains.verifiedAt,
              })
              .from(customDomains)
              .where(eq(customDomains.domain, domain))
              .limit(1)
          : [];
        // One answer for "never heard of it" and "claimed but not proved":
        // which names somebody has typed into a settings page is not this
        // route's to tell.
        if (!domain || !site?.verifiedAt)
          return reply.code(404).send({ error: "this site does not serve that domain" });

        // B136 — a proof that is to be handed over has to exist. Checked on
        // this session, the platform's, where the password, the code or the
        // identity provider was just asked for; refused in the same words and
        // shape as an export is (`requireStepUp`), so the page that asked
        // knows to put the prompt up and try again.
        let proved = false;
        if (body.proof === true) {
          const state = await stepUpStateFor(userId, request.sessionToken ?? "");
          if (!state.fresh) {
            return reply.code(403).send({
              error: "recent verification required",
              stepUp: { required: true, methods: state.methods, ttlMinutes: state.ttlMinutes },
            });
          }
          proved = true;
        }

        const [member] = await controlDb
          .select({ userId: workspaceMembers.userId })
          .from(workspaceMembers)
          .where(
            and(
              eq(workspaceMembers.workspaceId, site.workspaceId),
              eq(workspaceMembers.userId, userId),
            ),
          )
          .limit(1);
        const grants = member
          ? []
          : await controlDb
              .select({ appId: appGrants.appId })
              .from(appGrants)
              .where(
                and(eq(appGrants.workspaceId, site.workspaceId), eq(appGrants.userId, userId)),
              );
        const known = isKnown(
          { member: Boolean(member), grantedApps: grants.map((grant) => grant.appId) },
          site,
        );

        if (needsAsking(known, body.agreed === true)) {
          const [user] = await controlDb
            .select({ email: users.email })
            .from(users)
            .where(eq(users.id, userId))
            .limit(1);
          const answer: HandoverAnswer = { ask: { domain, email: user?.email ?? "" } };
          return answer;
        }

        const code = newCode(
          { workspaceId: site.workspaceId, domain },
          generateRandomString(32, "a-z", "A-Z", "0-9"),
        );
        // Most codes are spent within a second. One whose browser never came
        // back is swept here, by the next hand-over, as spent SAML assertions
        // are: a scheduled job for a few rows a day would be more machinery
        // than the problem.
        await controlDb
          .delete(verifications)
          .where(
            and(
              like(verifications.identifier, `${HANDOVER_PREFIX}%`),
              lt(verifications.expiresAt, new Date()),
            ),
          );
        await controlDb.insert(verifications).values({
          identifier: identifierOf(code),
          value: encodeRecord({ userId, stateHash: body.state, to: landingOn(body.to), proved }),
          expiresAt: new Date(Date.now() + CODE_TTL_MS),
        });
        const answer: HandoverAnswer = { go: acceptUrl(domainOrigin(domain, env.WEB_URL), code) };
        return answer;
      },
    );
  });
}
