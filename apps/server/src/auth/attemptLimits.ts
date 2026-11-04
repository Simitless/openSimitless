import { createHash } from "node:crypto";

/**
 * L1 — how many guesses a password, a second factor or a step-up proof gets.
 *
 * Better Auth has a limiter of its own, and it is the wrong shape for this: it
 * arms itself only in production, counts in one process's memory — so two
 * instances behind a balancer each grant the full allowance, and a restart
 * forgives everything — and keys by client address only. An address is not
 * the unit that matters for a password. A botnet guessing one account's
 * password from a thousand addresses is invisible to a per-address limit, and
 * a per-account limit alone lets one address sweep every account at a gentle
 * rate. So both: one bucket per address, one per account, in the shared store
 * (`modules/rateLimit.ts`, Redis when `REDIS_URL` is set).
 *
 * Every attempt counts, not only failures. Counting failures needs the
 * response, and the numbers are generous enough that nobody signing in
 * normally meets them — the defaults are sized for an office behind one NAT,
 * not for a single person.
 */

/** One fixed window for all of them: long enough to matter, short enough to forgive. */
export const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;

export interface AttemptBucket {
  key: string;
  max: number;
}

export interface AttemptLimits {
  perIp: number;
  perAccount: number;
}

const hash = (value: string): string =>
  createHash("sha256").update(value).digest("hex").slice(0, 32);

/**
 * The pending sign-in a second-factor attempt belongs to.
 *
 * The account is not named in a TOTP request — Better Auth identifies it by
 * the short-lived `two_factor` cookie the password step set, or by the session
 * when the factor is being confirmed from inside the app. Either cookie is
 * stable for the attempts that matter, and hashed so a token never becomes a
 * Redis key. Getting a fresh cookie means passing the password step again,
 * which has its own per-account bucket, so the two limits compose.
 */
function pendingSignInOf(cookie: string | undefined): string | undefined {
  const match = /(?:^|;\s*)(?:__Secure-)?better-auth\.(?:two_factor|session_token)=([^;]+)/.exec(
    cookie ?? "",
  );
  return match?.[1] ? hash(match[1]) : undefined;
}

/** A bucket with `max <= 0` is off — the env convention across the platform. */
const armed = (buckets: (AttemptBucket | undefined)[]): AttemptBucket[] =>
  buckets.filter((bucket): bucket is AttemptBucket => bucket !== undefined && bucket.max > 0);

/**
 * The buckets an `/api/auth/*` request draws from, or none when it is not a
 * credential check. Paths are matched exactly: `get-session` fires on every
 * page load and must never be counted.
 */
export function authAttemptBuckets(
  request: { path: string; ip: string; body: unknown; cookie: string | undefined },
  limits: AttemptLimits,
): AttemptBucket[] {
  const path = request.path.replace(/^\/api\/auth/, "");
  if (path === "/sign-in/email") {
    const raw = (request.body as { email?: unknown } | null | undefined)?.email;
    const email = typeof raw === "string" ? raw.trim().toLowerCase() : "";
    return armed([
      { key: `signin-ip:${request.ip}`, max: limits.perIp },
      email ? { key: `signin-account:${hash(email)}`, max: limits.perAccount } : undefined,
    ]);
  }
  if (
    path === "/two-factor/verify-totp" ||
    path === "/two-factor/verify-backup-code" ||
    path === "/two-factor/verify-otp"
  ) {
    const pending = pendingSignInOf(request.cookie);
    return armed([
      { key: `second-factor-ip:${request.ip}`, max: limits.perIp },
      pending ? { key: `second-factor-account:${pending}`, max: limits.perAccount } : undefined,
    ]);
  }
  return [];
}

/**
 * `/me/step-up` — a password or a code offered from inside a session, which is
 * exactly the oracle a stolen session cookie would use to learn the password.
 */
export function stepUpAttemptBuckets(
  request: { ip: string; userId: string },
  limits: AttemptLimits,
): AttemptBucket[] {
  return armed([
    { key: `step-up-ip:${request.ip}`, max: limits.perIp },
    { key: `step-up-account:${request.userId}`, max: limits.perAccount },
  ]);
}
