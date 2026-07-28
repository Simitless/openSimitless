import type { FieldConfig, PluginRegistry } from "@simitless/plugin-sdk";
import { canReadField } from "./acl";
import type { FieldRow } from "./validate";

/**
 * M58 per-record multilingual content (legacy `i18n.<lang>.<field>`).
 *
 * The entry's `data` holds the app's **default-language** values — filters,
 * search, formulas and display keep working untouched. Translations live in
 * a sibling map keyed lang → fieldId → value, only for fields marked
 * translatable (`config.i18n: true`) and languages the app declares
 * (`application.config.contentLangs`).
 *
 * Resolution chain (legacy behaviour): requested language → default. A blank
 * translation falls back rather than blanking the page.
 */

export type EntryI18n = Record<string, Record<string, unknown>>;

export function translatableFieldIds(fields: FieldRow[]): Set<string> {
  return new Set(
    fields
      .filter((field) => (field.config as { i18n?: boolean } | null)?.i18n === true)
      .map((field) => field.id),
  );
}

/** Content languages an application declares (beyond its default). */
export function contentLangsOf(appConfig: unknown): string[] {
  const langs = (appConfig as { contentLangs?: unknown } | null)?.contentLangs;
  return Array.isArray(langs)
    ? langs.filter((lang): lang is string => typeof lang === "string" && lang !== "")
    : [];
}

/**
 * Validate an incoming translations patch and merge it over the stored map.
 * Patch semantics per language: null/undefined clears a translation, other
 * values must pass the field's own validator (a French number is still a
 * number). Unknown languages and non-translatable fields are refused.
 */
export function mergeI18nPatch(
  existing: EntryI18n,
  patch: EntryI18n,
  fields: FieldRow[],
  registry: PluginRegistry,
  allowedLangs: string[],
): { i18n: EntryI18n; errors: { fieldId: string; message: string }[] } {
  const errors: { fieldId: string; message: string }[] = [];
  const translatable = translatableFieldIds(fields);
  const next: EntryI18n = { ...existing };
  for (const [lang, values] of Object.entries(patch)) {
    if (!allowedLangs.includes(lang)) {
      errors.push({ fieldId: "", message: `"${lang}" is not one of the app's content languages` });
      continue;
    }
    const langMap = { ...(next[lang] ?? {}) };
    for (const [fieldId, value] of Object.entries(values)) {
      const field = fields.find((candidate) => candidate.id === fieldId);
      if (!field || !translatable.has(fieldId)) {
        errors.push({ fieldId, message: "field is not translatable" });
        continue;
      }
      if (value === null || value === undefined) {
        delete langMap[fieldId];
        continue;
      }
      const plugin = registry.getFieldType(field.kind);
      const verdict = plugin?.validate(value as never, (field.config ?? {}) as FieldConfig);
      if (verdict && !verdict.ok) {
        errors.push({ fieldId, message: `${lang}: ${verdict.message ?? "invalid value"}` });
        continue;
      }
      langMap[fieldId] = value;
    }
    if (Object.keys(langMap).length > 0) next[lang] = langMap;
    else delete next[lang];
  }
  return { i18n: next, errors };
}

/**
 * Overlay a language onto the default data (public pages, exports). Only
 * translatable fields are overlaid, and only where a translation exists.
 */
export function resolveEntryData(
  data: Record<string, unknown>,
  i18n: Record<string, Record<string, unknown>> | null | undefined,
  lang: string | undefined,
  fields: FieldRow[],
): Record<string, unknown> {
  if (!lang) return data;
  const langMap = (i18n as EntryI18n | null)?.[lang];
  if (!langMap) return data;
  const translatable = translatableFieldIds(fields);
  const resolved = { ...data };
  for (const [fieldId, value] of Object.entries(langMap)) {
    if (!translatable.has(fieldId)) continue;
    if (value === undefined || value === null || value === "") continue;
    resolved[fieldId] = value;
  }
  return resolved;
}

/** Select-family kinds whose option labels can carry translations (M58 P2). */
export const OPTION_LABELLED_KINDS = new Set([
  "dropdownselect",
  "valueselect",
  "buttonselect",
  "carouselselect",
  "namedselect",
  "indexselect",
  "multinamedselect",
  "categoriestags",
  "valuesuggest",
]);

/**
 * M58 P2 — translated select-option labels on the public read path: a
 * field's config may carry `optionLabels: { lang: { value: label } }`; when
 * a language is requested, matching stored values display as their
 * translated label. Display-only — stored values and the submit form keep
 * the default-language options.
 */
export function translateOptionLabels(
  data: Record<string, unknown>,
  fields: FieldRow[],
  lang: string | undefined,
): Record<string, unknown> {
  if (!lang) return data;
  let out = data;
  for (const field of fields) {
    if (!OPTION_LABELLED_KINDS.has(field.kind)) continue;
    const labels = (
      field.config as { optionLabels?: Record<string, Record<string, unknown>> } | null
    )?.optionLabels?.[lang];
    if (!labels) continue;
    const value = out[field.id];
    const translate = (item: unknown) =>
      typeof item === "string" && typeof labels[item] === "string" ? labels[item] : item;
    const next = Array.isArray(value) ? value.map(translate) : translate(value);
    const changed = Array.isArray(value)
      ? (next as unknown[]).some((item, index) => item !== value[index])
      : next !== value;
    if (changed) {
      if (out === data) out = { ...data };
      out[field.id] = next;
    }
  }
  return out;
}

/**
 * Field-ACL scrub for the translations map: a role that cannot read a field
 * must not read its translations either (same rule `scrubEntryData` applies
 * to the default-language data).
 */
/**
 * M58 P2 — flatten translations into synthetic export columns: each
 * translatable field gets one extra "Name (lang)" column per declared
 * content language, valued from the row's (already-scrubbed) i18n map.
 * With no declared languages or no translatable fields, everything passes
 * through untouched.
 */
export function withTranslationColumns(
  fields: FieldRow[],
  rows: { data: Record<string, unknown>; i18n?: EntryI18n }[],
  contentLangs: string[],
): { fields: FieldRow[]; rows: { data: Record<string, unknown> }[] } {
  const translatable = fields.filter(
    (field) => (field.config as { i18n?: boolean } | null)?.i18n === true,
  );
  if (contentLangs.length === 0 || translatable.length === 0)
    return { fields, rows: rows.map(({ data }) => ({ data })) };
  const extra: FieldRow[] = contentLangs.flatMap((lang) =>
    translatable.map((field) => ({
      id: `${field.id}@${lang}`,
      kind: field.kind,
      name: `${field.name} (${lang})`,
      config: field.config,
    })),
  );
  return {
    fields: [...fields, ...extra],
    rows: rows.map((row) => ({
      data: {
        ...row.data,
        ...Object.fromEntries(
          contentLangs.flatMap((lang) =>
            translatable
              .map((field) => [`${field.id}@${lang}`, row.i18n?.[lang]?.[field.id]] as const)
              .filter(([, value]) => value !== undefined && value !== null && value !== ""),
          ),
        ),
      },
    })),
  };
}

/**
 * Hide translations of fields the role cannot read.
 *
 * Takes the **application shape** (keyed by field id), not the stored one. The
 * parameter used to be `unknown`, which would have let a caller pass the raw
 * column straight through once values moved to storage keys — the compiler
 * would have been silent and every translation would have come back under a
 * key no client recognises.
 */
export function scrubI18n(
  i18n: EntryI18n,
  fields: FieldRow[],
  role: string | undefined,
): EntryI18n {
  const readable = new Set(
    fields.filter((field) => canReadField(field, role)).map((field) => field.id),
  );
  const scrubbed: EntryI18n = {};
  for (const [lang, values] of Object.entries(i18n ?? {})) {
    const kept = Object.fromEntries(
      Object.entries(values).filter(([fieldId]) => readable.has(fieldId)),
    );
    if (Object.keys(kept).length > 0) scrubbed[lang] = kept;
  }
  return scrubbed;
}
