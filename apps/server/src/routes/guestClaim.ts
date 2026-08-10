import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { currentUserId, requireUser } from "../auth/session";
import { env } from "../config";
import { logAction } from "../modules/audit";
import {
  CLAIM_TTL_HOURS,
  claimRefusalMessage,
  mintGuestClaim,
  readGuestClaim,
  redeemGuestClaim,
} from "../modules/guestClaim";
import { HOUR_MS, tooManyRequests } from "../modules/rateLimit";

const tokenSchema = z.object({ token: z.string().min(20).max(200) });

/** Enough for a retry and a mistake, not enough to farm links. */
const CLAIMS_PER_HOUR = 10;

export default async function guestClaimRoutes(app: FastifyInstance) {
  /**
   * Mint a hand-over link for the caller's guest account (B38).
   *
   * The route an agent calls after building. Refused for a real account —
   * this is a hand-over of a throwaway, and letting a real account mint one
   * would turn any leaked API token into an account-takeover primitive.
   */
  app.post(
    "/me/claim-link",
    {
      preHandler: requireUser,
      schema: {
        summary: "Mint a one-time link handing this guest account's work to a real account",
        description:
          "Guest (anonymous) accounts only. The link does NOT sign anybody in: redeeming " +
          `moves the guest's workspaces to whoever redeems it, after they sign in as ` +
          `themselves. Valid for ${CLAIM_TTL_HOURS} hours, single use.`,
      },
    },
    async (request, reply) => {
      const userId = currentUserId(request);
      const limited = await tooManyRequests(request, reply, {
        bucket: `claim-link:${userId}`,
        windowMs: HOUR_MS,
        max: CLAIMS_PER_HOUR,
      });
      if (limited) return reply;

      const token = await mintGuestClaim(userId);
      if (!token)
        return reply.code(403).send({
          error:
            "only a guest account can be handed over — this account already belongs to somebody",
        });

      logAction({ userId, workspaceId: null, kind: "guest.claimLinkMinted" });
      return reply.code(201).send({
        url: `${env.WEB_URL}/claim/${token}`,
        expiresInHours: CLAIM_TTL_HOURS,
      });
    },
  );

  /**
   * What a link would hand over — read by the page before anybody signs in, so
   * a person can see what they are accepting rather than accepting to find out.
   *
   * Public on purpose: the token IS the grant, and requiring a session to read
   * it would mean signing up before knowing whether the link is even live.
   * It answers with workspace names and nothing else — no record data, no word
   * about who made it.
   */
  app.get("/claim/:token", async (request, reply) => {
    const { token } = request.params as { token: string };
    const read = await readGuestClaim(token);
    if ("refusal" in read)
      return reply.code(404).send({
        error: claimRefusalMessage(read.refusal),
        refusal: read.refusal,
      });
    return { workspaces: read.offer.workspaces };
  });

  /**
   * Take it. Requires a session, which is the point: the work moves onto
   * whoever is signed in, so they must be somebody first. The web page sends
   * them through the ordinary sign-up or sign-in and posts this afterwards.
   */
  app.post("/claim/:token", { preHandler: requireUser }, async (request, reply) => {
    const { token } = tokenSchema.parse(request.params);
    const userId = currentUserId(request);
    const result = await redeemGuestClaim(token, userId);
    if ("refusal" in result)
      return reply.code(400).send({
        error: claimRefusalMessage(result.refusal),
        refusal: result.refusal,
      });

    logAction({
      userId,
      workspaceId: null,
      kind: "guest.claimed",
      detail: { workspaces: result.workspaces.map((workspace) => workspace.id) },
    });
    return { workspaces: result.workspaces };
  });
}
