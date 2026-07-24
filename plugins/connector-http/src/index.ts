import { definePlugin, type ConnectorPlugin } from "@simitless/plugin-sdk";

/** Basic SSRF guard: block loopback, private and link-local hosts. */
export function isBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (["localhost", "127.0.0.1", "0.0.0.0", "::1", "[::1]"].includes(host)) return true;
  if (/^10\./.test(host)) return true;
  if (/^192\.168\./.test(host)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true;
  if (/^169\.254\./.test(host)) return true; // link-local (cloud metadata)
  if (host.endsWith(".internal") || host.endsWith(".local")) return true;
  return false;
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
  async fetchRows(config) {
    const rawUrl = String(config.url ?? "").trim();
    if (!rawUrl) throw new Error("a source URL is required");
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      throw new Error("invalid URL");
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:")
      throw new Error("only http(s) URLs are allowed");
    if (isBlockedHost(parsed.hostname))
      throw new Error("private, loopback and link-local hosts are not allowed");

    const response = await fetch(rawUrl, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error(`the source returned HTTP ${response.status}`);
    const json = (await response.json()) as unknown;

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

export default definePlugin({
  name: "@simitless/connector-http",
  version: "0.1.0",
  connectors: [httpJson],
});
