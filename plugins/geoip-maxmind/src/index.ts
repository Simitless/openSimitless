import { type CityResponse, open, type Reader } from "maxmind";
import type { GeoIpProviderPlugin, GeoPoint, PluginManifest } from "@simitless/plugin-sdk";

/**
 * B59 — where an IP is, from a database the deployment holds itself.
 *
 * The recommended way round. No network call, no third party, and no IP
 * address of anybody's user leaving the building: the operator downloads a
 * GeoLite2 (or GeoIP2) City database on their own schedule and points
 * `GEOIP_MAXMIND_DB` at it. The HTTP provider beside this exists for
 * deployments that would rather not manage the file — and pays for that with
 * a processor relationship, which is why this one is the default advice.
 *
 * The reader is opened once and reused. `open()` memory-maps the file, so
 * re-opening per lookup would turn a microsecond into a syscall storm.
 */

/**
 * The database's own City shape, not a hand-written one: `open()` constrains
 * its type parameter to the formats MaxMind publishes, and inventing a
 * narrower record here would only make the reader refuse to be typed at all.
 */
type CityRecord = CityResponse;

export function maxmindGeoIpProvider(config: { databasePath: string }): GeoIpProviderPlugin {
  let reader: Reader<CityRecord> | null = null;
  let opening: Promise<Reader<CityRecord> | null> | null = null;

  async function readerFor(): Promise<Reader<CityRecord> | null> {
    if (reader) return reader;
    if (!config.databasePath.trim()) return null;
    // One in-flight open, shared: several sign-ins arriving together must not
    // each memory-map the same file.
    opening ??= open<CityRecord>(config.databasePath)
      .then((opened) => {
        reader = opened;
        return opened;
      })
      .catch(() => {
        // A missing or corrupt file is a configuration problem, not a reason
        // to fail a sign-in. It degrades to "unknown location", like every
        // other lookup failure.
        opening = null;
        return null;
      });
    return opening;
  }

  return {
    kind: "maxmind",
    label: "MaxMind (self-hosted database)",
    isConfigured: () => config.databasePath.trim() !== "",
    async lookup(ip: string): Promise<GeoPoint | null> {
      const db = await readerFor();
      if (!db) return null;
      try {
        const found = db.get(ip);
        if (!found) return null;
        // `registered_country` is the fallback the format itself suggests:
        // some allocations carry only where the block is registered, which
        // is a worse answer than a city but a much better one than none.
        const country = found.country?.iso_code ?? found.registered_country?.iso_code;
        if (!country) return null;
        return {
          country: country.toUpperCase(),
          latitude: found.location?.latitude,
          longitude: found.location?.longitude,
          accuracyKm: found.location?.accuracy_radius,
        };
      } catch {
        return null;
      }
    },
  };
}

export function geoIpMaxmindManifest(config: { databasePath: string }): PluginManifest {
  return {
    name: "@simitless/geoip-maxmind",
    version: "0.1.0",
    geoIpProviders: [maxmindGeoIpProvider(config)],
  };
}
