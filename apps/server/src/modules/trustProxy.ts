import { BlockList, isIP } from "node:net";

/**
 * How to read `X-Forwarded-For`, from `TRUST_PROXY`: unset = trust nobody,
 * a number = that many proxy hops, `true` = the whole chain, anything else =
 * a comma-separated list of trusted addresses/CIDRs. Every per-IP limit
 * depends on this being right for the deployment (see modules/rateLimit).
 *
 * ## A hop count is not handed to Fastify as a number
 *
 * Fastify 5.12 stopped accepting a bare hop count (the advisory it fixed:
 * "X-Forwarded-* spoofing under trustProxy hop-count"). A count trusts the
 * last N entries whoever sent them, so a client that reaches the server
 * directly — past the proxy — can write its own `X-Forwarded-For` and pick
 * the address every limit keys on. The documented deployments put exactly
 * one hop in front (Caddy, on the same Docker network or host), so `1` stays
 * the right thing for an operator to write; what changes is what it means:
 * trust a hop only when the peer presenting it is on a private or loopback
 * address — where a same-host proxy lives, and where the public internet
 * cannot be. A deployment behind a proxy on a public address lists that
 * address instead, which was always the precise form.
 */

const PRIVATE_PEERS = new BlockList();
for (const [network, prefix] of [
  ["10.0.0.0", 8],
  ["172.16.0.0", 12],
  ["192.168.0.0", 16],
  ["127.0.0.0", 8],
  ["100.64.0.0", 10], // carrier-grade NAT: some platforms' internal load balancers
] as const)
  PRIVATE_PEERS.addSubnet(network, prefix, "ipv4");
for (const [network, prefix] of [
  ["::1", 128],
  ["fc00::", 7],
  ["fe80::", 10],
] as const)
  PRIVATE_PEERS.addSubnet(network, prefix, "ipv6");

/** Whether an address is one a same-host or same-network proxy would have. */
export function isPrivatePeer(address: string): boolean {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  const candidate = mapped?.[1] ?? address;
  const family = isIP(candidate);
  if (family === 0) return false;
  return PRIVATE_PEERS.check(candidate, family === 4 ? "ipv4" : "ipv6");
}

export type TrustProxySetting = boolean | string[] | ((address: string, hop: number) => boolean);

export function trustProxyOption(raw: string): TrustProxySetting {
  const value = raw.trim();
  if (value === "") return false;
  if (value === "true") return true;
  if (/^\d+$/.test(value)) {
    const hops = Number(value);
    if (hops === 0) return false;
    return (address, hop) => hop < hops && isPrivatePeer(address);
  }
  return value
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}
