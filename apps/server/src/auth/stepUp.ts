import { fromNodeHeaders } from "better-auth/node";
import { and, eq } from "drizzle-orm";
import { controlSchema } from "@simitless/core";
import { env } from "../config";
import { controlDb } from "../db/control";
import { stepUpFresh, type StepUpMethod, stepUpMethods } from "../modules/stepUp";
import { auth, OIDC_PROVIDER_ID } from "./auth";
import { configuredOidcProvider } from "./oidcProvider";
import { sessionIsGone } from "./sessionGone";
import type { FastifyReply, FastifyRequest } from "fastify";

/**
 * B57 — the step-up gate, and the two things it deliberately does not do.
 *
 * It does not apply to API tokens. A token is a credential somebody created
 * on purpose, can scope read-only and can revoke in one click; a script
 * cannot answer a prompt, so demanding one would not raise the bar, it would
 * end automated exports. The defence for a leaked token is its scope and its
 * revocation, which M38 already built.
 *
 * It does not apply to an account with nothing to prove with — a guest, or an
 * account that only ever arrives through an identity provider. See
 * `stepUpMethods` for why refusing them instead would be worse.
 */

/** What the account can offer, and whether it has offered it recently. */
export interface StepUpState {
  methods: StepUpMethod[];
  fresh: boolean;
  ttlMinutes: number;
}

async function hasCredentialPassword(userId: string): Promise<boolean> {
  const [row] = await controlDb
    .select({ password: controlSchema.accounts.password })
    .from(controlSchema.accounts)
    .where(
      and(
        eq(controlSchema.accounts.userId, userId),
        eq(controlSchema.accounts.providerId, "credential"),
      ),
    )
    .limit(1);
  return Boolean(row?.password);
}

/**
 * B61 — can this account be sent back to the deployment's IdP?
 *
 * Two conditions, and both matter. The deployment has to have an IdP at all,
 * and this account has to actually sign in through it: offering the button to
 * somebody with no linked identity would send them to a login page that
 * cannot possibly end in their account.
 */
async function hasSsoIdentity(userId: string): Promise<boolean> {
  if (!configuredOidcProvider(env as unknown as Record<string, string | undefined>)) return false;
  const [row] = await controlDb
    .select({ id: controlSchema.accounts.id })
    .from(controlSchema.accounts)
    .where(
      and(
        eq(controlSchema.accounts.userId, userId),
        eq(controlSchema.accounts.providerId, OIDC_PROVIDER_ID),
      ),
    )
    .limit(1);
  return Boolean(row);
}

export async function stepUpStateFor(userId: string, sessionToken: string): Promise<StepUpState> {
  const ttlMinutes = env.STEP_UP_TTL_MINUTES;
  const [user] = await controlDb
    .select({ twoFactorEnabled: controlSchema.users.twoFactorEnabled })
    .from(controlSchema.users)
    .where(eq(controlSchema.users.id, userId))
    .limit(1);
  const methods = stepUpMethods({
    twoFactorEnabled: user?.twoFactorEnabled,
    hasPassword: await hasCredentialPassword(userId),
    ssoLinked: await hasSsoIdentity(userId),
  });
  if (ttlMinutes <= 0 || methods.length === 0) {
    return { methods, fresh: true, ttlMinutes };
  }
  const [row] = await controlDb
    .select({ verifiedAt: controlSchema.stepUpVerifications.verifiedAt })
    .from(controlSchema.stepUpVerifications)
    .where(eq(controlSchema.stepUpVerifications.sessionToken, sessionToken))
    .limit(1);
  return { methods, fresh: stepUpFresh(row?.verifiedAt, new Date(), ttlMinutes), ttlMinutes };
}

/**
 * Record a fresh proof for this session, replacing whatever it had.
 *
 * False when the session ended while the proof was being checked (B149):
 * the row points at its session, and there is none to point at. The caller
 * has nobody left to answer as.
 */
export async function recordStepUp(userId: string, sessionToken: string): Promise<boolean> {
  try {
    await controlDb
      .insert(controlSchema.stepUpVerifications)
      .values({ sessionToken, userId, verifiedAt: new Date() })
      .onConflictDoUpdate({
        target: controlSchema.stepUpVerifications.sessionToken,
        set: { userId, verifiedAt: new Date() },
      });
    return true;
  } catch (error) {
    if (sessionIsGone(error)) return false;
    throw error;
  }
}

/**
 * Verify a proof. Returns the reason on failure rather than throwing, because
 * every failure here is a 4xx the caller phrases for a person.
 *
 * A recovery code is deliberately not accepted. Those exist to get back INTO
 * an account that has lost its factor, and spending one to re-confirm a
 * session you already hold trades a scarce last resort for a routine
 * convenience — the password is right there and is not consumed.
 */
export async function verifyStepUp(
  request: FastifyRequest,
  userId: string,
  proof: { password?: string; code?: string },
): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (proof.code) {
    try {
      // With a live session this endpoint is a pure check: it verifies the
      // code against the enrolment and hands back the session that was
      // already there — no new session, no cookie rewritten.
      await auth.api.verifyTOTP({
        body: { code: proof.code },
        headers: fromNodeHeaders(request.headers),
      });
      return { ok: true };
    } catch {
      return { ok: false, reason: "that code was not accepted" };
    }
  }
  if (proof.password) {
    const [row] = await controlDb
      .select({ password: controlSchema.accounts.password })
      .from(controlSchema.accounts)
      .where(
        and(
          eq(controlSchema.accounts.userId, userId),
          eq(controlSchema.accounts.providerId, "credential"),
        ),
      )
      .limit(1);
    if (!row?.password) return { ok: false, reason: "this account has no password" };
    const ctx = await auth.$context;
    const valid = await ctx.password.verify({ password: proof.password, hash: row.password });
    return valid ? { ok: true } : { ok: false, reason: "that password was not accepted" };
  }
  return { ok: false, reason: "a password or a code is required" };
}

/**
 * preHandler for the routes that hand over data in bulk.
 *
 * 403 with a machine-readable `stepUp` block rather than a bare refusal: the
 * browser has to know it should ask, and which of the two things to ask for,
 * without a second round trip to find out.
 */
export async function requireStepUp(request: FastifyRequest, reply: FastifyReply) {
  if (request.viaApiToken) return;
  if (!request.userId || !request.sessionToken) return;
  const state = await stepUpStateFor(request.userId, request.sessionToken);
  if (state.fresh) return;
  return reply.code(403).send({
    error: "recent verification required",
    stepUp: { required: true, methods: state.methods, ttlMinutes: state.ttlMinutes },
  });
}
