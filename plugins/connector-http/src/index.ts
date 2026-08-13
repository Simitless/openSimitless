import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { type ConnectorPlugin, definePlugin } from "@simitless/plugin-sdk";
import Papa from "papaparse";

const MAX_REDIRECTS = 5;
const MAX_BYTES = 10 * 1024 * 1024; // 10 MB — bound the buffered response
const TIMEOUT_MS = 15_000;

/**
 * True when an IP literal (v4 or v6) is loopback, private, link-local,
 * unique-local, unspecified, or a carrier-grade-NAT / reserved address — i.e.
 * not a safe public destination. Handles IPv4-mapped IPv6 (::ffff:a.b.c.d) by
 * unwrapping to the embedded v4. Alternate IPv4 encodings (decimal/octal/hex)
 * are already normalised to dotted-decimal by the WHATWG URL parser before we
 * see them, so a range check on the canonical form covers them.
 */
export function isBlockedIp(ip: string): boolean {
  const kind = isIP(ip);
  if (kind === 4) return isBlockedIpv4(ip);
  if (kind === 6) return isBlockedIpv6(ip.toLowerCase());
  return true; // not a parseable IP → refuse
}

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255))
    return true;
  const [a, b] = parts as [number, number, number, number];
  if (a === 0) return true; // 0.0.0.0/8 "this host"
  if (a === 10) return true; // private
  if (a === 127) return true; // loopback
  if (a === 169 && b === 254) return true; // link-local (cloud metadata 169.254.169.254)
  if (a === 172 && b >= 16 && b <= 31) return true; // private
  if (a === 192 && b === 168) return true; // private
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isBlockedIpv6(ip: string): boolean {
  if (ip === "::1" || ip === "::") return true; // loopback / unspecified
  // IPv4-mapped (::ffff:a.b.c.d): unwrap and check the embedded v4.
  const mapped = ip.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped?.[1]) return isBlockedIpv4(mapped[1]);
  const head = Number.parseInt(ip.split(":")[0] || "0", 16);
  if (Number.isNaN(head)) return true;
  if ((head & 0xfe00) === 0xfc00) return true; // fc00::/7 unique-local
  if ((head & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  return false;
}

/**
 * Resolve `hostname` and assert every address it maps to is public. An IP
 * literal is checked directly; a name is resolved (all A/AAAA records) so a
 * public-looking host that resolves to a private address — including DNS
 * rebinding — is rejected.
 */
export async function assertPublicHost(hostname: string): Promise<void> {
  if (isIP(hostname)) {
    if (isBlockedIp(hostname)) throw new Error("destination address is not allowed");
    return;
  }
  const lower = hostname.toLowerCase();
  if (
    lower === "localhost" ||
    lower.endsWith(".localhost") ||
    lower.endsWith(".internal") ||
    lower.endsWith(".local")
  )
    throw new Error("destination host is not allowed");
  let addresses: { address: string }[];
  try {
    addresses = await lookup(hostname, { all: true });
  } catch {
    throw new Error("could not resolve the source host");
  }
  if (addresses.length === 0) throw new Error("could not resolve the source host");
  for (const { address } of addresses) {
    if (isBlockedIp(address)) throw new Error("destination resolves to a private address");
  }
}

/** Assert a URL is http(s) and points at a public host; returns the parsed URL. */
export async function assertPublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("invalid URL");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:")
    throw new Error("only http(s) URLs are allowed");
  await assertPublicHost(parsed.hostname);
  return parsed;
}

/**
 * Fetch text from a URL with SSRF protection maintained across redirects: each
 * hop is re-validated (DNS re-resolved), redirects are followed manually up to
 * a small cap, and the body is read with a hard size limit.
 *
 * `headers` (auth for enrichment credentials, connector API tokens) are sent
 * ONLY to the ORIGINAL host: a redirect to another host gets the bare
 * request, so a compromised or misconfigured source cannot bounce the
 * request elsewhere and collect the key. Same-host redirects keep them
 * (login→canonical-path hops are common).
 *
 * `init.method`/`init.body` cover query-style APIs that page via POST
 * (Notion's database query endpoint) — defaults to a bare GET, unchanged
 * from every caller that predates this parameter.
 */
export async function safeFetchText(
  rawUrl: string,
  headers: Record<string, string> = {},
  init: { method?: string; body?: string } = {},
): Promise<string> {
  let current = await assertPublicUrl(rawUrl);
  const originalHost = current.hostname;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const sameHost = current.hostname === originalHost;
    const response = await fetch(current, {
      method: init.method ?? "GET",
      body: init.body,
      headers: { accept: "application/json", ...(sameHost ? headers : {}) },
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    // Manual redirect handling: re-validate the next hop before following it.
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new Error(`redirect with no location (HTTP ${response.status})`);
      current = await assertPublicUrl(new URL(location, current).toString());
      continue;
    }
    if (!response.ok) throw new Error(`the source returned HTTP ${response.status}`);
    if (!response.body) return "";
    // Read with a byte cap so a huge/streamed body can't exhaust memory.
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BYTES) {
        await reader.cancel();
        throw new Error(`the source response exceeds ${MAX_BYTES / 1024 / 1024} MB`);
      }
      chunks.push(value);
    }
    return Buffer.concat(chunks).toString("utf8");
  }
  throw new Error("too many redirects");
}

/** Read a dot-path (e.g. "data.items") out of a parsed JSON value. */
export function atPath(value: unknown, path: string): unknown {
  if (!path) return value;
  return path.split(".").reduce<unknown>((accumulator, key) => {
    if (accumulator && typeof accumulator === "object") {
      return (accumulator as Record<string, unknown>)[key];
    }
    return undefined;
  }, value);
}

const httpJson: ConnectorPlugin = {
  kind: "http-json",
  label: "HTTP JSON API",
  configFields: [
    { key: "url", label: "URL", kind: "url", required: true },
    {
      key: "arrayPath",
      label: "Array path",
      kind: "text",
      help: "dot path to the array, e.g. data.items — leave blank if the response IS the array",
    },
  ],
  async fetchRows(config) {
    const rawUrl = String(config.url ?? "").trim();
    if (!rawUrl) throw new Error("a source URL is required");

    const text = await safeFetchText(rawUrl);
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      throw new Error("the source did not return valid JSON");
    }

    const arrayPath = config.arrayPath ? String(config.arrayPath) : "";
    const rows = atPath(json, arrayPath);
    if (!Array.isArray(rows))
      throw new Error(
        arrayPath ? `no array found at "${arrayPath}"` : "the response is not a JSON array",
      );
    // Only object rows are usable; skip primitives/arrays.
    return rows.filter(
      (row): row is Record<string, unknown> =>
        Boolean(row) && typeof row === "object" && !Array.isArray(row),
    );
  },
};

/**
 * Parses CSV text into header-keyed rows. Pure — no fetch — so it is what a
 * unit test exercises directly (`fetchRows` itself needs the SSRF-guarded
 * network call `csvUrl` below makes, which a unit test cannot point at a
 * fixture: the guard refuses loopback addresses on principle, the same one
 * that keeps this connector from becoming a probe of the host's own network).
 */
export function parseCsvRows(text: string): Record<string, unknown>[] {
  const parsed = Papa.parse<Record<string, unknown>>(text, {
    header: true,
    skipEmptyLines: true,
  });
  return parsed.data.filter((row) => Boolean(row) && typeof row === "object");
}

const csvUrl: ConnectorPlugin = {
  kind: "csv-url",
  label: "CSV (URL)",
  configFields: [{ key: "url", label: "URL", kind: "url", required: true }],
  async fetchRows(config) {
    const rawUrl = String(config.url ?? "").trim();
    if (!rawUrl) throw new Error("a source URL is required");
    // Ask for CSV explicitly — safeFetchText otherwise sends an
    // application/json Accept header, which some CSV endpoints negotiate on.
    const text = await safeFetchText(rawUrl, { accept: "text/csv, text/plain, */*" });
    return parseCsvRows(text);
  },
};

export default definePlugin({
  name: "@simitless/connector-http",
  version: "0.1.0",
  connectors: [httpJson, csvUrl],
});
