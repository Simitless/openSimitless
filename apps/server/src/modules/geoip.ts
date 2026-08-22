import type { GeoPoint } from "@simitless/plugin-sdk";
import { registry } from "../plugins";

/**
 * B59 — the thin caller in front of whichever GeoIP provider is configured.
 *
 * Three things it guarantees, because the callers are on a sign-in path and
 * none of them can afford to think about geography:
 *
 * - **No provider means null.** Off is the default, and off has to be silent
 *   rather than an error somebody has to catch.
 * - **A private address means null**, without asking anybody. Looking up
 *   10.0.0.1 wastes a request on every deployment behind a load balancer, and
 *   an answer for it would be meaningless anyway.
 * - **A failure means null.** A provider that throws or hangs must not be able
 *   to hold a sign-in open or fail it; the person is already authenticated by
 *   the time we ask where they are.
 */

const PRIVATE_V4 =
  /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/;

/** Addresses no provider can say anything useful about. */
export function isPrivateAddress(ip: string): boolean {
  const address = ip.trim().toLowerCase();
  if (!address) return true;
  if (address === "::1" || address === "::") return true;
  // IPv6 unique-local (fc00::/7) and link-local (fe80::/10).
  if (/^f[cd][0-9a-f]{2}:/.test(address) || address.startsWith("fe80:")) return true;
  // An IPv4-mapped IPv6 address carries the v4 one after the last colon.
  const mapped = address.startsWith("::ffff:") ? address.slice(7) : address;
  return PRIVATE_V4.test(mapped);
}

export async function lookupIp(ip: string | null | undefined): Promise<GeoPoint | null> {
  const address = (ip ?? "").trim();
  if (!address || isPrivateAddress(address)) return null;
  const provider = registry.listGeoIpProviders()[0];
  if (!provider?.isConfigured()) return null;
  try {
    return await provider.lookup(address);
  } catch {
    return null;
  }
}
