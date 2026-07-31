import { defineFieldType, definePlugin, invalid, valid } from "@simitless/plugin-sdk";
import { z } from "zod";

/**
 * The schema is the shape — two numbers — and the ranges stay rules.
 * `asLatLng` is what the map cell and the coordinate inputs read through, so a
 * latitude that drifted out of range should still draw (wrongly, visibly)
 * rather than make the cell look empty. DESIGN-FIELD-TYPES.md's third rule.
 */
const latLngSchema = z.object(
  { lat: z.number({ error: "must be a number" }), lng: z.number({ error: "must be a number" }) },
  { error: "expected { lat, lng }" },
);

export type LatLng = z.infer<typeof latLngSchema>;

export function asLatLng(value: unknown): LatLng | null {
  const parsed = latLngSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/**
 * Coordinates stored as { lat, lng } (legacy storeAs "position").
 *  - latlng:    plain numeric inputs
 *  - latlngmap: same storage, map preview cell (OSM embed; interactive
 *    Leaflet editing is a later enhancement)
 */
function geoKind(kind: string, name: string) {
  return defineFieldType({
    kind,
    name,
    operators: ["empty", "notEmpty"],
    config: z.object({}),
    value: latLngSchema,
    validate(value) {
      if (value.lat < -90 || value.lat > 90) return invalid("latitude must be between -90 and 90");
      if (value.lng < -180 || value.lng > 180)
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
      return `${value.lat}, ${value.lng}`;
    },
  });
}

/** GeoJSON-style shape: polygon or line drawn on a map (legacy leaflet-draw). */
export interface GeoShape {
  type: "Polygon" | "LineString";
  /** LineString: [lng,lat][] — Polygon: single ring [lng,lat][][]. */
  coordinates: number[][] | number[][][];
}

/**
 * Only the outline is declared: `type` and "an array". What is *in* the array
 * is checked by `validate`, because a shape with one bad vertex should still
 * be drawn on the map — the editor is how a user fixes it.
 */
const geoShapeSchema = z.object(
  {
    type: z.enum(["Polygon", "LineString"], { error: "must be Polygon or LineString" }),
    coordinates: z.array(z.unknown(), { error: "must be a list" }),
  },
  { error: "expected a GeoJSON Polygon or LineString" },
);

export function asGeoShape(value: unknown): GeoShape | null {
  const parsed = geoShapeSchema.safeParse(value);
  return parsed.success ? (parsed.data as GeoShape) : null;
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

const geoshape = defineFieldType({
  kind: "geoshape",
  name: "Map shape",
  operators: ["empty", "notEmpty"],
  config: z.object({}),
  value: geoShapeSchema,
  validate(value) {
    const points = shapePoints(value as GeoShape);
    const minimum = value.type === "Polygon" ? 3 : 2;
    if (points.length < minimum) return invalid(`a ${value.type} needs at least ${minimum} points`);
    if (points.length > 2000) return invalid("too many points (max 2000)");
    if (!points.every(validPoint)) return invalid("points must be [lng, lat] pairs in range");
    return valid;
  },
  deserialize(raw) {
    try {
      return asGeoShape(JSON.parse(String(raw ?? "")));
    } catch {
      return null;
    }
  },
  toText(value) {
    return `${value.type} (${shapePoints(value as GeoShape).length} pts)`;
  },
});

export default definePlugin({
  name: "@simitless/field-geo",
  version: "0.1.0",
  fieldTypes: [geoKind("latlng", "Coordinates"), geoKind("latlngmap", "Map location"), geoshape],
});
