import type { FieldConfig, PluginRegistry } from "@simitless/plugin-sdk";
import type { FieldRow } from "./validate";

/** Field kinds preferred as an entry's human label, in order. */
const LABEL_KINDS = ["text", "identitext", "identicode", "email", "textblock", "url"];

/**
 * Human label for an entry (legacy "display value").
 *
 * When the object type's config names label fields (`displayFields`, the
 * legacy `displ` array), the label is those fields' values in the configured
 * order, joined with spaces. Otherwise it falls back to the heuristic: the
 * first non-empty text-ish field, else any field with a non-empty toText,
 * else a short id.
 */
export function displayValueOf(
  fields: FieldRow[],
  data: Record<string, unknown>,
  registry: PluginRegistry,
  entryId: string,
  /** The workspace's: a label is text the server writes (B110's first rule). */
  zone: string,
  typeConfig?: Record<string, unknown>,
): string {
  const picked = Array.isArray(typeConfig?.displayFields)
    ? (typeConfig.displayFields as unknown[]).filter((id) => typeof id === "string")
    : [];
  if (picked.length > 0) {
    const parts: string[] = [];
    for (const id of picked) {
      const field = fields.find((candidate) => candidate.id === id);
      if (!field) continue; // deleted field: ignore rather than break the label
      const value = data[field.id];
      if (value === undefined || value === null) continue;
      const plugin = registry.getFieldType(field.kind);
      const text = plugin?.toText?.(value, (field.config ?? {}) as FieldConfig, { zone }) ?? "";
      if (text.trim() !== "") parts.push(text.trim());
    }
    if (parts.length > 0) return parts.join(" ").slice(0, 120);
    // All configured fields empty on this row: fall through to the heuristic.
  }
  const ordered = [
    ...LABEL_KINDS.flatMap((kind) => fields.filter((field) => field.kind === kind)),
    ...fields.filter((field) => !LABEL_KINDS.includes(field.kind)),
  ];
  for (const field of ordered) {
    const value = data[field.id];
    if (value === undefined || value === null) continue;
    const plugin = registry.getFieldType(field.kind);
    const text = plugin?.toText?.(value, (field.config ?? {}) as FieldConfig, { zone }) ?? "";
    if (text.trim() !== "") return text.slice(0, 120);
  }
  return `#${entryId.slice(0, 8)}`;
}

export const RELATION_KINDS = new Set(["objectselect", "objectsuggest", "multiselect"]);
export const USER_KINDS = new Set(["userselect", "userstags"]);

/**
 * Target types whose labels want the parent's label in front (B30, legacy
 * showfullLink): the referring relation field says so via `config.fullPath`.
 */
export function fullPathTypeIds(fields: FieldRow[]): Set<string> {
  const out = new Set<string>();
  for (const field of fields) {
    if (!RELATION_KINDS.has(field.kind)) continue;
    if ((field.config as { fullPath?: unknown } | null)?.fullPath !== true) continue;
    const target = targetTypeIdOf(field);
    if (target !== null) out.add(target);
  }
  return out;
}

/**
 * The table a relation field points at.
 *
 * Every relation kind records `config.targetTypeId` when the field is created,
 * so a relation VALUE — a bare entry id — never has to be looked up to find
 * out where it lives: the field beside it already says. That is what let
 * DESIGN-STORAGE.md §10 Q3 keep `entry_index` dropped, and what keeps relation
 * values undenormalised (a copied type id would go stale the day a table is
 * re-parented; this cannot).
 *
 * Null for a relation field whose config predates or lost its target: the
 * reference is then unresolvable, and the caller shows the raw id rather than
 * guessing at a table.
 */
export function targetTypeIdOf(field: FieldRow): string | null {
  if (!RELATION_KINDS.has(field.kind)) return null;
  const target = (field.config as { targetTypeId?: unknown } | null)?.targetTypeId;
  return typeof target === "string" && target !== "" ? target : null;
}

/** How many referenced ids one page resolves, per kind of reference. */
const MAX_REFS = 500;

/**
 * Referenced ids from a page of rows: entry ids **grouped by the table they
 * live in**, and user ids.
 *
 * Grouped rather than pooled because a pooled set has no table to be read
 * from. Grouping also removes the quieter hazard the pooled version carried:
 * every caller then decoded the referenced rows with the *reading* type's
 * fields, which compiles perfectly and maps values to the wrong fields. With a
 * group per type, the fields to decode with are never in doubt.
 */
/**
 * The bare value behind a possibly Cell-enveloped map entry.
 *
 * Since the M62 sweep the *wire* shape carries `{ kind, value }` per field
 * while the internal decoded shape carries the value bare — and this module
 * is called with both. Reading `.value` off a Cell here is what keeps
 * `collectRefIds` shape-agnostic; without it, every wire-shaped caller's
 * relation ids fail the `typeof id === "string"` check and the refs map
 * comes back silently empty.
 */
function bareValue(value: unknown): unknown {
  if (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    "kind" in value &&
    "value" in value
  ) {
    return (value as { value: unknown }).value;
  }
  return value;
}

export function collectRefIds(
  fields: FieldRow[],
  rows: { data: Record<string, unknown> }[],
): { entryIdsByType: Map<string, string[]>; userIds: string[] } {
  const byType = new Map<string, Set<string>>();
  const userIds = new Set<string>();
  let entryCount = 0;
  for (const row of rows) {
    for (const field of fields) {
      const value = bareValue(row.data[field.id]);
      if (value === undefined || value === null) continue;
      const targetTypeId = targetTypeIdOf(field);
      const isUser = USER_KINDS.has(field.kind);
      if (targetTypeId === null && !isUser) continue;
      for (const id of Array.isArray(value) ? value : [value]) {
        if (typeof id !== "string") continue;
        if (isUser) {
          if (userIds.size < MAX_REFS) userIds.add(id);
          continue;
        }
        let group = byType.get(targetTypeId!);
        if (!group) {
          group = new Set();
          byType.set(targetTypeId!, group);
        }
        if (!group.has(id) && entryCount < MAX_REFS) {
          group.add(id);
          entryCount++;
        }
      }
    }
  }
  return {
    entryIdsByType: new Map([...byType].map(([typeId, ids]) => [typeId, [...ids]])),
    userIds: [...userIds],
  };
}
