import type { StoredData, StoredI18n } from "@simitless/core";
import { type Cell, cell, invalidCell, type PluginRegistry } from "@simitless/plugin-sdk";
import { scrubEntryData } from "./acl";
import { resolveEntryData, scrubI18n, translateOptionLabels } from "./i18n";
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
  data: Record<string, Cell>;
  i18n?: Record<string, Record<string, Cell>>;
  [key: string]: unknown;
}

/**
 * Values become {@link Cell}s here, and only here.
 *
 * Each carries its field's `kind`, which is what makes a consumer's `switch`
 * narrow (design §2) and the API document's union discriminable (§6). A value
 * that does not parse against its kind becomes an {@link InvalidCell} rather
 * than an error: §10 Q4 requires a read to return something the UI can render,
 * so one bad cell degrades itself and the request still succeeds.
 *
 * A key with no field — a value orphaned by a deleted field, which
 * `storageEncoding` deliberately carries across — has no kind to tag it with.
 * It is emitted as an invalid cell of kind `""` saying so, rather than being
 * dropped (data loss on old rows) or passed through bare (a value that is not
 * a cell, in a map the document promises is all cells).
 */
export function toCells(
  data: Record<string, unknown>,
  fields: FieldRow[],
  registry: PluginRegistry,
): Record<string, Cell> {
  const kindOf = new Map(fields.map((field) => [field.id, field]));
  const out: Record<string, Cell> = {};
  for (const [fieldId, value] of Object.entries(data)) {
    const field = kindOf.get(fieldId);
    if (!field) {
      out[fieldId] = invalidCell("", value, "no field with this id on this table");
      continue;
    }
    if (value === null || value === undefined) {
      out[fieldId] = cell(field.kind, value ?? null);
      continue;
    }
    const plugin = registry.getFieldType(field.kind);
    // No plugin for the kind is a deployment fact, not a bad value: say so
    // rather than claiming the value is invalid.
    if (!plugin) {
      out[fieldId] = cell(field.kind, value);
      continue;
    }
    const verdict = plugin.validate(value, (field.config ?? {}) as Record<string, unknown>);
    out[fieldId] = verdict.ok
      ? cell(field.kind, value)
      : invalidCell(field.kind, value, verdict.message ?? "invalid value");
  }
  return out;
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
  /** Needed to tag each value with its kind and to spot one that no longer parses. */
  registry: PluginRegistry;
  /**
   * Carry `i18n`. Off by default because most endpoints never emitted it, and
   * adding it silently would widen what a guest surface returns.
   */
  withI18n?: boolean;
  /**
   * M58 P2 — serve `data` already resolved to this content language:
   * translated values replace defaults where they exist, and select-option
   * labels display translated. The caller validates the language against the
   * app's declared list; this only applies it. Resolution happens AFTER the
   * ACL scrub on the same field set, so a translation can never widen what a
   * role reads — and mutually exclusive in spirit with `withI18n`, which is
   * for editors that want the languages side by side rather than merged.
   */
  lang?: string;
}

/** One stored row → the record a client sees. */
export function toWire<Row extends StoredRow>(row: Row, options: WireOptions): WireEntry {
  const { fields, typeId, role, registry, withI18n = false, lang } = options;
  const { data, i18n, ...rest } = row;
  const scrubbed = scrubEntryData(fields, fromStorage(fields, data), role);
  // The translations are scrubbed with the SAME rule before resolving:
  // `resolveEntryData` writes every translated key into the map, so handing
  // it the raw i18n would resurrect a hidden field out of its translation —
  // wire.test.ts pins exactly that, and caught it on the first run.
  const resolved = lang
    ? translateOptionLabels(
        resolveEntryData(
          scrubbed,
          i18n ? scrubI18n(i18nFromStorage(fields, i18n), fields, role) : undefined,
          lang,
          fields,
        ),
        fields,
        lang,
      )
    : scrubbed;
  const wire: WireEntry = {
    ...rest,
    id: row.id,
    typeId,
    data: toCells(resolved, fields, registry),
  };
  // `i18n` is a branded stored type, so an absent one cannot be spelled `{}`:
  // the empty answer is produced directly rather than round-tripped.
  if (withI18n) {
    const scrubbed = i18n ? scrubI18n(i18nFromStorage(fields, i18n), fields, role) : {};
    wire.i18n = Object.fromEntries(
      Object.entries(scrubbed).map(([lang, values]) => [lang, toCells(values, fields, registry)]),
    );
  }
  return wire;
}

/** Many rows of one type — the shape every list endpoint wants. */
export function toWireList<Row extends StoredRow>(rows: Row[], options: WireOptions): WireEntry[] {
  return rows.map((row) => toWire(row, options));
}
