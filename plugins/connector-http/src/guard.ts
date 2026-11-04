import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import http from "node:http";
import https from "node:https";
import { isIP, type LookupFunction } from "node:net";
import { pipeline, type Readable, type Transform } from "node:stream";
import zlib from "node:zlib";

/**
 * The outbound guard every tenant-directed request goes through: which
 * addresses are off-limits, and a fetch that enforces it at the moment the
 * socket connects rather than a moment before.
 *
 * ## Why connect time, and why not `fetch`
 *
 * The first guard resolved the name, checked the answers, and then called
 * `fetch` — which resolved the name *again*. A resolver the attacker controls
 * answers the first question with a public address and the second with
 * 169.254.169.254 (DNS rebinding, TTL 0), and the check passes for an address
 * that is never connected to. The only fix is to check the address the socket
 * actually uses, which means owning the `lookup` step of the connection.
 *
 * Node's global `fetch` is undici, and undici's `Agent({ connect: { lookup } })`
 * is the natural place for that — but undici is not importable here without
 * adding it as a dependency (Node bundles its own copy privately). `http.request`
 * takes a `lookup` option directly and has no such problem, so the guarded
 * client below is a small `http`/`https` wrapper. What it gives up relative to
 * `fetch` — HTTP/2, connection pooling across calls — does not matter at the
 * volume tenant webhooks, connectors and BYO AI endpoints run at.
 */

const DEFAULT_MAX_REDIRECTS = 5;
const DEFAULT_MAX_BYTES = 10 * 1024 * 1024; // 10 MB — bound the buffered response
const DEFAULT_TIMEOUT_MS = 15_000;

/**
 * A request the guard refused. Distinct from an ordinary network failure so a
 * caller can report "refused" (a configuration the tenant has to change)
 * rather than "failed" (something that may work next time) — the workflow
 * webhook log makes exactly that distinction.
 */
export class BlockedDestinationError extends Error {
  override name = "BlockedDestinationError";
}

// ---- address ranges --------------------------------------------------------

/** [network, prefix length] pairs, network as a 32-bit unsigned integer. */
const BLOCKED_V4: readonly [number, number][] = [
  [v4("0.0.0.0"), 8], // "this network" — 0.0.0.0 reaches the local host on Linux
  [v4("10.0.0.0"), 8], // private
  [v4("100.64.0.0"), 10], // carrier-grade NAT, also some clouds' internal ranges
  [v4("127.0.0.0"), 8], // loopback
  [v4("169.254.0.0"), 16], // link-local, including cloud metadata 169.254.169.254
  [v4("172.16.0.0"), 12], // private
  [v4("192.0.0.0"), 24], // IETF protocol assignments (incl. DS-Lite 192.0.0.0/29)
  [v4("192.168.0.0"), 16], // private
  [v4("198.18.0.0"), 15], // benchmarking — used as internal space in practice
  [v4("224.0.0.0"), 4], // multicast
  [v4("240.0.0.0"), 4], // reserved, and 255.255.255.255 broadcast
];

function v4(dotted: string): number {
  const octets = parseIpv4(dotted);
  if (!octets) throw new Error(`bad IPv4 constant ${dotted}`);
  return octetsToInt(octets);
}

function octetsToInt(octets: readonly number[]): number {
  return (
    (((octets[0] ?? 0) << 24) |
      ((octets[1] ?? 0) << 16) |
      ((octets[2] ?? 0) << 8) |
      (octets[3] ?? 0)) >>>
    0
  );
}

function parseIpv4(ip: string): number[] | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  const octets = parts.map((part) => (/^\d{1,3}$/.test(part) ? Number(part) : Number.NaN));
  if (octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return octets;
}

function isBlockedV4Int(address: number): boolean {
  for (const [network, prefix] of BLOCKED_V4) {
    const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
    if ((address & mask) >>> 0 === network) return true;
  }
  return false;
}

/**
 * Eight 16-bit groups, or null. Assumes `isIP` already accepted the string, so
 * this only has to undo the notation (`::` compression, a dotted-quad tail, a
 * `%zone` suffix), not validate it from scratch — though it still refuses
 * anything it cannot read, and the caller treats that as blocked.
 */
function parseIpv6(raw: string): number[] | null {
  let ip = raw;
  const zone = ip.indexOf("%");
  if (zone !== -1) ip = ip.slice(0, zone);
  const lastColon = ip.lastIndexOf(":");
  const tail = ip.slice(lastColon + 1);
  if (tail.includes(".")) {
    const octets = parseIpv4(tail);
    if (!octets) return null;
    const high = (((octets[0] ?? 0) << 8) | (octets[1] ?? 0)).toString(16);
    const low = (((octets[2] ?? 0) << 8) | (octets[3] ?? 0)).toString(16);
    ip = `${ip.slice(0, lastColon + 1)}${high}:${low}`;
  }
  const halves = ip.split("::");
  if (halves.length > 2) return null;
  const groups = (part: string) =>
    part === ""
      ? []
      : part
          .split(":")
          .map((group) =>
            /^[0-9a-f]{1,4}$/i.test(group) ? Number.parseInt(group, 16) : Number.NaN,
          );
  const head = groups(halves[0] ?? "");
  const rest = halves.length === 2 ? groups(halves[1] ?? "") : [];
  if ([...head, ...rest].some(Number.isNaN)) return null;
  if (halves.length === 1) return head.length === 8 ? head : null;
  const fill = 8 - head.length - rest.length;
  if (fill < 1) return null;
  return [...head, ...new Array<number>(fill).fill(0), ...rest];
}

function isBlockedV6(groups: readonly number[]): boolean {
  const [g0 = 0, g1 = 0, g2 = 0, g3 = 0, g4 = 0, g5 = 0, g6 = 0, g7 = 0] = groups;
  const embeddedTail = () => isBlockedV4Int(((g6 << 16) | g7) >>> 0);
  const zeroTo = (end: number) => groups.slice(0, end).every((group) => group === 0);

  // Forms that carry an IPv4 address the kernel will actually connect to:
  // judge them by that address, or ::ffff:127.0.0.1 is a way round the v4
  // list. NAT64 (64:ff9b::/96) is checked rather than refused outright because
  // on a v6-only host with DNS64 it is how *every* public v4 site arrives.
  if (zeroTo(5) && g5 === 0xffff) return embeddedTail(); // ::ffff:0:0/96 mapped
  if (zeroTo(4) && g4 === 0xffff && g5 === 0) return embeddedTail(); // ::ffff:0:0:0/96 translated
  if (g0 === 0x64 && g1 === 0xff9b && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0)
    return embeddedTail(); // 64:ff9b::/96 NAT64
  if (g0 === 0x64 && g1 === 0xff9b && g2 === 1) return true; // 64:ff9b:1::/48 local NAT64

  // Everything outside 2000::/3 — the only block allocated as global unicast —
  // is special-purpose: ::/96 (unspecified, loopback, v4-compatible), 100::/64
  // discard, fc00::/7 unique-local, fe80::/10 link-local, fec0::/10 site-local,
  // ff00::/8 multicast. A default-deny here is shorter and cannot miss one.
  if ((g0 & 0xe000) !== 0x2000) return true;

  // Tunnels inside 2000::/3 that deliver to an IPv4 endpoint.
  if (g0 === 0x2001 && g1 === 0) return true; // 2001::/32 Teredo (endpoint obfuscated; refuse)
  if (g0 === 0x2002) return isBlockedV4Int(((g1 << 16) | g2) >>> 0); // 2002::/16 6to4
  return false;
}

/**
 * True when an IP literal (v4 or v6) is not a safe public destination:
 * loopback, private, link-local, unique-local, CGNAT, benchmarking,
 * multicast, reserved, or an IPv6 form that tunnels to one of those
 * (v4-mapped, NAT64, 6to4, Teredo). Anything that is not a parseable IP is
 * blocked too. Alternate IPv4 encodings (decimal/octal/hex) are normalised to
 * dotted-decimal by the WHATWG URL parser before a URL's host reaches here,
 * and `isIP` refuses them in any other context.
 */
export function isBlockedIp(ip: string): boolean {
  const kind = isIP(ip);
  if (kind === 4) {
    const octets = parseIpv4(ip);
    return octets === null || isBlockedV4Int(octetsToInt(octets));
  }
  if (kind === 6) {
    const groups = parseIpv6(ip.toLowerCase());
    return groups === null || isBlockedV6(groups);
  }
  return true;
}

/**
 * Names refused before any lookup. Not the guard — the address check is — but
 * these never resolve anywhere a tenant should reach, and refusing them by
 * name gives a clearer message than "resolves to a private address".
 */
export function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/\.$/, "");
  return (
    lower === "localhost" ||
    lower.endsWith(".localhost") ||
    lower.endsWith(".internal") ||
    lower.endsWith(".local")
  );
}

// ---- the connect-time lookup -----------------------------------------------

/** `dns.lookup(name, { all: true })`, injectable so tests can script answers. */
export type ResolveAll = (hostname: string, family: number) => Promise<LookupAddress[]>;

const systemResolveAll: ResolveAll = (hostname, family) =>
  new Promise((resolve, reject) => {
    dnsLookup(hostname, { all: true, family }, (error, addresses) =>
      error ? reject(error) : resolve(addresses),
    );
  });

export interface GuardPolicy {
  resolveAll?: ResolveAll;
  isBlocked?: (ip: string) => boolean;
}

/**
 * A `net` lookup function that resolves, refuses the connection if ANY answer
 * is blocked, and otherwise hands back exactly the answers it checked — so the
 * address the socket connects to is one this function has seen.
 *
 * "Any", not "the one we would use": with Happy Eyeballs (`autoSelectFamily`,
 * on by default since Node 20) the socket may try every answer in turn, and a
 * name that mixes a public and a private address is hostile by construction.
 */
export function guardedLookup(policy: GuardPolicy = {}): LookupFunction {
  const resolveAll = policy.resolveAll ?? systemResolveAll;
  const isBlocked = policy.isBlocked ?? isBlockedIp;
  return (hostname, options, callback) => {
    const done = callback as (
      error: NodeJS.ErrnoException | null,
      address: string | LookupAddress[],
      family?: number,
    ) => void;
    const family = typeof options === "object" && options ? Number(options.family ?? 0) || 0 : 0;
    const wantsAll = typeof options === "object" && options !== null && options.all === true;
    if (isBlockedHostname(hostname)) {
      done(new BlockedDestinationError("destination host is not allowed"), "");
      return;
    }
    resolveAll(hostname, family).then(
      (addresses) => {
        if (addresses.length === 0) {
          done(
            Object.assign(new Error("could not resolve the destination host"), {
              code: "ENOTFOUND",
            }),
            "",
          );
          return;
        }
        if (addresses.some(({ address }) => isBlocked(address))) {
          done(new BlockedDestinationError("destination resolves to a private address"), "");
          return;
        }
        const [first] = addresses;
        if (wantsAll) done(null, addresses);
        else done(null, first?.address ?? "", first?.family ?? 4);
      },
      () => {
        done(
          Object.assign(new Error("could not resolve the destination host"), { code: "ENOTFOUND" }),
          "",
        );
      },
    );
  };
}

// ---- the guarded client ----------------------------------------------------

export interface SafeFetchInit {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  /** For the whole exchange, redirects included. */
  timeoutMs?: number;
  maxBytes?: number;
  /** 0 makes any redirect an error — for a verifier that must not be bounced. */
  maxRedirects?: number;
  /** False when only the status matters (webhooks): the body is discarded unread. */
  readBody?: boolean;
  /**
   * Skip the address checks. For an OPERATOR's explicit opt-in only (a
   * single-tenant self-host pointing a workspace at its own Ollama) — never
   * for a value a tenant chose on their own. Redirects stay manual either way.
   */
  allowPrivate?: boolean;
}

export interface SafeResponse {
  status: number;
  ok: boolean;
  /** The URL that finally answered, after redirects. */
  url: string;
  headers: Headers;
  text: string;
}

/**
 * A `fetch`-shaped request with the SSRF guard enforced on every hop, at
 * connect time:
 *
 * - http(s) only; IP literals and reserved names are refused up front (a
 *   literal never goes through `lookup`, so this is the only check it gets);
 * - names are resolved once, by the socket, through `guardedLookup`;
 * - redirects are followed by hand, each hop re-checked the same way, with
 *   `headers` sent only to the original host (a redirect must not be able to
 *   carry an API key somewhere else) and 301/302/303 on a POST becoming a
 *   bodyless GET, as `fetch` does;
 * - the body is read with a byte cap, after decompression — the cap is about
 *   memory, and a gzip bomb is small on the wire.
 */
export function createSafeFetch(policy: GuardPolicy = {}) {
  const lookup = guardedLookup(policy);
  const isBlocked = policy.isBlocked ?? isBlockedIp;

  function checkUrl(url: URL, allowPrivate: boolean): void {
    if (url.protocol !== "http:" && url.protocol !== "https:")
      throw new BlockedDestinationError("only http(s) URLs are allowed");
    // `fetch` refuses these too; honouring them would mean deciding whether
    // a redirect may carry them to another host, and nobody needs that.
    // Checked per hop, since a Location header can carry them as well.
    if (url.username || url.password)
      throw new Error("URLs with embedded credentials are not supported");
    if (allowPrivate) return;
    const host = url.hostname.replace(/^\[|\]$/g, "");
    if (isIP(host)) {
      if (isBlocked(host)) throw new BlockedDestinationError("destination address is not allowed");
    } else if (isBlockedHostname(host)) {
      throw new BlockedDestinationError("destination host is not allowed");
    }
  }

  return async function safeFetch(
    rawUrl: string | URL,
    init: SafeFetchInit = {},
  ): Promise<SafeResponse> {
    let current: URL;
    try {
      current = new URL(rawUrl);
    } catch {
      throw new Error("invalid URL");
    }
    const allowPrivate = init.allowPrivate === true;
    const maxRedirects = init.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
    const timeoutMs = init.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const signal = AbortSignal.timeout(timeoutMs);
    const originalHost = current.hostname;
    let method = (init.method ?? "GET").toUpperCase();
    let body = init.body;

    for (let hop = 0; hop <= maxRedirects; hop += 1) {
      checkUrl(current, allowPrivate);
      const sameHost = current.hostname === originalHost;
      const headers: Record<string, string> = {
        "accept-encoding": "gzip, deflate, br",
        ...(sameHost ? init.headers : pickContentType(init.headers)),
      };
      if (body !== undefined) headers["content-length"] = String(Buffer.byteLength(body));
      let answer: RawAnswer;
      try {
        answer = await requestOnce(current, {
          method,
          headers,
          body,
          signal,
          lookup: allowPrivate ? undefined : lookup,
          maxBytes: init.maxBytes ?? DEFAULT_MAX_BYTES,
          readBody: init.readBody !== false,
        });
      } catch (error) {
        // An abort from the timeout surfaces as a generic AbortError; name it
        // so a caller can tell "too slow" from "unreachable" the way it could
        // with `fetch` and `AbortSignal.timeout`.
        if (signal.aborted)
          throw Object.assign(new Error(`no answer within ${timeoutMs / 1000}s`), {
            name: "TimeoutError",
          });
        throw error;
      }
      if (answer.status >= 300 && answer.status < 400 && answer.status !== 304) {
        const location = answer.headers.get("location");
        if (!location) throw new Error(`redirect with no location (HTTP ${answer.status})`);
        if (hop === maxRedirects) break;
        current = new URL(location, current);
        if (
          answer.status === 303 ||
          ((answer.status === 301 || answer.status === 302) && method === "POST")
        ) {
          method = "GET";
          body = undefined;
        }
        continue;
      }
      return {
        status: answer.status,
        ok: answer.status >= 200 && answer.status < 300,
        url: current.toString(),
        headers: answer.headers,
        text: answer.text,
      };
    }
    throw new Error(maxRedirects === 0 ? "redirects are not followed here" : "too many redirects");
  };
}

/**
 * The one header worth keeping across hosts: without it a 307'd JSON POST
 * arrives as text/plain. Everything else — authorization above all — stays
 * with the host it was written for.
 */
function pickContentType(headers: Record<string, string> | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers ?? {})) {
    if (name.toLowerCase() === "content-type" || name.toLowerCase() === "accept") out[name] = value;
  }
  return out;
}

interface RawAnswer {
  status: number;
  headers: Headers;
  text: string;
}

function requestOnce(
  url: URL,
  options: {
    method: string;
    headers: Record<string, string>;
    body: string | undefined;
    signal: AbortSignal;
    lookup: LookupFunction | undefined;
    maxBytes: number;
    readBody: boolean;
  },
): Promise<RawAnswer> {
  const client = url.protocol === "https:" ? https : http;
  return new Promise<RawAnswer>((resolve, reject) => {
    const request = client.request(
      {
        protocol: url.protocol,
        hostname: url.hostname.replace(/^\[|\]$/g, ""),
        port: url.port || undefined,
        path: `${url.pathname}${url.search}`,
        method: options.method,
        headers: options.headers,
        signal: options.signal,
        // A fresh agent per request: a pooled socket opened by some other,
        // unguarded caller must never be handed to a guarded one.
        agent: false,
        ...(options.lookup ? { lookup: options.lookup } : {}),
      },
      (response) => {
        const status = response.statusCode ?? 0;
        const headers = new Headers();
        try {
          for (const [name, value] of Object.entries(response.headers)) {
            if (value === undefined) continue;
            for (const item of Array.isArray(value) ? value : [value]) headers.append(name, item);
          }
        } catch (error) {
          // A header value `Headers` will not hold (a stray control byte from
          // a hostile server). Throwing here would escape the promise.
          response.destroy();
          reject(error);
          return;
        }
        const redirecting = status >= 300 && status < 400;
        if (!options.readBody || redirecting) {
          response.resume();
          resolve({ status, headers, text: "" });
          return;
        }
        readCapped(decoded(response, headers.get("content-encoding")), options.maxBytes).then(
          (text) => resolve({ status, headers, text }),
          reject,
        );
      },
    );
    request.on("error", reject);
    request.end(options.body);
  });
}

function decoded(stream: http.IncomingMessage, encoding: string | null): Readable {
  // `pipeline`, not `.pipe`: a socket error mid-body has to reach the reader
  // of the decompressed stream, or the read below waits forever.
  const through = (decompressor: Transform) => pipeline(stream, decompressor, () => {});
  switch ((encoding ?? "").trim().toLowerCase()) {
    case "gzip":
    case "x-gzip":
      return through(zlib.createGunzip());
    case "deflate":
      return through(zlib.createInflate());
    case "br":
      return through(zlib.createBrotliDecompress());
    default:
      return stream;
  }
}

async function readCapped(stream: Readable, maxBytes: number): Promise<string> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of stream) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
    total += buffer.byteLength;
    if (total > maxBytes) {
      stream.destroy();
      throw new Error(`the response exceeds ${Math.round(maxBytes / 1024 / 1024)} MB`);
    }
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
}

/** The production client: system DNS, the full blocked-range list. */
export const safeFetch = createSafeFetch();

/**
 * Resolve a host once and return one address to connect to, refusing if any
 * answer is blocked — for protocols that are not HTTP (SMTP) and so cannot use
 * `safeFetch`. Connecting to the returned literal, rather than handing the
 * name to a library that resolves again, is what closes the rebinding window.
 */
export async function resolvePublicAddress(
  hostname: string,
  policy: GuardPolicy = {},
): Promise<string> {
  const host = hostname.replace(/^\[|\]$/g, "");
  const isBlocked = policy.isBlocked ?? isBlockedIp;
  if (isIP(host)) {
    if (isBlocked(host)) throw new BlockedDestinationError("destination address is not allowed");
    return host;
  }
  if (isBlockedHostname(host)) throw new BlockedDestinationError("destination host is not allowed");
  let addresses: LookupAddress[];
  try {
    addresses = await (policy.resolveAll ?? systemResolveAll)(host, 0);
  } catch {
    throw new Error("could not resolve the destination host");
  }
  if (addresses.length === 0) throw new Error("could not resolve the destination host");
  if (addresses.some(({ address }) => isBlocked(address)))
    throw new BlockedDestinationError("destination resolves to a private address");
  return addresses[0]?.address ?? host;
}
