import { randomBytes } from "node:crypto";
import { resolveTxt } from "node:dns/promises";
import { assertPublicHost } from "@simitless/connector-http";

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
  // can't be turned into an internal probe; `redirect: "error"` additionally
  // blocks redirect-based SSRF.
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
      const response = await fetch(`http://${domain}${CHALLENGE_PATH}`, {
        redirect: "error",
        signal: AbortSignal.timeout(8000),
        headers: { accept: "text/plain" },
      });
      if (response.ok) {
        const body = (await response.text()).trim();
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
