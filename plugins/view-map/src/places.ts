import type { MapPlace } from "@simitless/plugin-sdk/client";

/** The pure half of the map (B169): distances, groups, colours. */

export interface LatLng {
  lat: number;
  lng: number;
}

const EARTH_KM = 6371.0088;
const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** As the crow flies, in kilometres. */
export function kmBetween(a: LatLng, b: LatLng): number {
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** A place of one layer, coloured. */
export interface Pin extends MapPlace {
  typeId: string;
  colour: string;
}

/** What is within `km` of a point, nearest first. */
export function placesAround(pins: Pin[], from: LatLng, km: number): { pin: Pin; km: number }[] {
  return pins
    .map((pin) => ({ pin, km: kmBetween(from, pin) }))
    .filter((found) => found.km <= km)
    .sort((a, b) => a.km - b.km);
}

export interface Group {
  key: string;
  lat: number;
  lng: number;
  pins: Pin[];
}

/**
 * Gather pins that would be drawn on top of each other.
 *
 * `toPixel` is the map's own projection at its current zoom, and a group is a
 * square of that grid: the same pins make the same groups however the map was
 * moved, where gathering each pin with its nearest neighbour would regroup them
 * on every drag. A group sits at the average of its pins, so it is over them
 * and not at the corner of a square.
 */
export function groupPins(
  pins: Pin[],
  toPixel: (point: LatLng) => { x: number; y: number },
  square: number,
): Group[] {
  const groups = new Map<string, Pin[]>();
  for (const pin of pins) {
    const { x, y } = toPixel(pin);
    const key = `${Math.floor(x / square)}:${Math.floor(y / square)}`;
    const known = groups.get(key);
    if (known) known.push(pin);
    else groups.set(key, [pin]);
  }
  return [...groups].map(([key, members]) => ({
    key,
    lat: members.reduce((sum, pin) => sum + pin.lat, 0) / members.length,
    lng: members.reduce((sum, pin) => sum + pin.lng, 0) / members.length,
    pins: members,
  }));
}

/** One other table drawn on the map, as the view's config keeps it. */
export interface Layer {
  typeId: string;
  fieldId: string;
  colorFieldId?: string;
}

export function layersOf(config: Record<string, unknown>): Layer[] {
  if (!Array.isArray(config.layers)) return [];
  return (config.layers as Partial<Layer>[]).filter(
    (layer): layer is Layer =>
      typeof layer?.typeId === "string" && typeof layer.fieldId === "string",
  );
}

/** One colour a layer when nothing else colours its records. */
export const LAYER_COLOURS = ["#2563eb", "#ea580c", "#16a34a", "#9333ea", "#db2777", "#0891b2"];
