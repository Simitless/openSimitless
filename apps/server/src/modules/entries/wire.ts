import type { StoredData, StoredI18n } from "@simitless/core";
import { scrubEntryData } from "./acl";
import { scrubI18n } from "./i18n";
import { fromStorage, i18nFromStorage } from "./storageEncoding";
import type { FieldRow } from "./validate";

/**
 * The one place a stored record becomes the record a client sees.
 *
 * Three things have to happen between the row and the response, and every one
 * of them was being spelled out by hand at each of nineteen call sites:
 *
 *  1. **`type_id` goes back on.** It stopped being a column with M61's
 *     table-per-type (DESIGN-STORAGE.md §3) and never stopped being part of the
 *     record as far as a client is concerned — it is what they hand back on the
 *     next read, edit or delete.
 *  2. **Storage keys become field ids** (`storageEncoding.ts`), because the
 *     wire speaks field ids and storage speaks `a`, `b`, `aa`.
 *  3. **Fields the reader may not see are removed**, from `data` and from every
 *     language of `i18n`.
 *
 * Written out nineteen times, that is nineteen chances to forget step 3 — and
 * nine of those sites did emit `data` without it, which is what this function
 * exists to make impossible. Same argument `storageKeyOf` makes for the storage
 * key: a rule that lives in one function cannot disagree with itself.
 *
 * It is also what makes the `Cell` sweep (DESIGN-FIELD-TYPES.md §10 Q2) a
 * change to one function rather than to nineteen call sites, which is why it
 * lands first and on its own.
 *
 * ## Composed, not reimplemented
 *
 * `scrubEntryData` and `scrubI18n` are called rather than re-derived, and that
 * is load-bearing: **they do not agree about unknown keys.** `scrubEntryData`
 * deletes hidden *known* fields and carries anything else across — a value
 * orphaned by a deleted field survives, for the reason `storageEncoding` gives.
 * `scrubI18n` keeps only readable known fields and drops a language that ends
 * up empty. Whether that difference is right is a separate question from
 * whether this refactor changes behaviour; reimplementing either would have
 * silently answered it.
 *
 * ## What this deliberately does not do
 *
 * It does not touch the *internal* paths. `computeContext`, `recompute`,
 * `enrich` and the formula engine call `fromStorage` directly and must keep
 * doing so: they hand values to plugin hooks, which take the stored value, and
 * they must see fields the *requesting user* cannot — a formula summing a
 * salary column still has to sum it for a reader who may not see it. Scrubbing
 * there would make a computed value depend on who asked for it.
 */

/** A record as it appears in a response. */
export interface WireEntry {
  id: string;
  typeId: string;
  data: Record<string, unknown>;
  i18n?: Record<string, Record<string, unknown>>;
  [key: string]: unknown;
}

/** The columns every record-bearing row has, whatever else it carries. */
export interface StoredRow {
  id: string;
  data: StoredData;
  i18n?: StoredI18n | null;
  [key: string]: unknown;
}

export interface WireOptions {
  fields: FieldRow[];
  typeId: string;
  role: string | undefined;
  /**
   * Carry `i18n`. Off by default because most endpoints never emitted it, and
   * adding it silently would widen what a guest surface returns.
   */
  withI18n?: boolean;
}

/** One stored row → the record a client sees. */
export function toWire<Row extends StoredRow>(row: Row, options: WireOptions): WireEntry {
  const { fields, typeId, role, withI18n = false } = options;
  const { data, i18n, ...rest } = row;
  const wire: WireEntry = {
    ...rest,
    id: row.id,
    typeId,
    data: scrubEntryData(fields, fromStorage(fields, data), role),
  };
  // `i18n` is a branded stored type, so an absent one cannot be spelled `{}`:
  // the empty answer is produced directly rather than round-tripped.
  if (withI18n) wire.i18n = i18n ? scrubI18n(i18nFromStorage(fields, i18n), fields, role) : {};
  return wire;
}

/** Many rows of one type — the shape every list endpoint wants. */
export function toWireList<Row extends StoredRow>(rows: Row[], options: WireOptions): WireEntry[] {
  return rows.map((row) => toWire(row, options));
}
