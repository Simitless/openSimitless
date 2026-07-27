import {
  definePlugin,
  invalid,
  valid,
  type FieldTypePlugin,
  type FieldValue,
} from "@simitless/plugin-sdk";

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
 *  - latlng:    plain numeric inputs
 *  - latlngmap: same storage, map preview cell (OSM embed; interactive
 *    Leaflet editing is a later enhancement)
 */
function geoKind(kind: string, name: string): FieldTypePlugin {
  return {
    kind,
    name,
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
  };
}

/** GeoJSON-style shape: polygon or line drawn on a map (legacy leaflet-draw). */
export interface GeoShape {
  type: "Polygon" | "LineString";
  /** LineString: [lng,lat][] — Polygon: single ring [lng,lat][][]. */
  coordinates: number[][] | number[][][];
}

export function asGeoShape(value: FieldValue): GeoShape | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const candidate = value as Record<string, unknown>;
  if (candidate.type !== "Polygon" && candidate.type !== "LineString") return null;
  if (!Array.isArray(candidate.coordinates)) return null;
  return { type: candidate.type, coordinates: candidate.coordinates as never };
}

/** [lng, lat] pairs of the shape's (outer) ring or line. */
export function shapePoints(shape: GeoShape): number[][] {
  const ring = shape.type === "Polygon" ? shape.coordinates[0] : shape.coordinates;
  return Array.isArray(ring) ? (ring as number[][]) : [];
}

function validPoint(point: unknown): boolean {
  return (
    Array.isArray(point) &&
    point.length === 2 &&
    typeof point[0] === "number" &&
    point[0] >= -180 &&
    point[0] <= 180 &&
    typeof point[1] === "number" &&
    point[1] >= -90 &&
    point[1] <= 90
  );
}

const geoshape: FieldTypePlugin = {
  kind: "geoshape",
  name: "Map shape",
  operators: ["empty", "notEmpty"],
  validate(value: FieldValue) {
    const shape = asGeoShape(value);
    if (!shape) return invalid("expected a GeoJSON Polygon or LineString");
    const points = shapePoints(shape);
    const minimum = shape.type === "Polygon" ? 3 : 2;
    if (points.length < minimum)
      return invalid(`a ${shape.type} needs at least ${minimum} points`);
    if (points.length > 2000) return invalid("too many points (max 2000)");
    if (!points.every(validPoint)) return invalid("points must be [lng, lat] pairs in range");
    return valid;
  },
  deserialize(raw) {
    try {
      const shape = asGeoShape(JSON.parse(String(raw ?? "")) as FieldValue);
      return shape as FieldValue;
    } catch {
      return null;
    }
  },
  toText(value) {
    const shape = asGeoShape(value);
    return shape ? `${shape.type} (${shapePoints(shape).length} pts)` : "";
  },
};

export default definePlugin({
  name: "@simitless/field-geo",
  version: "0.1.0",
  fieldTypes: [geoKind("latlng", "Coordinates"), geoKind("latlngmap", "Map location"), geoshape],
});
