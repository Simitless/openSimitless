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
export function toStorage(
  fields: FieldRow[],
  data: Record<string, unknown>,
): Record<string, unknown> {
  return remap(data, encodeMap(fields));
}

/** Stored shape → application shape. */
export function fromStorage(
  fields: FieldRow[],
  data: Record<string, unknown>,
): Record<string, unknown> {
  return remap(data, decodeMap(fields));
}

/**
 * The same translation for the per-language translations map, which is one
 * level deeper: `{ [lang]: { [fieldId]: value } }`.
 */
export function i18nToStorage(
  fields: FieldRow[],
  i18n: Record<string, Record<string, unknown>>,
): Record<string, Record<string, unknown>> {
  const mapping = encodeMap(fields);
  return Object.fromEntries(
    Object.entries(i18n).map(([lang, values]) => [lang, remap(values, mapping)]),
  );
}

export function i18nFromStorage(
  fields: FieldRow[],
  i18n: Record<string, Record<string, unknown>>,
): Record<string, Record<string, unknown>> {
  const mapping = decodeMap(fields);
  return Object.fromEntries(
    Object.entries(i18n).map(([lang, values]) => [lang, remap(values, mapping)]),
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
 * **It still returns the field id, and that is deliberate.** Stored values are
 * keyed by field id today. Switching to short keys has to be atomic across
 * every write path in the server — a single missed writer would store one
 * record in the old encoding and every read of it would report its fields as
 * empty, which is silent and survives a code review. Establishing the chokepoint
 * first means the flip is this one line plus that sweep, and cannot leave the
 * SQL paths disagreeing with each other in the meantime.
 *
 * The `toStorage`/`fromStorage` translation above is finished and tested; it is
 * the writers that still have to be converted.
 */
export function storageKeyOf(field: Pick<FieldRow, "id" | "storageKey">): string {
  return field.id;
}
