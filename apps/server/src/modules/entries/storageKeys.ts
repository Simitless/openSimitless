/**
 * M61 step 1 — short JSONB storage keys.
 *
 * JSONB repeats key names in every row, and field ids are 28-character
 * TypeIDs, so keying values by field id spends about half the table on the
 * same strings: measured at 500k rows x 5 fields, 144 MB by field id against
 * 74 MB by `a`..`e`.
 *
 * Every field now carries a short key (`types.storage_key`), issued once and
 * never reused. **Values are not yet written under it** — flipping the
 * encoding means rewriting every read and write of record data, which is the
 * same sweep the table-per-type step performs, so the two are done together
 * (DESIGN-STORAGE.md §9). This module owns the key algebra those steps build
 * on; `issueStorageKey.ts` hands out the keys.
 */

/**
 * The next free storage key for a table, given the keys its fields already
 * hold. Keys are bijective base-26 (`a`…`z`, `aa`…`zz`, …) so they stay short
 * and human-readable in a psql session.
 *
 * Never reuses a key belonging to a deleted field: the caller passes every key
 * the table has *ever* issued (see `types.config.keyHighWater`), because a
 * reused key would make orphaned values in old rows read as the new field.
 */
export function nextStorageKey(highWater: number): string {
  let n = highWater + 1; // 1-based: 1 -> "a"
  let key = "";
  while (n > 0) {
    const remainder = (n - 1) % 26;
    key = String.fromCharCode(97 + remainder) + key;
    n = Math.floor((n - 1) / 26);
  }
  return key;
}

/** Decode a storage key back to its ordinal (inverse of {@link nextStorageKey}). */
export function storageKeyOrdinal(key: string): number {
  let n = 0;
  for (const char of key) n = n * 26 + (char.charCodeAt(0) - 96);
  return n;
}
