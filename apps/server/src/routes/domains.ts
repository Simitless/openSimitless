import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { controlSchema } from "@simitless/core";
import { requireAppAccess } from "../auth/appAccess";
import { requireCapability, requireUser, requireWorkspaceMember } from "../auth/session";
import { env } from "../config";
import { controlDb } from "../db/control";
import { invalidateOriginCache } from "../modules/domainOrigins";
import { PLAN_FEATURE_REFUSALS, planAllowsFeature } from "../modules/entitlements";
import {
  CHALLENGE_PATH,
  CHALLENGE_TXT_PREFIX,
  failingDays,
  newVerificationToken,
  normaliseDomain,
  verifyDomainOwnership,
} from "../modules/domains";

const { customDomains } = controlSchema;

const domainBodySchema = z.object({ domain: z.string().min(1) });

/** How the owner should prove control — returned with a claimed domain. */
function instructionsFor(domain: string, token: string) {
  return {
    http: {
      url: `http://${domain}${CHALLENGE_PATH}`,
      body: token,
      hint: `Serve a plain-text file at ${CHALLENGE_PATH} containing exactly the token.`,
    },
    dns: {
      record: `${CHALLENGE_TXT_PREFIX}.${domain}`,
      type: "TXT",
      value: token,
      hint: "Add a TXT record with this name and value, then verify.",
    },
  };
}

export default async function domainRoutes(app: FastifyInstance) {
  // Public: resolve the request Host (or ?host=) to a verified app mapping.
  // Unauthenticated — the portal/open page uses it to self-resolve.
  // Unmatched hosts get a 404 so this doubles as a reverse-proxy on-demand-TLS
  // `ask` endpoint (2xx = allowed to issue a certificate). See OPERATIONS.md.
  app.get("/public/domain", async (request, reply) => {
    // `host`/`domain` query params (the latter is what Caddy's on-demand-TLS
    // `ask` sends); fall back to the request Host header.
    const query = request.query as { host?: string; domain?: string };
    const raw = query.host ?? query.domain ?? request.headers.host ?? "";
    const domain = normaliseDomain(raw);
    if (!domain) return reply.code(404).send({ matched: false });
    const [row] = await controlDb
      .select({
        workspaceId: customDomains.workspaceId,
        appId: customDomains.appId,
        verifiedAt: customDomains.verifiedAt,
      })
      .from(customDomains)
      .where(eq(customDomains.domain, domain))
      .limit(1);
    if (!row?.verifiedAt) return reply.code(404).send({ matched: false });
    return { matched: true, workspaceId: row.workspaceId, appId: row.appId };
  });

  // Authenticated management, scoped to an app.
  await app.register(async (scoped) => {
    scoped.addHook("preHandler", requireUser);
    scoped.addHook("preHandler", requireWorkspaceMember);
    scoped.addHook("preHandler", requireAppAccess);

    scoped.get("/workspaces/:workspaceId/applications/:appId/domains", async (request) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const rows = await controlDb
        .select()
        .from(customDomains)
        .where(and(eq(customDomains.workspaceId, workspaceId), eq(customDomains.appId, appId)));
      // Surface how long a failing domain has left, so the owner sees the
      // deadline rather than discovering expiry when the app goes dark.
      const now = Date.now();
      const grace = env.DOMAIN_RECHECK_GRACE_DAYS;
      return rows.map((row) => ({
        ...row,
        failingDays: failingDays(row.verificationFailedAt, now),
        expiresInDays:
          row.verificationFailedAt && grace > 0
            ? Math.max(0, grace - failingDays(row.verificationFailedAt, now))
            : null,
      }));
    });

    scoped.post(
      "/workspaces/:workspaceId/applications/:appId/domains",
      {
        preHandler: requireCapability("app.edit"),
        schema: {
          summary: "Attach a custom domain to an application",
          description:
            "Returns the DNS record to create; the domain stays unverified until it resolves.",
          zodBody: domainBodySchema,
        },
      },
      async (request, reply) => {
        const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
        const { domain: rawDomain } = domainBodySchema.parse(request.body);
        const domain = normaliseDomain(rawDomain);
        if (!domain) return reply.code(400).send({ error: "invalid domain name" });
        // A Studio-tier feature on a hosted plan (COMMERCIAL.md §2bis), and
        // a no-op everywhere nobody has said so — see `featureAllowed`.
        // Only claiming is gated: a domain already attached keeps verifying
        // and serving, because a downgrade that took a customer's site
        // offline would punish their visitors for a billing change.
        if (!(await planAllowsFeature(workspaceId, "customDomain")))
          return reply.code(403).send({ error: PLAN_FEATURE_REFUSALS.customDomain });

        const [existing] = await controlDb
          .select({ id: customDomains.id, verifiedAt: customDomains.verifiedAt })
          .from(customDomains)
          .where(eq(customDomains.domain, domain))
          .limit(1);
        if (existing?.verifiedAt)
          return reply.code(409).send({ error: "domain already claimed and verified" });
        if (existing) {
          // Evict a stale UNVERIFIED claim so the real owner can take over a
          // squatted (or abandoned/typo'd) hostname instead of being blocked
          // forever. A verified claim (above) stays protected.
          await controlDb.delete(customDomains).where(eq(customDomains.id, existing.id));
        }

        const verificationToken = newVerificationToken();
        const [created] = await controlDb
          .insert(customDomains)
          .values({ workspaceId, appId, domain, verificationToken })
          .returning();
        return reply
          .code(201)
          .send({ ...created, instructions: instructionsFor(domain, verificationToken) });
      },
    );

    scoped.post(
      "/workspaces/:workspaceId/applications/:appId/domains/:domainId/verify",
      { preHandler: requireCapability("app.edit") },
      async (request, reply) => {
        const { workspaceId, appId, domainId } = request.params as {
          workspaceId: string;
          appId: string;
          domainId: string;
        };
        const [row] = await controlDb
          .select()
          .from(customDomains)
          .where(
            and(
              eq(customDomains.workspaceId, workspaceId),
              eq(customDomains.appId, appId),
              eq(customDomains.id, domainId),
            ),
          )
          .limit(1);
        if (!row) return reply.code(404).send({ error: "domain not found" });

        // Always re-challenge, even when already verified: this is also how an
        // owner clears a failing state after fixing DNS, without waiting for
        // the nightly sweep.
        const result = await verifyDomainOwnership(row.domain, row.verificationToken);
        if (!result.ok) {
          await controlDb
            .update(customDomains)
            .set({
              lastCheckedAt: new Date(),
              verificationFailedAt: row.verificationFailedAt ?? new Date(),
              lastCheckError: result.detail.slice(0, 500),
            })
            .where(eq(customDomains.id, domainId));
          invalidateOriginCache();
          return reply.code(400).send({ verified: false, detail: result.detail });
        }
        await controlDb
          .update(customDomains)
          .set({
            verifiedAt: row.verifiedAt ?? new Date(),
            lastCheckedAt: new Date(),
            verificationFailedAt: null,
            lastCheckError: null,
          })
          .where(eq(customDomains.id, domainId));
        invalidateOriginCache();
        return { verified: true, method: result.method };
      },
    );

    scoped.delete(
      "/workspaces/:workspaceId/applications/:appId/domains/:domainId",
      { preHandler: requireCapability("app.edit") },
      async (request, reply) => {
        const { workspaceId, appId, domainId } = request.params as {
          workspaceId: string;
          appId: string;
          domainId: string;
        };
        await controlDb
          .delete(customDomains)
          .where(
            and(
              eq(customDomains.workspaceId, workspaceId),
              eq(customDomains.appId, appId),
              eq(customDomains.id, domainId),
            ),
          );
        invalidateOriginCache();
        return reply.code(204).send();
      },
    );
  });
}
