import { useSyncExternalStore } from "react";

/**
 * Where a map's tiles come from — the deployment's choice, not the client's.
 *
 * B72 established that the only host a member's browser reaches on its own is
 * the tile server, and B73 makes that one a setting. The reason it is worth a
 * setting rather than a constant: a tile request carries the approximate
 * location being looked at and the address looking, so a deployment that took
 * the trouble to hold its own data can now hold this too, by pointing
 * `MAP_TILE_URL` at its own server.
 *
 * **The client never picks.** `useMapTiles` returns `null` until the host
 * application has been told, and every map draws no tiles until then. That is
 * deliberate and it is the whole point: a default baked in here would be
 * fetched during the moment before the configuration arrives, which is exactly
 * the request an operator changed the setting to prevent. The default belongs
 * to the server, which is the thing that knows what this deployment decided.
 */
export interface MapTiles {
  /** A slippy-map URL template — `{z}`, `{x}`, `{y}`, optionally `{s}`. */
  url: string;
  /** Attribution HTML, which most tile licences require to be shown. */
  attribution: string;
}

/**
 * The default the *server* applies when nothing is configured, repeated here
 * so the client half of the audit can still see the host it implies.
 *
 * `thirdParties.test.ts` reads the client for third-party hosts, and a value
 * that lives only in server configuration would be invisible to it — the URL
 * would leave the client without the fetch leaving the browser. Keeping the
 * literal here keeps the audit honest, and a test asserts the two agree.
 */
export const OPENSTREETMAP: MapTiles = {
  url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
};

let current: MapTiles | null = null;
const listeners = new Set<() => void>();

/**
 * The host application, once it has asked the server. Calling it again with a
 * different value re-renders every map.
 */
export function setMapTiles(tiles: MapTiles): void {
  current = tiles;
  for (const listener of listeners) listener();
}

/** For tests, which must not inherit a value from whichever ran first. */
export function resetMapTiles(): void {
  current = null;
  for (const listener of listeners) listener();
}

export function useMapTiles(): MapTiles | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
    () => current,
  );
}

/**
 * The tile containing a point, and where in that tile the point sits.
 *
 * This is the standard Web Mercator slippy-map projection, and it is here so a
 * geo *cell* can show one tile as a thumbnail without a map library. What it
 * replaced was an `<iframe>` of openstreetmap.org's embed page — which loads a
 * whole third-party document, scripts included, per cell in the table, and
 * which no `MAP_TILE_URL` could ever have redirected.
 *
 * `offsetX`/`offsetY` are the fraction across the tile (0..1), so a marker can
 * be placed exactly rather than assumed to be in the middle: at zoom 15 a tile
 * is a few hundred metres across, and "roughly centred" would move the pin off
 * the building.
 */
export function tileFor(
  lat: number,
  lng: number,
  zoom: number,
): { x: number; y: number; z: number; offsetX: number; offsetY: number } {
  const n = 2 ** zoom;
  const radians = (lat * Math.PI) / 180;
  // Longitude wraps rather than running off the grid: a value that has gone
  // round the world is the same place, and a stored 190 is a real thing to
  // find in a column somebody imported.
  const fx = (((((lng + 180) % 360) + 360) % 360) / 360) * n;
  const raw = ((1 - Math.log(Math.tan(radians) + 1 / Math.cos(radians)) / Math.PI) / 2) * n;
  // The result is clamped into the grid rather than the *latitude* being
  // clamped to the Mercator limit. That limit is 85.0511287798066…, and a
  // rounded literal one digit past it lands outside the grid — which is how
  // the first version of this returned tile y = -1 for the north pole, an
  // image that would simply never load. Clamping the output cannot be off by
  // a rounding error, and it also copes with a NaN latitude.
  const fy = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), n - Number.EPSILON) : 0;
  const x = Math.floor(fx);
  const y = Math.floor(fy);
  return { x, y, z: zoom, offsetX: fx - x, offsetY: fy - y };
}

/** A tile template with its coordinates filled in. */
export function tileUrl(template: string, x: number, y: number, z: number): string {
  return (
    template
      .replaceAll("{z}", String(z))
      .replaceAll("{x}", String(x))
      .replaceAll("{y}", String(y))
      // Some templates carry a subdomain slot. One value, always: rotating it
      // was a workaround for a per-host connection limit that HTTP/2 removed.
      .replaceAll("{s}", "a")
  );
}
