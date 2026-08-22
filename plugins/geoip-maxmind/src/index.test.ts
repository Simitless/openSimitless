import { describe, expect, it } from "vitest";
import { maxmindGeoIpProvider } from "./index";

describe("maxmindGeoIpProvider", () => {
  it("is unconfigured without a database path", () => {
    expect(maxmindGeoIpProvider({ databasePath: "" }).isConfigured()).toBe(false);
    expect(maxmindGeoIpProvider({ databasePath: "  " }).isConfigured()).toBe(false);
    expect(maxmindGeoIpProvider({ databasePath: "/tmp/GeoLite2-City.mmdb" }).isConfigured()).toBe(
      true,
    );
  });

  it("degrades to null when the file is missing, rather than throwing", async () => {
    // The failure mode that matters operationally: an operator points at a
    // path that does not exist (or lets the database expire and removes it).
    // A sign-in must not fail because of it, so the answer is "unknown".
    const provider = maxmindGeoIpProvider({ databasePath: "/nonexistent/GeoLite2-City.mmdb" });
    expect(await provider.lookup("203.0.113.9")).toBeNull();
    // And again, to prove the failed open is not retried into an unhandled
    // rejection on every later lookup.
    expect(await provider.lookup("8.8.8.8")).toBeNull();
  });
});
