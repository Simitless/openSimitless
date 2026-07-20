import type { FieldConfig, PluginRegistry } from "@simitless/plugin-sdk";
import type { FieldRow } from "./validate";

/** Field kinds preferred as an entry's human label, in order. */
const LABEL_KINDS = ["text", "identitext", "identicode", "email", "textblock", "url"];

/**
 * Human label for an entry (legacy "display value"): the first non-empty
 * text-ish field, else any field with a non-empty toText, else a short id.
 */
export function displayValueOf(
  fields: FieldRow[],
  data: Record<string, unknown>,
  registry: PluginRegistry,
  entryId: string,
): string {
  const ordered = [
    ...LABEL_KINDS.flatMap((kind) => fields.filter((field) => field.kind === kind)),
    ...fields.filter((field) => !LABEL_KINDS.includes(field.kind)),
  ];
  for (const field of ordered) {
    const value = data[field.id];
    if (value === undefined || value === null) continue;
    const plugin = registry.getFieldType(field.kind);
    const text = plugin?.toText?.(value, (field.config ?? {}) as FieldConfig) ?? "";
    if (text.trim() !== "") return text.slice(0, 120);
  }
  return `#${entryId.slice(0, 8)}`;
}

export const RELATION_KINDS = new Set(["objectselect", "objectsuggest", "multiselect"]);
export const USER_KINDS = new Set(["userselect", "userstags"]);

/** Collect referenced entry ids and user ids from a page of rows. */
export function collectRefIds(
  fields: FieldRow[],
  rows: { data: Record<string, unknown> }[],
): { entryIds: string[]; userIds: string[] } {
  const entryIds = new Set<string>();
  const userIds = new Set<string>();
  for (const row of rows) {
    for (const field of fields) {
      const value = row.data[field.id];
      if (value === undefined || value === null) continue;
      const target = RELATION_KINDS.has(field.kind)
        ? entryIds
        : USER_KINDS.has(field.kind)
          ? userIds
          : null;
      if (!target) continue;
      for (const id of Array.isArray(value) ? value : [value]) {
        if (typeof id === "string") target.add(id);
      }
    }
  }
  return { entryIds: [...entryIds].slice(0, 500), userIds: [...userIds].slice(0, 500) };
}
