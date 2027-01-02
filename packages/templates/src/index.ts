/**
 * @simitless/templates — the open-source starter-app catalog (M21).
 *
 * 69 ready-made application definitions, 68 of them migrated from the legacy
 * Simitless model catalogue, in the `.simitless.json` definition format (v1). Ships with
 * the AGPL platform so a fresh install has useful apps to start from — instantiated
 * through the normal application-import path (ids are remapped on import).
 *
 * The migrated ones carry SCHEMA only (tables + fields) — no records, no S3
 * icons, no computed-field formulas. See scripts/build-catalog.mjs for the ETL.
 * `sales-and-tenders` was written by hand (B175) and has views, a dashboard,
 * formulas and example records.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const catalogDir = join(dirname(fileURLToPath(import.meta.url)), "..", "catalog");
const iconsDir = join(catalogDir, "icons");

export interface TemplateSummary {
  slug: string;
  name: string;
  description: string;
  /** Emoji fallback (used when there is no branded image). */
  icon: string;
  /** True when a branded icon image exists (served at /api/templates/:slug/icon). */
  image: boolean;
  tables: number;
  fields: number;
  view: string;
  english: boolean;
  /** Example records it comes with, where it has any. */
  records?: number;
}

let cachedIndex: TemplateSummary[] | null = null;

/** The catalog manifest (metadata for every template), sorted by name. */
export function listTemplates(): TemplateSummary[] {
  if (!cachedIndex) {
    const raw: Omit<TemplateSummary, "image">[] = JSON.parse(
      readFileSync(join(catalogDir, "index.json"), "utf8"),
    );
    cachedIndex = raw.map((t) => ({ ...t, image: existsSync(join(iconsDir, `${t.slug}.webp`)) }));
  }
  return cachedIndex;
}

/** Absolute path to a template's branded icon (webp), or null if none/unsafe. */
export function getTemplateIconPath(slug: string): string | null {
  if (!isSafeSlug(slug)) return null;
  const path = join(iconsDir, `${slug}.webp`);
  return existsSync(path) ? path : null;
}

/**
 * A slug is safe if it only holds the characters the ETL emits. This is the
 * sole guard between a URL param and readFileSync/createReadStream on the
 * template files, so it MUST reject anything that could escape the catalog
 * directory (path separators, `.`, `..`, null bytes, absolute paths). Exported
 * for the regression test that guards against a future relaxation.
 */
export function isSafeSlug(slug: string): boolean {
  return /^[a-z0-9-]{1,60}$/.test(slug);
}

/**
 * The full `.simitless.json` definition for a template, or null if unknown.
 * Returns an opaque object — the caller validates it against definitionSchema
 * (the import route already does).
 */
export function getTemplateDefinition(slug: string): unknown | null {
  if (!isSafeSlug(slug)) return null;
  try {
    return JSON.parse(readFileSync(join(catalogDir, `${slug}.simitless.json`), "utf8"));
  } catch {
    return null;
  }
}
