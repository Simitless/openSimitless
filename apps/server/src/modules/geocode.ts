/**
 * Address → coordinates, through whichever geocoder this deployment chose.
 *
 * B74. The tile server (B73) was the last thing a member's *browser* fetched
 * from outside; this is the equivalent one layer down, and it carries more:
 * a tile request says roughly where somebody looked, a geocode request says
 * the address they typed, in full, in the query string.
 *
 * It was `https://nominatim.openstreetmap.org/search?...` written into the
 * route, with no way to point it anywhere else and no way to turn it off. Now
 * it is `GEOCODER_URL`, and an empty value means the feature is off rather
 * than that a default reappears — a deployment that wants nothing to leave
 * must be able to have nothing leave, and silently falling back to the public
 * service would be the opposite of what setting it empty asked for.
 *
 * The response shape stays Nominatim's, so "point it anywhere" means anywhere
 * Nominatim-compatible — a Nominatim you run, or something speaking its
 * search API. That is a real option (it is the usual way to comply with OSM's
 * own usage policy at any volume) and it is what the docs say, rather than
 * implying a generality this does not have.
 */

/** One place a geocoder found. */
export interface GeocodeHit {
  lat: number;
  lng: number;
  label: string;
}

/**
 * The URL to ask, or `null` when this deployment has no geocoder.
 *
 * `{q}` marks where the query goes. A template without it gets the query
 * appended as `q=`, because a URL somebody pasted from Nominatim's docs
 * without noticing the placeholder should still work rather than silently
 * search for nothing.
 */
export function geocodeUrl(template: string, query: string): string | null {
  const trimmed = template.trim();
  if (!trimmed) return null;
  const encoded = encodeURIComponent(query.trim());
  if (trimmed.includes("{q}")) return trimmed.replaceAll("{q}", encoded);
  return `${trimmed}${trimmed.includes("?") ? "&" : "?"}q=${encoded}`;
}

/** Nominatim's search response, narrowed to what a caller here needs. */
export function geocodeHits(payload: unknown): GeocodeHit[] {
  if (!Array.isArray(payload)) return [];
  const hits: GeocodeHit[] = [];
  for (const row of payload) {
    if (!row || typeof row !== "object") continue;
    const { lat, lon, display_name: label } = row as Record<string, unknown>;
    const latitude = Number(lat);
    const longitude = Number(lon);
    // A geocoder is a third party by definition, so its answer is parsed
    // rather than trusted: a row without usable numbers is dropped instead of
    // becoming a NaN that reaches a record and fails validation much later,
    // somewhere that says nothing about where it came from.
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) continue;
    hits.push({ lat: latitude, lng: longitude, label: String(label ?? "") });
  }
  return hits;
}
