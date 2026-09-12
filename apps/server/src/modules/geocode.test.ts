import { describe, expect, it } from "vitest";
import { geocodeHits, geocodeUrl } from "./geocode";

describe("the geocoder this deployment chose (B74)", () => {
  it("puts the query where the template says", () => {
    expect(geocodeUrl("https://geo.test/search?format=json&q={q}", "10 Rue de Rivoli")).toBe(
      "https://geo.test/search?format=json&q=10%20Rue%20de%20Rivoli",
    );
  });

  it("appends the query when the template forgot the placeholder", () => {
    // A URL pasted from a geocoder's own documentation is the common case, and
    // silently searching for nothing would look like a broken geocoder.
    expect(geocodeUrl("https://geo.test/search?format=json", "Paris")).toBe(
      "https://geo.test/search?format=json&q=Paris",
    );
    expect(geocodeUrl("https://geo.test/search", "Paris")).toBe("https://geo.test/search?q=Paris");
  });

  it("is off when it is empty, rather than falling back to a default", () => {
    // The whole point of setting it empty. A fallback here would send the
    // address to the public service the operator just turned off.
    expect(geocodeUrl("", "Paris")).toBeNull();
    expect(geocodeUrl("   ", "Paris")).toBeNull();
  });

  it("escapes a query that would otherwise reshape the URL", () => {
    const url = geocodeUrl("https://geo.test/search?q={q}", "a&b=c#d");
    expect(url).toBe("https://geo.test/search?q=a%26b%3Dc%23d");
    expect(new URL(url!).searchParams.get("q")).toBe("a&b=c#d");
  });

  it("keeps the rows a geocoder answered with real coordinates", () => {
    expect(
      geocodeHits([
        { lat: "48.8584", lon: "2.2945", display_name: "Tour Eiffel" },
        { lat: "not a number", lon: "2.0", display_name: "Nowhere" },
        { lat: "1.0", display_name: "Half a place" },
        null,
        "nonsense",
      ]),
    ).toEqual([{ lat: 48.8584, lng: 2.2945, label: "Tour Eiffel" }]);
  });

  it("answers nothing for a payload that is not a list", () => {
    // A geocoder returning an error object, an HTML page, or nothing at all.
    for (const payload of [null, undefined, {}, "", { error: "rate limited" }]) {
      expect(geocodeHits(payload)).toEqual([]);
    }
  });
});
