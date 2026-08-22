import type { GeoIpProviderPlugin, GeoPoint, PluginManifest } from "@simitless/plugin-sdk";

/**
 * B59 — where an IP is, according to a service somebody else runs.
 *
 * The alternative to hosting a MaxMind database, for a deployment that would
 * rather not manage a 60 MB file that goes stale. The cost is stated plainly
 * in the docs rather than buried here: an IP address is personal data, so
 * turning this on makes the configured service a processor, and that is a
 * relationship an operator has to choose rather than inherit.
 *
 * Deliberately tolerant about the response shape. Every service in this space
 * answers with the same handful of facts under different names —
 * `country_code`, `countryCode`, `country` — and demanding one spelling would
 * make the plugin useful with exactly one vendor.
 */

const TIMEOUT_MS = 2_000;

function pickCountry(body: Record<string, unknown>): string | null {
  for (const key of ["country_code", "countryCode", "country"]) {
    const value = body[key];
    // A two-letter code, never a country NAME: "France" and "FR" both live
    // under `country` depending on the vendor, and comparing a name to a code
    // would make every sign-in look like a country change.
    if (typeof value === "string" && /^[A-Za-z]{2}$/.test(value)) return value.toUpperCase();
  }
  return null;
}

function pickNumber(body: Record<string, unknown>, keys: string[]): number | undefined {
  for (const key of keys) {
    const value = body[key];
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) {
      return Number(value);
    }
  }
  return undefined;
}

export function httpGeoIpProvider(config: {
  /** The endpoint, with `{ip}` where the address goes. */
  url: string;
  /** Sent as a bearer token when set. */
  token?: string;
}): GeoIpProviderPlugin {
  return {
    kind: "http",
    label: "GeoIP over HTTP",
    isConfigured: () => config.url.trim() !== "",
    async lookup(ip: string): Promise<GeoPoint | null> {
      if (!config.url.trim()) return null;
      // A timeout, because a risk signal must never be able to hold a sign-in
      // open: the person is already authenticated by the time we ask.
      const abort = AbortSignal.timeout(TIMEOUT_MS);
      try {
        const response = await fetch(config.url.replace("{ip}", encodeURIComponent(ip)), {
          headers: config.token ? { Authorization: `Bearer ${config.token}` } : {},
          signal: abort,
        });
        if (!response.ok) return null;
        const body = (await response.json()) as Record<string, unknown>;
        const country = pickCountry(body);
        if (!country) return null;
        return {
          country,
          latitude: pickNumber(body, ["latitude", "lat"]),
          longitude: pickNumber(body, ["longitude", "lon", "lng"]),
          accuracyKm: pickNumber(body, ["accuracy_radius", "accuracyKm"]),
        };
      } catch {
        // Unreachable, rate-limited, malformed — all the same answer. A geo
        // lookup is advisory, and failing loudly here would turn somebody
        // else's outage into ours.
        return null;
      }
    },
  };
}

export function geoIpHttpManifest(config: { url: string; token?: string }): PluginManifest {
  return {
    name: "@simitless/geoip-http",
    version: "0.1.0",
    geoIpProviders: [httpGeoIpProvider(config)],
  };
}
