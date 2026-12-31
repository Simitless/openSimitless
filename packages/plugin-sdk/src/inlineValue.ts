import type { FieldLike } from "./client.js";

export type InlineEditor = "options" | "toggle" | "number" | "date" | "text" | null;

/** How a value is changed where it stands (B170); null for what needs the record's own form. */
export function inlineEditorOf(field: FieldLike): InlineEditor {
  if (["dropdownselect", "valueselect", "buttonselect"].includes(field.kind)) return "options";
  if (["checkbox", "toggle", "checkicon"].includes(field.kind)) return "toggle";
  if (["number", "money", "rating"].includes(field.kind)) return "number";
  if (field.kind === "date") return "date";
  if (field.kind === "text") return "text";
  return null;
}

export function optionsOf(field: FieldLike): string[] {
  return Array.isArray(field.config.options) ? (field.config.options as unknown[]).map(String) : [];
}

/** What somebody typed, as the field stores it; `undefined` when it is not one. */
export function typedValue(editor: InlineEditor, text: string): unknown {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  if (editor !== "number") return trimmed;
  const parsed = Number(trimmed.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : undefined;
}
