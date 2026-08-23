/**
 * B60 — what makes one sign-in more worrying than another.
 *
 * The whole point of keeping this pure and separate is that the *policy* is
 * arguable and the *arithmetic* is not. Whether a country change deserves an
 * email is a judgement a deployment might want to change; whether two points
 * 6,000 km apart forty minutes apart could be the same person is physics.
 *
 * Nothing here blocks a sign-in. A risk score raises the volume of a
 * notification and nothing else — see DECISIONS.md's B59/B60 for why refusing on
 * a geo signal would lock out more travellers than attackers.
 */

/** Kilometres between two points, on a sphere. Good enough for "too fast?". */
export function distanceKm(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
): number {
  const R = 6371;
  const toRad = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.sin(dLon / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Faster than any aeroplane, allowing for the fact that GeoIP is an estimate
 * and that people connect through VPNs on purpose.
 *
 * 1,000 km/h is a little above a airliner's cruise, so a genuine flight never
 * trips it while a session in two continents inside an hour does. The floor of
 * 500 km stops two neighbouring cities plus a five-minute gap from producing
 * an enormous implied speed out of GeoIP jitter — the commonest false positive
 * in this whole idea.
 */
const IMPOSSIBLE_KMH = 1000;
const MIN_DISTANCE_KM = 500;

export interface Waypoint {
  latitude: number;
  longitude: number;
  at: Date;
}

export function impossibleTravel(previous: Waypoint, current: Waypoint): boolean {
  const km = distanceKm(previous, current);
  if (km < MIN_DISTANCE_KM) return false;
  const hours = (current.at.getTime() - previous.at.getTime()) / 3_600_000;
  // Same instant, or a clock that went backwards: no speed can be computed,
  // and inventing an infinite one would flag every such case as an attack.
  if (!(hours > 0)) return false;
  return km / hours > IMPOSSIBLE_KMH;
}

export interface RiskSignals {
  /** A browser this account has not used before. */
  newDevice: boolean;
  /** A network (a /24, or an IPv6 /48) this account has not used before. */
  newNetwork: boolean;
  /** A different country from the last sign-in. */
  countryChanged: boolean;
  /** Two places too far apart for the time between them. */
  impossibleTravel: boolean;
}

export interface RiskVerdict {
  score: number;
  /** Machine-readable, for the activity log and the email. */
  reasons: string[];
  /** Worth telling the account owner about, even on a known device. */
  notable: boolean;
}

/**
 * Weights, not a model. Each is a plain statement of how much one fact should
 * move the needle, and they are here to be argued with rather than tuned:
 *
 * - a new device is the ordinary case (a new laptop, cleared cookies), so it
 *   is worth something and not much;
 * - a new network alone is close to meaningless — phones change network
 *   several times a day — so it is worth the least;
 * - a country change is worth more than either, but travel is normal;
 * - impossible travel is the only signal that cannot have an innocent
 *   explanation short of a VPN, so it alone crosses the threshold.
 */
const WEIGHTS: Record<keyof RiskSignals, number> = {
  newDevice: 30,
  newNetwork: 10,
  countryChanged: 35,
  impossibleTravel: 60,
};

/** At or above this, the owner hears about it whatever else was true. */
export const NOTABLE_SCORE = 60;

export function riskOf(signals: RiskSignals): RiskVerdict {
  const reasons = (Object.keys(WEIGHTS) as (keyof RiskSignals)[]).filter((key) => signals[key]);
  const score = reasons.reduce((total, key) => total + WEIGHTS[key], 0);
  return { score, reasons, notable: score >= NOTABLE_SCORE };
}
