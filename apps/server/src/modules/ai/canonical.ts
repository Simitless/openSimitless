import { createHash } from "node:crypto";

/**
 * The canonical form of an app's structure — M37 phase 0.
 *
 * The corpus M37 needs is *structure*: which field kinds occur together, what
 * tables get called, how relations are shaped. Two apps that are structurally
 * the same must look the same to a model, and today they do not: ids differ
 * per app, arrays arrive in insertion order, and names differ in case and
 * accents. Left alone, a model would learn that `typ_01j…` predicts
 * `typ_01j…` and nothing else.
 *
 * ## What is normalised, and what deliberately is not
 *
 * Normalised here: **ids** (dropped and replaced by positional references),
 * **ordering** (sorted by a stable key), **case and accents** in names, and
 * **whitespace**. All four are noise that cannot be recovered later anyway —
 * an id is meaningless outside its own database, and nothing downstream can
 * reconstruct the original array order.
 *
 * **Not** normalised: lemmatisation and stemming, which the roadmap's phase-0
 * sketch asks for. That is a deliberate departure. "Invoices" → "invoice"
 * needs per-language rules, and this platform runs in twelve locales — a
 * crude English plural-strip would be wrong for the majority of the corpus
 * and, worse, *irreversibly* wrong: the original token is gone and no later
 * pass can recover it. Stemming is a modelling decision, revisable at
 * training time when there is a corpus to try it against; case and ids are
 * not decisions at all. Collection should destroy only what is certainly
 * noise.
 *
 * ## What never gets here
 *
 * No record data, ever. This walks a *definition* — types, kinds, names,
 * config keys — which is the schema a maker wrote, not anything anybody
 * entered. `config` values are dropped rather than kept, because a default
 * value or a filter can quote real content; only the *keys* survive, which is
 * what says "this field was configured with options" without saying what they
 * were.
 */

/** A type in canonical form: no id, no ordering, no case. */
export interface CanonicalType {
  kind: string;
  name: string;
  /** Index of the parent in the canonical array, or null for a root. */
  parent: number | null;
  /** Which config keys were set — never their values. */
  configKeys: string[];
}

export interface CanonicalDefinition {
  name: string;
  labels: string[];
  types: CanonicalType[];
}

/** Anything shaped enough like a definition to canonicalise. */
interface DefinitionLike {
  name?: unknown;
  labels?: unknown;
  types?: unknown;
}

interface TypeLike {
  id?: unknown;
  parentId?: unknown;
  kind?: unknown;
  name?: unknown;
  config?: unknown;
}

/**
 * Lower-case, accent-folded, single-spaced.
 *
 * The same fold `standardiseFileName` uses, and for the same reason: `Résumé`
 * and `resume` are the same word to anything that will read this, and the
 * difference is an accident of how somebody typed it.
 */
export function normaliseName(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .normalize("NFKD")
    .replaceAll(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replaceAll(/\s+/g, " ")
    .trim();
}

/**
 * The canonical form of a definition.
 *
 * Types are sorted by (kind, name, parent name) rather than by their stored
 * `sortOrder`: the order a maker dragged their fields into is presentation,
 * and two identical schemas built in a different order must not read as two
 * different structures. Parents are resolved to indices *after* sorting, so
 * the reference survives the reordering.
 */
export function canonicalDefinition(definition: DefinitionLike): CanonicalDefinition {
  const rawTypes = Array.isArray(definition.types) ? (definition.types as TypeLike[]) : [];
  const nameById = new Map<string, string>();
  for (const type of rawTypes)
    if (typeof type?.id === "string") nameById.set(type.id, normaliseName(type.name));

  const prepared = rawTypes.map((type) => ({
    kind: typeof type?.kind === "string" ? type.kind : "",
    name: normaliseName(type?.name),
    parentId: typeof type?.parentId === "string" ? type.parentId : null,
    parentName: typeof type?.parentId === "string" ? (nameById.get(type.parentId) ?? "") : "",
    configKeys:
      type?.config && typeof type.config === "object" && !Array.isArray(type.config)
        ? Object.keys(type.config as Record<string, unknown>).sort()
        : [],
  }));

  // Sorted before parents are resolved, so an index means something stable.
  prepared.sort(
    (a, b) =>
      a.kind.localeCompare(b.kind) ||
      a.parentName.localeCompare(b.parentName) ||
      a.name.localeCompare(b.name),
  );

  const indexById = new Map<string, number>();
  rawTypes.forEach((type) => {
    if (typeof type?.id !== "string") return;
    const position = prepared.findIndex(
      (candidate) =>
        candidate.kind === (typeof type.kind === "string" ? type.kind : "") &&
        candidate.name === normaliseName(type.name) &&
        candidate.parentId === (typeof type.parentId === "string" ? type.parentId : null),
    );
    if (position >= 0) indexById.set(type.id, position);
  });

  return {
    name: normaliseName(definition.name),
    labels: (Array.isArray(definition.labels) ? definition.labels : [])
      .map((label) => normaliseName(label))
      .filter(Boolean)
      .sort(),
    types: prepared.map((type) => ({
      kind: type.kind,
      name: type.name,
      parent: type.parentId === null ? null : (indexById.get(type.parentId) ?? null),
      configKeys: type.configKeys,
    })),
  };
}

/**
 * A stable fingerprint of a structure.
 *
 * Two apps that differ only by ids, ordering, case or accents hash the same,
 * which is what makes "how many *distinct* structures has the corpus seen"
 * answerable at all — without it, every app is unique and the count is just
 * the number of apps.
 *
 * `JSON.stringify` over the canonical form is safe as a hash input precisely
 * because that form has no key order left to vary: every array is sorted and
 * every object is built here with its keys in source order.
 */
export function definitionHash(definition: DefinitionLike): string {
  return createHash("sha256")
    .update(JSON.stringify(canonicalDefinition(definition)))
    .digest("hex");
}

/**
 * The kinds a table's fields use, sorted and de-duplicated — the context a
 * field-suggestion model conditions on.
 *
 * Separate from the whole definition because the high-frequency question is
 * "given this table, what field comes next", and that needs one table's
 * shape rather than an app's.
 */
export function tableContext(
  definition: DefinitionLike,
  tableId: string,
): { table: string; kinds: string[] } | null {
  const rawTypes = Array.isArray(definition.types) ? (definition.types as TypeLike[]) : [];
  const table = rawTypes.find((type) => type?.id === tableId);
  if (!table) return null;
  const kinds = rawTypes
    .filter((type) => type?.parentId === tableId && typeof type.kind === "string")
    .map((type) => type.kind as string)
    .sort();
  return { table: normaliseName(table.name), kinds: [...new Set(kinds)] };
}
