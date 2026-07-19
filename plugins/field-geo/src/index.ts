import { definePlugin, invalid, valid, type FieldValue } from "@simitless/plugin-sdk";

export interface LatLng {
  lat: number;
  lng: number;
}

export function asLatLng(value: FieldValue): LatLng | null {
  if (typeof value !== "object" || value === null) return null;
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.lat !== "number" || typeof candidate.lng !== "number") return null;
  return { lat: candidate.lat, lng: candidate.lng };
}

/**
 * Coordinates stored as { lat, lng } (legacy storeAs "position").
 * Plain numeric inputs here; the Leaflet map widget (latlngmap) arrives
 * with the files/maps milestone.
 */
export default definePlugin({
  name: "@simitless/field-geo",
  version: "0.1.0",
  fieldTypes: [
    {
      kind: "latlng",
      name: "Coordinates",
      operators: ["empty", "notEmpty"],
      validate(value: FieldValue) {
        const coords = asLatLng(value);
        if (!coords) return invalid("expected { lat, lng }");
        if (!Number.isFinite(coords.lat) || coords.lat < -90 || coords.lat > 90)
          return invalid("latitude must be between -90 and 90");
        if (!Number.isFinite(coords.lng) || coords.lng < -180 || coords.lng > 180)
          return invalid("longitude must be between -180 and 180");
        return valid;
      },
      deserialize(raw) {
        // Accept "lat,lng" strings from CSV imports.
        const match = String(raw ?? "").match(/^\s*(-?\d+(?:\.\d+)?)\s*[,;]\s*(-?\d+(?:\.\d+)?)\s*$/);
        if (!match) return null;
        return { lat: Number(match[1]), lng: Number(match[2]) };
      },
      toText(value) {
        const coords = asLatLng(value);
        return coords ? `${coords.lat}, ${coords.lng}` : "";
      },
    },
  ],
});
