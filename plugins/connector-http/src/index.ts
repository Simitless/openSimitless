import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { type ConnectorPlugin, definePlugin } from "@simitless/plugin-sdk";
import Papa from "papaparse";
import { BlockedDestinationError, isBlockedHostname, isBlockedIp, safeFetch } from "./guard";

// The guard itself lives in ./guard.ts; these are re-exported so the server
// (workflow webhooks, enrichment, the AI client, custom-domain checks) and
// the other connector plugins share one definition of "public".
export {
  BlockedDestinationError,
  isBlockedHostname,
  isBlockedIp,
  resolvePublicAddress,
  safeFetch,
  type SafeFetchInit,
  type SafeResponse,
} from "./guard";

/**
 * Resolve `hostname` and assert every address it maps to is public. An IP
 * literal is checked directly; a name is resolved (all A/AAAA records).
 *
 * This is a *pre-flight* check — for a clear error when a URL is saved, or
 * before doing work that would be wasted. It cannot stop DNS rebinding on its
 * own: whatever connects afterwards resolves again. Anything that actually
 * connects goes through `safeFetch` (or `resolvePublicAddress`, for SMTP),
 * which checks the address the socket uses.
 */
export async function assertPublicHost(hostname: string): Promise<void> {
  if (isIP(hostname)) {
    if (isBlockedIp(hostname))
      throw new BlockedDestinationError("destination address is not allowed");
    return;
  }
  if (isBlockedHostname(hostname))
    throw new BlockedDestinationError("destination host is not allowed");
  let addresses: { address: string }[];
  try {
    addresses = await lookup(hostname, { all: true });
  } catch {
    throw new Error("could not resolve the source host");
  }
  if (addresses.length === 0) throw new Error("could not resolve the source host");
  for (const { address } of addresses) {
    if (isBlockedIp(address))
      throw new BlockedDestinationError("destination resolves to a private address");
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
    throw new BlockedDestinationError("only http(s) URLs are allowed");
  // WHATWG keeps the brackets on an IPv6 host; `isIP` does not accept them.
  await assertPublicHost(parsed.hostname.replace(/^\[|\]$/g, ""));
  return parsed;
}

/**
 * Fetch text from a URL through `safeFetch`: public destinations only, checked
 * at connect time on every hop, redirects followed by hand up to a small cap,
 * the body read with a hard size limit.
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
  const response = await safeFetch(rawUrl, {
    method: init.method ?? "GET",
    body: init.body,
    headers: { accept: "application/json", ...headers },
  });
  if (!response.ok) throw new Error(`the source returned HTTP ${response.status}`);
  return response.text;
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
