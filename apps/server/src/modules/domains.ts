import { randomBytes } from "node:crypto";
import { resolveTxt } from "node:dns/promises";
import { and, asc, eq, isNotNull } from "drizzle-orm";
import { Cron } from "croner";
import { assertPublicHost, safeFetch } from "@simitless/connector-http";
import { checkDomainReach, reachColumns } from "./domainReach";
import { controlSchema } from "@simitless/core";
import { env } from "../config";
import { controlDb } from "../db/control";
import { runExclusive } from "./jobLock";

/** The well-known path a domain owner serves to prove control over HTTP. */
export const CHALLENGE_PATH = "/.well-known/simitless-domain-challenge";
/** The DNS TXT record name (prefixed onto the domain) for the DNS method. */
export const CHALLENGE_TXT_PREFIX = "_simitless-challenge";

const HOSTNAME_RE = /^(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))+$/;

/** Normalise + validate a user-supplied hostname. Returns null if invalid. */
export function normaliseDomain(input: string): string | null {
  let host = input.trim().toLowerCase();
  // Tolerate a pasted URL.
  host = host
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/:\d+$/, "");
  if (host.length > 253 || !HOSTNAME_RE.test(host)) return null;
  // Never accept loopback / obviously-internal names — a custom domain must be
  // a real public host, and this avoids the verifier hitting internal hosts.
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".internal") ||
    host.endsWith(".local")
  ) {
    return null;
  }
  return host;
}

/**
 * B117 — why a workspace may not claim one more domain, or null when it may.
 *
 * `held` counts every domain the workspace has claimed, proved or not: an
 * unproved claim is one name away from a certificate order too, and a limit
 * that only counted proved ones could be walked past by never proving any.
 * Zero is no limit, as in all the platform's quotas.
 *
 * The sentence says both numbers, because the person reading it is deciding
 * between removing a domain and asking for more.
 */
export function domainLimitError(held: number, limit: number): string | null {
  if (limit <= 0 || held < limit) return null;
  return `this workspace has ${held} custom domain${held === 1 ? "" : "s"}, and its limit is ${limit}; remove one, or ask for the limit to be raised`;
}

export function newVerificationToken(): string {
  return `simitless-verify-${randomBytes(16).toString("hex")}`;
}

export type VerifyResult =
  | { ok: true; method: "http" | "dns" }
  | { ok: false; method: null; detail: string };

/**
 * Verify domain ownership by either method:
 *  - HTTP: `http://<domain>/.well-known/simitless-domain-challenge` returns the token.
 *  - DNS:  a TXT record at `_simitless-challenge.<domain>` contains the token.
 * HTTP is checked first (instant, locally testable); DNS is the fallback.
 */
export async function verifyDomainOwnership(
  domain: string,
  token: string,
  opts: { allowLocal?: boolean } = {},
): Promise<VerifyResult> {
  const errors: string[] = [];

  // HTTP well-known file. Resolve the host first and refuse private/loopback
  // targets (incl. a public name that resolves to a private IP) so the verifier
  // can't be turned into an internal probe — that pre-check is what gives the
  // "skipped" message. The fetch itself is `safeFetch`, which checks the
  // address again at connect time (a rebinding resolver can answer the
  // pre-check and the connection differently); `maxRedirects: 0` refuses
  // redirect-based SSRF as `redirect: "error"` did.
  let httpAllowed = opts.allowLocal === true;
  if (!httpAllowed) {
    try {
      await assertPublicHost(domain);
      httpAllowed = true;
    } catch (error) {
      errors.push(
        `HTTP challenge skipped: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  if (httpAllowed) {
    try {
      const response = await safeFetch(`http://${domain}${CHALLENGE_PATH}`, {
        maxRedirects: 0,
        timeoutMs: 8000,
        maxBytes: 64 * 1024,
        headers: { accept: "text/plain" },
        allowPrivate: opts.allowLocal === true,
      });
      if (response.ok) {
        const body = response.text.trim();
        if (body === token) return { ok: true, method: "http" };
        errors.push("HTTP challenge file did not match the token");
      } else {
        errors.push(`HTTP challenge returned ${response.status}`);
      }
    } catch (error) {
      errors.push(`HTTP challenge failed: ${error instanceof Error ? error.message : error}`);
    }
  }

  // DNS TXT record.
  try {
    const records = await resolveTxt(`${CHALLENGE_TXT_PREFIX}.${domain}`);
    const flat = records.map((chunks) => chunks.join("")).map((value) => value.trim());
    if (flat.includes(token)) return { ok: true, method: "dns" };
    errors.push("DNS TXT record did not contain the token");
  } catch (error) {
    errors.push(`DNS lookup failed: ${error instanceof Error ? error.message : error}`);
  }

  return { ok: false, method: null, detail: errors.join("; ") };
}

const { customDomains } = controlSchema;
const DAY_MS = 86_400_000;

/** How long a domain has been failing its challenge, in whole days. */
export function failingDays(failedAt: Date | null, now: number): number {
  if (!failedAt) return 0;
  return Math.floor((now - failedAt.getTime()) / DAY_MS);
}

/**
 * Should a domain that is currently failing lose its verified state?
 * `graceDays <= 0` keeps it verified indefinitely (the failure is still
 * recorded, so the owner can see it) — an explicit opt-out for operators who
 * would rather a DNS outage never take a customer's domain down.
 */
export function shouldExpire(failedAt: Date | null, now: number, graceDays: number): boolean {
  if (!failedAt || graceDays <= 0) return false;
  return failingDays(failedAt, now) >= graceDays;
}

/** One reach check a second: 60 a minute against a default limit of 120. */
const REACH_INTERVAL_MS = 1000;

/** Resolves no sooner than `intervalMs` after the previous call resolved. */
export function pacer(
  intervalMs: number,
  clock: () => number = Date.now,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((done) => setTimeout(done, ms)),
): () => Promise<void> {
  let last = Number.NEGATIVE_INFINITY;
  return async () => {
    const wait = last + intervalMs - clock();
    if (wait > 0) await sleep(wait);
    last = clock();
  };
}

export interface RecheckSummary {
  checked: number;
  ok: number;
  failing: number;
  expired: number;
}

/**
 * Re-challenge every verified domain and expire the ones that have been
 * failing past the grace window.
 *
 * The threat this closes: a hostname verified once stays trusted forever. Let
 * the registration lapse, and whoever registers the name next points it here
 * and inherits a live app plus — because the public resolver doubles as the
 * on-demand-TLS `ask` endpoint — a valid certificate for it. Re-verification
 * catches that, and the challenge token is per-domain and stored, so control
 * of the DNS alone is not enough to forge a pass.
 */
export async function runDomainRecheck(now = Date.now()): Promise<RecheckSummary> {
  const rows = await controlDb
    .select()
    .from(customDomains)
    .where(isNotNull(customDomains.verifiedAt))
    .orderBy(asc(customDomains.lastCheckedAt));

  const summary: RecheckSummary = { checked: 0, ok: 0, failing: 0, expired: 0 };
  // Every reach check is a request to this deployment's own public route,
  // all from one address: its own. Unpaced, a few hundred domains would walk
  // into the public rate limit and the tail of the list would be told "not
  // here" by a 429. Half the default limit, so an operator's tighter one has
  // room; at a thousand domains it adds ten minutes to a nightly job.
  const reachPace = pacer(REACH_INTERVAL_MS);
  for (const row of rows) {
    summary.checked++;
    const result = await verifyDomainOwnership(row.domain, row.verificationToken);
    if (result.ok) {
      summary.ok++;
      // B128 — still theirs; and still coming here? Recorded for the
      // settings screen and nothing else: it is not counted as failing and
      // cannot expire a domain. Not asked when the ownership check failed —
      // one thing wrong at a time is what the owner can act on.
      await reachPace();
      const reach = await checkDomainReach(row.domain);
      await controlDb
        .update(customDomains)
        .set({
          lastCheckedAt: new Date(now),
          verificationFailedAt: null,
          lastCheckError: null,
          ...reachColumns(reach, new Date(now)),
        })
        .where(eq(customDomains.id, row.id));
      continue;
    }

    const failedAt = row.verificationFailedAt ?? new Date(now);
    const expire = shouldExpire(failedAt, now, env.DOMAIN_RECHECK_GRACE_DAYS);
    if (expire) summary.expired++;
    else summary.failing++;
    await controlDb
      .update(customDomains)
      .set({
        lastCheckedAt: new Date(now),
        verificationFailedAt: failedAt,
        lastCheckError: result.detail.slice(0, 500),
        // Losing verifiedAt is what actually revokes trust: the public
        // resolver 404s, so the app stops serving on that host and the proxy
        // stops being told to issue certificates for it.
        ...(expire ? { verifiedAt: null } : {}),
      })
      .where(eq(customDomains.id, row.id));
  }
  return summary;
}

let job: Cron | null = null;

/** Arm the daily re-verification sweep (02:15, clear of the backup window). */
export function startDomainRecheck(): void {
  if (job) return;
  job = new Cron("15 2 * * *", async () => {
    try {
      const run = await runExclusive("domainRecheck", () => runDomainRecheck());
      if (!run.ran) return;
      const { checked, ok, failing, expired } = run.value;
      console.log(
        `[domains] rechecked ${checked}: ${ok} ok, ${failing} failing, ${expired} expired`,
      );
    } catch (error) {
      console.error("[domains] recheck failed:", error);
    }
  });
}

export function stopDomainRecheck(): void {
  job?.stop();
  job = null;
}

/**
 * Hostnames currently allowed to carry a session, newest verification first.
 * Used to derive the trusted origins — an expired or deleted domain drops out
 * on the next refresh.
 */
export async function verifiedDomains(): Promise<string[]> {
  const rows = await controlDb
    .select({ domain: customDomains.domain })
    .from(customDomains)
    .where(isNotNull(customDomains.verifiedAt));
  return rows.map((row) => row.domain);
}

/** Is this hostname a verified custom domain of this app? */
export async function isVerifiedDomainOf(
  domain: string,
  workspaceId: string,
  appId: string,
): Promise<boolean> {
  const [row] = await controlDb
    .select({ id: customDomains.id })
    .from(customDomains)
    .where(
      and(
        eq(customDomains.domain, domain),
        eq(customDomains.workspaceId, workspaceId),
        eq(customDomains.appId, appId),
        isNotNull(customDomains.verifiedAt),
      ),
    )
    .limit(1);
  return Boolean(row);
}
