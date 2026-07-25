import { createHash } from "node:crypto";
import { num, str, type FormulaMap, type Value } from "../values";

/**
 * Encoding, hashing, JSON, validators, base/bit maths and extra geo helpers.
 *
 * Node-only (`node:crypto`, `Buffer`) — which is fine because the evaluator is
 * server-side by construction: computed values are calculated on write and the
 * web bundle imports only `@simitless/field-calculation/client`.
 *
 * The hashes here are for **pseudonymisation and change detection** — a stable
 * key for a GDPR export, a digest column to spot edited rows. They are not
 * password hashing, and md5 in particular is not collision-resistant; it exists
 * because interop with legacy systems demands it.
 */

/** Longest input any of these will process, so a formula can't be a DoS. */
const MAX_INPUT = 100_000;

const hashed = (algorithm: string, value: Value): string | null => {
  const text = str(value);
  if (text.length > MAX_INPUT) return null;
  return createHash(algorithm).update(text, "utf8").digest("hex");
};

/** Degrees→radians, used by the geo helpers. */
const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** A {lat,lng} point from a field-geo value, or null. */
const pointOf = (value: Value): { lat: number; lng: number } | null => {
  const candidate = value as { lat?: unknown; lng?: unknown } | null;
  return candidate && typeof candidate.lat === "number" && typeof candidate.lng === "number"
    ? { lat: candidate.lat, lng: candidate.lng }
    : null;
};

const EARTH_RADIUS_KM = 6371;

/** Great-circle distance in km — the kernel behind `distance` and `withinradius`. */
function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

export const ENCODING_FUNCTIONS: FormulaMap = {
  // ---- URL and base64 ----
  /** encodeurl(text) — percent-encodes a value for use inside a query string. */
  encodeurl: (value) => encodeURIComponent(str(value)),
  decodeurl: (value) => {
    try {
      return decodeURIComponent(str(value));
    } catch {
      // Malformed percent-escapes must not break the whole column.
      return str(value);
    }
  },
  base64encode: (value) => {
    const text = str(value);
    return text.length > MAX_INPUT ? null : Buffer.from(text, "utf8").toString("base64");
  },
  base64decode: (value) => {
    const text = str(value);
    return text.length > MAX_INPUT ? null : Buffer.from(text, "base64").toString("utf8");
  },

  // ---- hashing ----
  md5: (value) => hashed("md5", value),
  sha1: (value) => hashed("sha1", value),
  sha256: (value) => hashed("sha256", value),

  // ---- JSON ----
  /** jsonparse(text) — the parsed value, or null when the text is not JSON. */
  jsonparse: (value) => {
    const text = str(value);
    if (text.length > MAX_INPUT) return null;
    try {
      return JSON.parse(text) as Value;
    } catch {
      return null;
    }
  },
  jsonstringify: (value, indent) => {
    try {
      return JSON.stringify(value, null, indent === undefined ? undefined : num(indent)) ?? null;
    } catch {
      // Circular structures cannot occur in stored JSONB, but be safe.
      return null;
    }
  },
  isjson: (value) => {
    const text = str(value);
    if (text.length > MAX_INPUT) return false;
    try {
      JSON.parse(text);
      return true;
    } catch {
      return false;
    }
  },

  // ---- validators ----
  /**
   * isemail / isurl / isphone — shape checks, not deliverability checks.
   * Deliberately permissive: they answer "could a human have meant this?", and
   * a stricter pattern rejects valid real-world addresses far more often than
   * it catches typos.
   */
  isemail: (value) => /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(str(value).trim()),
  isurl: (value) => {
    const text = str(value).trim();
    if (text === "" || text.length > 2048) return false;
    try {
      const url = new URL(text);
      return url.protocol === "http:" || url.protocol === "https:";
    } catch {
      return false;
    }
  },
  /** isphone — 7 to 15 digits, optionally with +, spaces, dots, dashes, parens. */
  isphone: (value) => {
    const text = str(value).trim();
    if (!/^\+?[\d\s().-]+$/.test(text)) return false;
    const digits = text.replace(/\D/g, "").length;
    return digits >= 7 && digits <= 15;
  },

  // ---- base conversion and bit maths ----
  /** tobase(number, radix) — e.g. tobase(255, 16) is "ff". Radix 2..36. */
  tobase: (value, radix) => {
    const base = Math.trunc(num(radix));
    if (base < 2 || base > 36) return null;
    return Math.trunc(num(value)).toString(base);
  },
  frombase: (value, radix) => {
    const base = Math.trunc(num(radix));
    if (base < 2 || base > 36) return null;
    const parsed = Number.parseInt(str(value).trim(), base);
    return Number.isNaN(parsed) ? null : parsed;
  },
  /**
   * Bitwise operations on 32-bit integers, as JavaScript defines them —
   * values beyond 2^31 wrap, which is the same limit Excel's BITAND has at a
   * different magnitude. Useful for permission masks and packed flags.
   */
  bitand: (a, b) => Math.trunc(num(a)) & Math.trunc(num(b)),
  bitor: (a, b) => Math.trunc(num(a)) | Math.trunc(num(b)),
  bitxor: (a, b) => Math.trunc(num(a)) ^ Math.trunc(num(b)),
  bitshiftleft: (a, bits) => Math.trunc(num(a)) << Math.trunc(num(bits)),
  bitshiftright: (a, bits) => Math.trunc(num(a)) >> Math.trunc(num(bits)),

  // ---- geo extras (values are {lat,lng} objects from field-geo) ----
  /** bearing(from, to) — initial compass heading in degrees, 0 = north. */
  bearing: (from, to) => {
    const a = pointOf(from);
    const b = pointOf(to);
    if (!a || !b) return null;
    const dLng = rad(b.lng - a.lng);
    const y = Math.sin(dLng) * Math.cos(rad(b.lat));
    const x =
      Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) -
      Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(dLng);
    return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  },
  /** midpoint(a, b) — the great-circle midpoint as a {lat,lng} point. */
  midpoint: (from, to) => {
    const a = pointOf(from);
    const b = pointOf(to);
    if (!a || !b) return null;
    const dLng = rad(b.lng - a.lng);
    const bx = Math.cos(rad(b.lat)) * Math.cos(dLng);
    const by = Math.cos(rad(b.lat)) * Math.sin(dLng);
    const lat = Math.atan2(
      Math.sin(rad(a.lat)) + Math.sin(rad(b.lat)),
      Math.sqrt((Math.cos(rad(a.lat)) + bx) ** 2 + by ** 2),
    );
    const lng = rad(a.lng) + Math.atan2(by, Math.cos(rad(a.lat)) + bx);
    return {
      lat: (lat * 180) / Math.PI,
      lng: (((lng * 180) / Math.PI + 540) % 360) - 180,
    };
  },
  /** withinradius(a, b, km) — true when two points are within `km` of each other. */
  withinradius: (from, to, km) => {
    const a = pointOf(from);
    const b = pointOf(to);
    if (!a || !b) return null;
    return haversineKm(a, b) <= num(km);
  },
};
