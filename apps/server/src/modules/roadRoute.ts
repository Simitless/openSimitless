/**
 * The way by road, through whichever router this deployment chose (B169).
 *
 * The same shape as the geocoder beside it and for the same reasons
 * (`geocode.ts`), with one difference: the default is empty. OSRM's public
 * server is a demonstration its operators ask people not to build on, so there
 * is no address to put here that would be right for somebody else's deployment.
 */

export interface Point {
  lat: number;
  lng: number;
}

export interface Road {
  km: number;
  minutes: number;
  /** `[lat, lng]`, the order a map draws in. */
  line: [number, number][];
}

/** OSRM's request, longitude first; `{from}` and `{to}` mark where they go. */
export function routeUrl(template: string, from: Point, to: Point): string | null {
  const trimmed = template.trim();
  if (!trimmed) return null;
  return trimmed
    .replaceAll("{from}", `${from.lng},${from.lat}`)
    .replaceAll("{to}", `${to.lng},${to.lat}`);
}

/** OSRM's answer, or null for anything that is not a road. */
export function roadFrom(payload: unknown): Road | null {
  const route = (payload as { routes?: unknown[] } | null)?.routes?.[0] as
    | { distance?: unknown; duration?: unknown; geometry?: { coordinates?: unknown } }
    | undefined;
  const points = route?.geometry?.coordinates;
  if (!route || !Array.isArray(points)) return null;
  const { distance, duration } = route;
  if (typeof distance !== "number" || typeof duration !== "number") return null;
  const line = points.flatMap((point): [number, number][] =>
    Array.isArray(point) && Number.isFinite(point[0]) && Number.isFinite(point[1])
      ? [[point[1], point[0]]]
      : [],
  );
  return line.length > 1 ? { km: distance / 1000, minutes: duration / 60, line } : null;
}
