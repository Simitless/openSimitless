import { OPENSTREETMAP, setMapTiles } from "@simitless/plugin-sdk/client";

/**
 * Ask this deployment where its map tiles come from, and tell the SDK.
 *
 * B73. The plugins that draw maps live behind the SDK and have no API client
 * of their own, so the host does the asking. It is started at boot rather than
 * when a map mounts, for the same reason `applyCachedDisplayPrefs` runs before
 * React does: the answer has to be in hand before the thing that depends on it
 * renders, and here the cost of being late is a request to a tile server the
 * operator configured this setting to avoid.
 *
 * Until it resolves, `useMapTiles()` is null and a map draws its controls with
 * no tiles — a blank map for a moment, rather than one frame of tiles from the
 * wrong host. That is the trade this whole feature exists to make.
 *
 * A failure falls back to the same default the server would have sent. The
 * alternative — no tiles at all when `/api/meta/map-tiles` is briefly
 * unreachable — would break every map to protect a setting that, in the case
 * where the request failed, we have no evidence anybody changed.
 */
export function loadMapTiles(): void {
  void fetch("/api/meta/map-tiles")
    .then((response) => (response.ok ? response.json() : null))
    .then((tiles: { url?: string; attribution?: string } | null) => {
      setMapTiles(
        tiles?.url ? { url: tiles.url, attribution: tiles.attribution ?? "" } : OPENSTREETMAP,
      );
    })
    .catch(() => setMapTiles(OPENSTREETMAP));
}
