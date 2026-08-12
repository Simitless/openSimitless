/**
 * B42 P2 — the curated catalogue of installable plugins.
 *
 * Backlog #11 asked for "a registry story", and P1 answered the half that
 * matters for safety: install by URL, browser-fetched, shape-validated,
 * stored as a snapshot. What it left out was discovery — an admin who does
 * not already know a plugin's manifest URL has no way to find one, which in
 * practice means nobody installs anything.
 *
 * A catalogue entry is a **bookmark, not a blessing**: a name, a
 * description, and a manifest URL. Choosing one pre-fills the install box
 * and then follows exactly the same path as typing that URL by hand — this
 * browser fetches the manifest, the server validates its shape, and what
 * gets stored is the snapshot the admin reviewed. Being listed grants no
 * capability whatsoever, and a listed plugin that asks to write records
 * declares it at install like any other.
 *
 * **Whose catalogue** is a deployment decision, not ours, which is why the
 * source is `PLUGIN_CATALOGUE_URL` in the environment rather than a list in
 * the repo. A company self-hosting curates for its own staff; the hosted
 * product curates centrally; a deployment that wants neither leaves it unset
 * and the section does not appear. Hard-coding a list would have shipped one
 * operator's judgement to every other operator's admins.
 *
 * It lives in the web app rather than in `@simitless/core` because the
 * browser is the only thing that ever reads it — the server holds the URL
 * and nothing else, so it never makes an outbound request on an admin's
 * behalf and there is no SSRF surface, which is the same reasoning P1
 * recorded for manifests applied to the index of them.
 */

export interface PluginCatalogueEntry {
  /** Matches the manifest's own `name`, so an installed entry can be marked. */
  name: string;
  displayName: string;
  description: string;
  manifestUrl: string;
  /** Where a curious admin reads about it before installing. */
  homepage?: string;
}

/**
 * Parse a fetched catalogue, dropping anything malformed rather than
 * failing the lot.
 *
 * A catalogue is a convenience, and one bad row in somebody's index should
 * not take the whole discovery UI away — the install path is unaffected
 * either way, since every entry is re-validated as a manifest when it is
 * actually installed. Entries whose URL is not http(s) are dropped: a
 * `javascript:` bookmark would be pre-filled into a form an admin then
 * submits, which is the one way a catalogue could do harm.
 */
export function readPluginCatalogue(document: unknown): PluginCatalogueEntry[] {
  if (!isRecord(document) || !Array.isArray(document.entries)) return [];
  const entries: PluginCatalogueEntry[] = [];
  for (const row of document.entries.slice(0, 200)) {
    if (!isRecord(row)) continue;
    const { name, displayName, description, manifestUrl, homepage } = row;
    if (typeof name !== "string" || !name) continue;
    if (typeof displayName !== "string" || !displayName) continue;
    if (typeof manifestUrl !== "string" || !isHttpUrl(manifestUrl)) continue;
    entries.push({
      name: name.slice(0, 64),
      displayName: displayName.slice(0, 60),
      description: typeof description === "string" ? description.slice(0, 500) : "",
      manifestUrl,
      homepage: typeof homepage === "string" && isHttpUrl(homepage) ? homepage : undefined,
    });
  }
  return entries;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isHttpUrl(value: string): boolean {
  try {
    const protocol = new URL(value).protocol;
    return protocol === "https:" || protocol === "http:";
  } catch {
    return false;
  }
}
