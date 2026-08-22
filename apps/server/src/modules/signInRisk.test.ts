import { describe, expect, it } from "vitest";
import { distanceKm, impossibleTravel, NOTABLE_SCORE, riskOf } from "./signInRisk";

const PARIS = { latitude: 48.8566, longitude: 2.3522 };
const NEW_YORK = { latitude: 40.7128, longitude: -74.006 };
const LYON = { latitude: 45.764, longitude: 4.8357 };

describe("distanceKm", () => {
  it("measures a known pair to within a percent", () => {
    expect(distanceKm(PARIS, NEW_YORK)).toBeGreaterThan(5800);
    expect(distanceKm(PARIS, NEW_YORK)).toBeLessThan(5900);
  });

  it("is zero for a point and itself", () => {
    expect(distanceKm(PARIS, PARIS)).toBe(0);
  });
});

describe("impossibleTravel", () => {
  const at = (iso: string) => new Date(iso);

  it("flags two continents forty minutes apart", () => {
    expect(
      impossibleTravel(
        { ...PARIS, at: at("2026-08-22T09:00:00Z") },
        { ...NEW_YORK, at: at("2026-08-22T09:40:00Z") },
      ),
    ).toBe(true);
  });

  it("lets a real flight through", () => {
    // Paris to New York in eight hours is an ordinary Tuesday.
    expect(
      impossibleTravel(
        { ...PARIS, at: at("2026-08-22T09:00:00Z") },
        { ...NEW_YORK, at: at("2026-08-22T17:00:00Z") },
      ),
    ).toBe(false);
  });

  it("ignores short hops, however fast they look", () => {
    // Paris to Lyon is ~390 km. Five minutes apart implies 4,700 km/h, which
    // is GeoIP jitter rather than a person — the commonest false positive in
    // this whole idea, and the reason for the distance floor.
    expect(
      impossibleTravel(
        { ...PARIS, at: at("2026-08-22T09:00:00Z") },
        { ...LYON, at: at("2026-08-22T09:05:00Z") },
      ),
    ).toBe(false);
  });

  it("computes no speed from a zero or backwards interval", () => {
    expect(
      impossibleTravel(
        { ...PARIS, at: at("2026-08-22T09:00:00Z") },
        { ...NEW_YORK, at: at("2026-08-22T09:00:00Z") },
      ),
    ).toBe(false);
    expect(
      impossibleTravel(
        { ...PARIS, at: at("2026-08-22T09:00:00Z") },
        { ...NEW_YORK, at: at("2026-08-22T08:00:00Z") },
      ),
    ).toBe(false);
  });
});

describe("riskOf", () => {
  const none = {
    newDevice: false,
    newNetwork: false,
    countryChanged: false,
    impossibleTravel: false,
  };

  it("scores nothing when nothing is unusual", () => {
    expect(riskOf(none)).toEqual({ score: 0, reasons: [], notable: false });
  });

  it("treats a new phone network as barely worth mentioning", () => {
    // Phones change network several times a day. If this alone were notable,
    // the email would arrive daily and be filtered within a week.
    expect(riskOf({ ...none, newNetwork: true }).notable).toBe(false);
  });

  it("does not shout about a new device on its own", () => {
    // B58 already emails about a new device. Notable is for MORE than that.
    expect(riskOf({ ...none, newDevice: true }).notable).toBe(false);
  });

  it("crosses the threshold on impossible travel alone", () => {
    const verdict = riskOf({ ...none, impossibleTravel: true });
    expect(verdict.score).toBeGreaterThanOrEqual(NOTABLE_SCORE);
    expect(verdict.notable).toBe(true);
    expect(verdict.reasons).toEqual(["impossibleTravel"]);
  });

  it("adds up: a new device in a new country is notable, either alone is not", () => {
    expect(riskOf({ ...none, newDevice: true }).notable).toBe(false);
    expect(riskOf({ ...none, countryChanged: true }).notable).toBe(false);
    expect(riskOf({ ...none, newDevice: true, countryChanged: true }).notable).toBe(true);
  });

  it("names its reasons, for the log and the email", () => {
    expect(riskOf({ ...none, newDevice: true, countryChanged: true }).reasons).toEqual([
      "newDevice",
      "countryChanged",
    ]);
  });
});
