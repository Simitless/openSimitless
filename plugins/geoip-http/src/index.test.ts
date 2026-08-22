import { afterEach, describe, expect, it, vi } from "vitest";
import { httpGeoIpProvider } from "./index";

const provider = httpGeoIpProvider({ url: "https://geo.test/{ip}", token: "t0ken" });

function answersWith(body: unknown, ok = true) {
  return vi.fn().mockResolvedValue({ ok, json: async () => body } as unknown as Response);
}

afterEach(() => vi.unstubAllGlobals());

describe("httpGeoIpProvider", () => {
  it("is unconfigured without a URL, and says so before anything is called", () => {
    expect(httpGeoIpProvider({ url: "" }).isConfigured()).toBe(false);
    expect(provider.isConfigured()).toBe(true);
  });

  it("puts the address into the URL and carries the token", async () => {
    const fetcher = answersWith({ country_code: "FR", latitude: 48.85, longitude: 2.35 });
    vi.stubGlobal("fetch", fetcher);
    await provider.lookup("203.0.113.9");
    const [url, init] = fetcher.mock.calls[0] as [string, { headers: Record<string, string> }];
    expect(url).toBe("https://geo.test/203.0.113.9");
    expect(init.headers.Authorization).toBe("Bearer t0ken");
  });

  it("reads the spelling each vendor happens to use", async () => {
    for (const body of [{ country_code: "FR" }, { countryCode: "fr" }, { country: "FR" }]) {
      vi.stubGlobal("fetch", answersWith(body));
      expect((await provider.lookup("203.0.113.9"))?.country).toBe("FR");
    }
  });

  it("refuses a country NAME where a code was expected", async () => {
    // "France" and "FR" both live under `country` depending on the vendor.
    // Accepting the name would make every sign-in look like a country change.
    vi.stubGlobal("fetch", answersWith({ country: "France" }));
    expect(await provider.lookup("203.0.113.9")).toBeNull();
  });

  it("takes coordinates as numbers or as the strings some services send", async () => {
    vi.stubGlobal("fetch", answersWith({ country: "FR", lat: "48.85", lon: "2.35" }));
    expect(await provider.lookup("203.0.113.9")).toMatchObject({
      country: "FR",
      latitude: 48.85,
      longitude: 2.35,
    });
  });

  it("answers null for every failure, because a lookup must never fail a sign-in", async () => {
    vi.stubGlobal("fetch", answersWith({ country: "FR" }, false));
    expect(await provider.lookup("203.0.113.9")).toBeNull();

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("unreachable")));
    expect(await provider.lookup("203.0.113.9")).toBeNull();

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => {
          throw new Error("not json");
        },
      } as unknown as Response),
    );
    expect(await provider.lookup("203.0.113.9")).toBeNull();
  });
});
