import type { StoredData, StoredI18n } from "@simitless/core";
import type { FieldConfig, FieldValue, PluginRegistry } from "@simitless/plugin-sdk";
import { fromStorage, i18nFromStorage, i18nToStorage, toStorage } from "./storageEncoding";
import type { FieldRow } from "./validate";

/**
 * Record values arriving in bulk, put through the same plugin hooks a single
 * write goes through.
 *
 * ## Why this exists
 *
 * Every authoring path runs `prepareEntryData` and `validateEntryData`, and
 * the plugins lean on that: `field-richtext` sanitises HTML in its `normalize`
 * and nowhere else, and `field-url` refuses `javascript:` only in its value
 * schema. The bulk paths — a v1 import, a backup restore — built rows directly
 * and skipped both, which made a `.simitless.zip` with `<img onerror>` in a
 * rich-text field a stored XSS on every public page that showed it.
 *
 * Neither bulk path can simply call `prepareEntryData`. Its create-time hooks
 * (defaults, generated identifiers, computed fields) would *invent* values an
 * import or restore must carry as they were, and `validateEntryData` judges a
 * whole record — a required field left empty in 2016 would cost the entire
 * record rather than the one value. So this is the per-value half of that
 * pipeline only: `normalize`, then `validate`, one value at a time.
 *
 * ## The two policies
 *
 * - **`drop`** (an import from outside): a value its field refuses is left
 *   out and reported. The data came from another system, nothing here ever
 *   accepted it, and an importer that carries unvalidated values is exactly
 *   the bypass this closes. A key no field declares is dropped for the same
 *   reason — there is no plugin to vouch for it.
 * - **`keep`** (a restore of our own snapshot): values are normalised — that
 *   is the half that makes HTML safe — but one that no longer validates is
 *   kept. Every such value was accepted by this platform once; a validation
 *   rule tightened since (a size limit, a narrower range) is a reason to show
 *   it as invalid, which the read path already does, not to delete somebody's
 *   data during the one operation whose job is to bring it back. Unknown keys
 *   are kept too, because `storageEncoding` keeps them on every row.
 *
 * Either way, a value whose `normalize` *throws* is dropped: the hook that
 * would have made it safe did not run, and passing it through would fail open.
 */

export interface DroppedValue {
  fieldId: string;
  kind: string;
  message: string;
}

export interface ImportedData {
  data: Record<string, unknown>;
  dropped: DroppedValue[];
}

export function normalizeImportedData(
  fields: FieldRow[],
  data: Record<string, unknown>,
  registry: PluginRegistry,
  policy: "drop" | "keep",
  /** The workspace's: these are stored values, not anybody's typing (#391). */
  zone: string,
): ImportedData {
  const byId = new Map(fields.map((field) => [field.id, field]));
  // Null prototype: keys come from a file somebody uploaded, and a
  // `__proto__` key assigned into `{}` rewires the object instead of adding
  // a property.
  const out: Record<string, unknown> = Object.create(null);
  const dropped: DroppedValue[] = [];
  for (const [fieldId, raw] of Object.entries(data)) {
    // An absent value is not a value to vet; it is how a record says "empty".
    if (raw === null || raw === undefined) continue;
    const field = byId.get(fieldId);
    const plugin = field ? registry.getFieldType(field.kind) : undefined;
    if (!field || !plugin) {
      if (policy === "keep") out[fieldId] = raw;
      else
        dropped.push({
          fieldId,
          kind: field?.kind ?? "",
          message: field ? `no plugin for kind "${field.kind}"` : "no such field",
        });
      continue;
    }
    const config = (field.config ?? {}) as FieldConfig;
    let value: FieldValue;
    try {
      value = plugin.normalize
        ? plugin.normalize(raw as FieldValue, config, { zone })
        : (raw as FieldValue);
    } catch (error) {
      dropped.push({
        fieldId,
        kind: field.kind,
        message: error instanceof Error ? error.message : "normalize failed",
      });
      continue;
    }
    if (value === null || value === undefined) continue;
    let verdict: { ok: boolean; message?: string };
    try {
      verdict = plugin.validate(value, config);
    } catch {
      verdict = { ok: false, message: "the field could not check this value" };
    }
    if (!verdict.ok && policy === "drop") {
      dropped.push({ fieldId, kind: field.kind, message: verdict.message ?? "invalid value" });
      continue;
    }
    out[fieldId] = value;
  }
  return { data: out, dropped };
}

/**
 * One restored row — data and translations, both storage-keyed — under the
 * `keep` policy.
 *
 * The translations go through too: a rich-text field's German version is
 * rendered by the same Cell as its default, so a map left unvetted would be
 * the same hole one level down.
 *
 * `fields` must carry the storage keys the *restored* app issued. Decoding
 * with those keys means a value is vetted as whichever field will read it
 * back — which is the only question that matters here.
 */
export function normalizeStoredRow(
  fields: FieldRow[],
  row: { data: StoredData; i18n: StoredI18n | null | undefined },
  registry: PluginRegistry,
  zone: string,
): { data: StoredData; i18n: StoredI18n } {
  const vet = (values: Record<string, unknown>) =>
    normalizeImportedData(fields, values, registry, "keep", zone).data;
  const data = toStorage(fields, vet(fromStorage(fields, row.data)));
  const translations = row.i18n ? i18nFromStorage(fields, row.i18n) : {};
  const i18n = i18nToStorage(
    fields,
    Object.fromEntries(
      Object.entries(translations).map(([lang, values]) => [lang, vet(values ?? {})]),
    ),
  );
  return { data, i18n };
}
