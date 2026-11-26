import type { FastifyInstance, FastifyReply } from "fastify";
import { and, count, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { controlSchema, dataSchema } from "@simitless/core";
import { requireAppAccess } from "../auth/appAccess";
import { requireCapability, requireUser, requireWorkspaceMember } from "../auth/session";
import { env } from "../config";
import { controlDb } from "../db/control";
import { dataDbForWorkspace } from "../db/routing";
import { invalidateOriginCache } from "../modules/domainOrigins";
import { checkDomainReach, REACH_PATH, reachColumns, reachProof } from "../modules/domainReach";
import { domainTarget } from "../modules/domainTarget";
import { publicPageOfApp } from "../modules/publicAddress";
import { customDomainQuotaFor } from "../modules/quota";
import { PLAN_FEATURE_REFUSALS, planAllowsFeature } from "../modules/entitlements";
import {
  CHALLENGE_PATH,
  CHALLENGE_TXT_PREFIX,
  domainLimitError,
  failingDays,
  newVerificationToken,
  normaliseDomain,
  verifyDomainOwnership,
} from "../modules/domains";

const { customDomains } = controlSchema;

const { applications } = dataSchema;

const domainBodySchema = z.object({ domain: z.string().min(1) });
/**
 * Claimed from workspace settings: the same, and which app it opens. Absent
 * or null is the workspace itself (B109).
 */
const workspaceDomainBodySchema = domainBodySchema.extend({
  appId: z.string().min(1).nullable().optional(),
});

type DomainRow = typeof customDomains.$inferSelect;

/** A row as the settings screens show it: with how long a failing one has left. */
function withDeadline(row: DomainRow, now: number) {
  const grace = env.DOMAIN_RECHECK_GRACE_DAYS;
  return {
    ...row,
    // B119 — what to point this domain at, so the screen can say it. The
    // same for every row, and on each one because each is a set of
    // instructions somebody follows on its own.
    pointAt: domainTarget(env.CUSTOM_DOMAIN_TARGET, env.WEB_URL),
    failingDays: failingDays(row.verificationFailedAt, now),
    expiresInDays:
      row.verificationFailedAt && grace > 0
        ? Math.max(0, grace - failingDays(row.verificationFailedAt, now))
        : null,
  };
}

/**
 * Claim a host name for a workspace, or for one of its apps.
 *
 * One function behind both doors (app settings, workspace settings) so that
 * the rules about who may take a name over cannot differ between them.
 */
async function claimDomain(
  reply: FastifyReply,
  workspaceId: string,
  appId: string | null,
  rawDomain: string,
) {
  const domain = normaliseDomain(rawDomain);
  if (!domain) return reply.code(400).send({ error: "invalid domain name" });
  // A feature a plan *can* withhold, and none does: the owner's decision
  // (2026-11-21, B117) is that a custom domain is not sold, so no plan in
  // this repository names it and this is a no-op — see `featureAllowed`.
  // The check stays because the commercial contract still carries the
  // feature and a build that names it must keep being obeyed.
  // Only claiming is gated, here and by the limit below: a domain already
  // attached keeps verifying and serving, because a change of plan or of
  // limit that took a customer's site offline would punish their visitors.
  if (!(await planAllowsFeature(workspaceId, "customDomain")))
    return reply.code(403).send({ error: PLAN_FEATURE_REFUSALS.customDomain });

  const [existing] = await controlDb
    .select({
      id: customDomains.id,
      workspaceId: customDomains.workspaceId,
      verifiedAt: customDomains.verifiedAt,
    })
    .from(customDomains)
    .where(eq(customDomains.domain, domain))
    .limit(1);
  if (existing?.verifiedAt)
    return reply.code(409).send({ error: "domain already claimed and verified" });

  // B117 — a count, not a price. Asked after the name is known to be free,
  // so somebody at their limit who mistypes a taken name is told about the
  // name; and not counting the claim about to be replaced when it is this
  // workspace's own, so claiming a pending domain again (to get a fresh
  // token, or to point it at another app) is not refused for being the
  // domain it already is.
  const [held] = await controlDb
    .select({ total: count() })
    .from(customDomains)
    .where(
      existing?.workspaceId === workspaceId
        ? and(eq(customDomains.workspaceId, workspaceId), ne(customDomains.id, existing.id))
        : eq(customDomains.workspaceId, workspaceId),
    );
  const refused = domainLimitError(held?.total ?? 0, await customDomainQuotaFor(workspaceId));
  if (refused) return reply.code(403).send({ error: refused });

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
  return reply.code(201).send({
    ...created,
    // What to point it at, with what proves it: the two halves of the job.
    pointAt: domainTarget(env.CUSTOM_DOMAIN_TARGET, env.WEB_URL),
    instructions: instructionsFor(domain, verificationToken),
  });
}

/**
 * Run the challenge for one claimed domain and record how it went.
 *
 * Always re-challenges, even when already verified: this is also how an owner
 * clears a failing state after fixing DNS, without waiting for the nightly
 * sweep.
 */
async function verifyClaim(reply: FastifyReply, row: DomainRow | undefined) {
  if (!row) return reply.code(404).send({ error: "domain not found" });
  const result = await verifyDomainOwnership(row.domain, row.verificationToken);
  if (!result.ok) {
    await controlDb
      .update(customDomains)
      .set({
        lastCheckedAt: new Date(),
        verificationFailedAt: row.verificationFailedAt ?? new Date(),
        lastCheckError: result.detail.slice(0, 500),
      })
      .where(eq(customDomains.id, row.id));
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
    .where(eq(customDomains.id, row.id));
  invalidateOriginCache();
  // B124 — proved to be theirs; now, does it come here? Asked after the row
  // says verified, because the answer on the name is only given for a
  // verified domain (and the proxy only orders its certificate for one).
  // Whatever it finds is recorded and shown; it never undoes the line above.
  const reach = await checkDomainReach(row.domain);
  await controlDb
    .update(customDomains)
    .set(reachColumns(reach, new Date()))
    .where(eq(customDomains.id, row.id));
  return {
    verified: true,
    method: result.method,
    reached: reach.reached,
    ...(reach.reached ? {} : { reachDetail: reach.detail }),
  };
}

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
    // B109 — for a browser on that host, where a visitor who is not in the
    // workspace should land: the app's open page, its portal, or nowhere
    // (they are shown the sign-in). A workspace has no public page of its
    // own. Left out of the proxy's `ask` (`?domain=`), which needs a yes or
    // a no and should not cost a second database to get it.
    const publicPage =
      query.domain === undefined && row.appId
        ? await publicPageOfApp(row.workspaceId, row.appId)
        : null;
    return { matched: true, workspaceId: row.workspaceId, appId: row.appId, publicPage };
  });

  /**
   * B124 — "this deployment answers on this name", said in a way nobody else
   * can say it (modules/domainReach.ts). Asked by the reach check, of the
   * domain itself, so the `Host` it arrives with is the whole question; a
   * name that is not a verified domain here is not found, which is what the
   * check reads as "points here, but not as a domain this server knows".
   *
   * Public and unauthenticated like the resolver above: the caller is the
   * server itself coming back in through the front door.
   */
  app.get(REACH_PATH.replace(/^\/api/, ""), async (request, reply) => {
    const domain = normaliseDomain(request.headers.host ?? "");
    if (!domain) return reply.code(404).send({ error: "not found" });
    const [row] = await controlDb
      .select({ verifiedAt: customDomains.verifiedAt })
      .from(customDomains)
      .where(eq(customDomains.domain, domain))
      .limit(1);
    if (!row?.verifiedAt) return reply.code(404).send({ error: "not found" });
    return reply.type("text/plain; charset=utf-8").send(reachProof(domain));
  });

  /**
   * B109 — every domain of a workspace, managed in one place.
   *
   * App settings (below) can only ever attach a name to the app it is in. A
   * name for the whole workspace has no app to be under, and a maker choosing
   * between the two wants them side by side: so workspace settings lists all
   * of them and says what each opens.
   *
   * `workspace.edit` throughout, reading included: a row carries its
   * challenge token, and the list is of interest only to whoever can act on
   * it.
   */
  await app.register(async (scoped) => {
    scoped.addHook("preHandler", requireUser);
    scoped.addHook("preHandler", requireWorkspaceMember);
    scoped.addHook("preHandler", requireCapability("workspace.edit"));

    const ownRow = async (workspaceId: string, domainId: string) =>
      (
        await controlDb
          .select()
          .from(customDomains)
          .where(and(eq(customDomains.workspaceId, workspaceId), eq(customDomains.id, domainId)))
          .limit(1)
      )[0];

    scoped.get("/workspaces/:workspaceId/domains", async (request) => {
      const { workspaceId } = request.params as { workspaceId: string };
      const rows = await controlDb
        .select()
        .from(customDomains)
        .where(eq(customDomains.workspaceId, workspaceId))
        .orderBy(customDomains.createdAt);
      const now = Date.now();
      return rows.map((row) => withDeadline(row, now));
    });

    scoped.post(
      "/workspaces/:workspaceId/domains",
      {
        schema: {
          summary: "Attach a custom domain to a workspace or one of its applications",
          description:
            "With no appId the domain opens the workspace itself. Returns the DNS record to create; the domain stays unverified until it resolves.",
          zodBody: workspaceDomainBodySchema,
        },
      },
      async (request, reply) => {
        const { workspaceId } = request.params as { workspaceId: string };
        const body = workspaceDomainBodySchema.parse(request.body);
        const appId = body.appId ?? null;
        if (appId) {
          // The app has to be one of this workspace's: a domain pointed at
          // somebody else's would resolve to an address its visitors are
          // then refused at, with this workspace's name on the claim.
          const { db } = await dataDbForWorkspace(workspaceId);
          const [application] = await db
            .select({ id: applications.id })
            .from(applications)
            .where(and(eq(applications.workspaceId, workspaceId), eq(applications.id, appId)))
            .limit(1);
          if (!application) return reply.code(404).send({ error: "application not found" });
        }
        return claimDomain(reply, workspaceId, appId, body.domain);
      },
    );

    scoped.post("/workspaces/:workspaceId/domains/:domainId/verify", async (request, reply) => {
      const { workspaceId, domainId } = request.params as { workspaceId: string; domainId: string };
      return verifyClaim(reply, await ownRow(workspaceId, domainId));
    });

    scoped.delete("/workspaces/:workspaceId/domains/:domainId", async (request, reply) => {
      const { workspaceId, domainId } = request.params as { workspaceId: string; domainId: string };
      await controlDb
        .delete(customDomains)
        .where(and(eq(customDomains.workspaceId, workspaceId), eq(customDomains.id, domainId)));
      invalidateOriginCache();
      return reply.code(204).send();
    });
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
      return rows.map((row) => withDeadline(row, now));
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
        const { domain } = domainBodySchema.parse(request.body);
        return claimDomain(reply, workspaceId, appId, domain);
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
        return verifyClaim(reply, row);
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
