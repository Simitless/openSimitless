import { controlSchema } from "@simitless/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { env } from "../config";
import { controlDb } from "../db/control";
import { routePattern } from "../modules/pageTimings";
import { MINUTE_MS, tooManyRequests } from "../modules/rateLimit";
import { SERVER_VERSION } from "../modules/version";

/**
 * B32 — the page-load beacon (legacy `recordPageTimeStats`).
 *
 * Unauthenticated on purpose: public share pages and the open-app surface are
 * exactly the pages whose slowness costs somebody a visitor, and requiring a
 * session would leave them unmeasured. That makes this a write endpoint anybody
 * can reach, so everything about it is bounded — the shape is closed, every
 * number has a ceiling, the path is reduced to a pattern before storage, and
 * the IP gets a per-minute allowance.
 */
const MAX_MS = 10 * 60 * 1000;

const beaconSchema = z
  .object({
    /** The path as the browser saw it. Reduced to a pattern before storage. */
    path: z.string().min(1).max(2000),
    ttfbMs: z.number().int().min(0).max(MAX_MS).optional(),
    dnsMs: z.number().int().min(0).max(MAX_MS).optional(),
    responseMs: z.number().int().min(0).max(MAX_MS).optional(),
    domCompleteMs: z.number().int().min(0).max(MAX_MS).optional(),
    loadCompleteMs: z.number().int().min(0).max(MAX_MS).optional(),
    effectiveType: z.enum(["slow-2g", "2g", "3g", "4g"]).optional(),
    downlinkMbps: z.number().min(0).max(10_000).optional(),
    rttMs: z.number().int().min(0).max(MAX_MS).optional(),
  })
  .strict();

export default async function telemetryRoutes(app: FastifyInstance) {
  app.post(
    "/telemetry/page",
    {
      schema: {
        summary: "Report page-load timings",
        description:
          "Real-user monitoring beacon sent by the web client after load. " +
          "Unauthenticated so public pages are measured too; the path is stored " +
          "as a route pattern, never the URL.",
        zodBody: beaconSchema,
      },
    },
    async (request, reply) => {
      if (
        await tooManyRequests(request, reply, {
          bucket: "telemetry-page",
          windowMs: MINUTE_MS,
          max: env.RATE_LIMIT_PUBLIC_PER_MINUTE,
        })
      )
        return;

      const parsed = beaconSchema.safeParse(request.body);
      // A malformed beacon is not worth an error page: nothing the visitor did
      // depends on it, and a browser cannot fix its own timing API. Accept the
      // request, store nothing.
      if (!parsed.success) return reply.code(202).send({ ok: true });
      const body = parsed.data;

      await controlDb.insert(controlSchema.pageTimings).values({
        route: routePattern(body.path),
        // Present when a session cookie rode along, absent otherwise — this
        // route has no `requireUser`, so `request.userId` is genuinely optional
        // rather than guaranteed.
        userId: request.userId ?? null,
        // Stamped here, not accepted from the body. The client would have to
        // fetch /api/health to know it, and this endpoint takes no
        // caller-chosen strings it does not have to.
        release: process.env.GIT_SHA ?? SERVER_VERSION,
        ttfbMs: body.ttfbMs ?? null,
        dnsMs: body.dnsMs ?? null,
        responseMs: body.responseMs ?? null,
        domCompleteMs: body.domCompleteMs ?? null,
        loadCompleteMs: body.loadCompleteMs ?? null,
        effectiveType: body.effectiveType ?? null,
        downlinkMbps: body.downlinkMbps ?? null,
        rttMs: body.rttMs ?? null,
      });

      // 202 with no body: `sendBeacon` cannot read a response, and the page is
      // usually unloading by the time this lands.
      return reply.code(202).send({ ok: true });
    },
  );
}
