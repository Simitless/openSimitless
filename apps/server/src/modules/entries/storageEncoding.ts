import type { StoredData, StoredI18n } from "@simitless/core";
import type { FieldRow } from "./validate";

/**
 * Translating record data between the two key spaces it lives in.
 *
 * **Wire and application code key values by field id.** A 28-character TypeID
 * is what the API accepts, what a plugin sees, and what a filter names.
 *
 * **Storage keys values by `storage_key`** — `a`, `b`, … `aa` — because JSONB
 * repeats every key name in every row. Measured in DESIGN-STORAGE.md §4: the
 * same 500k rows × 5 fields take **144 MB** keyed by field id and **74 MB**
 * keyed by short keys. Roughly half the table was field-id strings.
 *
 * Keys are issued once per field and never reused, even after the field is
 * deleted (M61 step 1), so a value orphaned in an old row can never be read as
 * a different field's value.
 *
 * ## Why translation is total, and unknown keys are kept
 *
 * Both directions pass through **every** key, and anything without a mapping is
 * carried across unchanged rather than dropped. That is deliberate: a row
 * written before a field's key was issued, or after a field was deleted, still
 * round-trips instead of quietly losing data. Dropping unmapped keys would make
 * this function a data-loss bug that only shows up on old rows.
 *
 * A field with no `storageKey` is passed through under its field id, so a
 * database mid-backfill reads and writes correctly in both encodings.
 */

/** Field id → storage key, skipping fields that have not been issued one. */
function encodeMap(fields: FieldRow[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const field of fields) {
    if (field.storageKey) map.set(field.id, field.storageKey);
  }
  return map;
}

/** Storage key → field id. */
function decodeMap(fields: FieldRow[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const field of fields) {
    if (field.storageKey) map.set(field.storageKey, field.id);
  }
  return map;
}

function remap(
  data: Record<string, unknown>,
  mapping: Map<string, string>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    out[mapping.get(key) ?? key] = value;
  }
  return out;
}

/** Application shape (keyed by field id) → stored shape (keyed by storage key). */
export function toStorage(fields: FieldRow[], data: Record<string, unknown>): StoredData {
  return remap(data, encodeMap(fields)) as unknown as StoredData;
}

/** Stored shape → application shape. */
export function fromStorage(fields: FieldRow[], data: StoredData): Record<string, unknown> {
  return remap(data as unknown as Record<string, unknown>, decodeMap(fields));
}

/**
 * The same translation for the per-language translations map, which is one
 * level deeper: `{ [lang]: { [fieldId]: value } }`.
 */
export function i18nToStorage(
  fields: FieldRow[],
  i18n: Record<string, Record<string, unknown>>,
): StoredI18n {
  const mapping = encodeMap(fields);
  return Object.fromEntries(
    Object.entries(i18n).map(([lang, values]) => [lang, remap(values, mapping)]),
  ) as unknown as StoredI18n;
}

export function i18nFromStorage(
  fields: FieldRow[],
  i18n: StoredI18n,
): Record<string, Record<string, unknown>> {
  const mapping = decodeMap(fields);
  return Object.fromEntries(
    Object.entries(i18n as unknown as Record<string, Record<string, unknown>>).map(
      ([lang, values]) => [lang, remap(values, mapping)],
    ),
  );
}

/**
 * The JSONB key a field's value is stored under.
 *
 * Every SQL expression that reaches into `data` — filters, sorts, expression
 * indexes, unique checks — goes through this rather than naming the field id
 * itself. They must agree byte for byte: a filter compiled against one key
 * space and a sort compiled against the other do not error, they quietly
 * disagree and return the wrong rows. One function is what makes that
 * impossible.
 *
 * Values were keyed by field id until M61 step 3; migration 0030 rewrote the
 * existing rows and this returns the short key from then on. A field with no
 * key issued yet falls back to its id, so a database mid-backfill reads and
 * writes correctly in both encodings.
 */
export function storageKeyOf(field: Pick<FieldRow, "id" | "storageKey">): string {
  return field.storageKey ?? field.id;
}

/**
 * Treat a plain object as stored data.
 *
 * For tests and for the two places that read the column through an untyped
 * shape. Deliberately named to be conspicuous in review: every use is a claim
 * that the object really is keyed by storage key, which the compiler cannot
 * check.
 */
export function asStored(data: Record<string, unknown>): StoredData {
  return data as unknown as StoredData;
}
