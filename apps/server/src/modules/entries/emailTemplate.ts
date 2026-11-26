import type { PluginRegistry } from "@simitless/plugin-sdk";
import type { FieldRow } from "./validate";

/**
 * Replace {{fieldId}} placeholders in email templates with the entry's
 * plain-text values (each plugin's toText). Unknown ids render empty.
 */
export function fillTemplate(
  template: string,
  fields: FieldRow[],
  data: Record<string, unknown>,
  registry: PluginRegistry,
  /** The workspace's: an email is text the server writes (B110, #393). */
  zone: string,
): string {
  return template.replaceAll(/\{\{([^}]+)\}\}/g, (_, rawId: string) => {
    const field = fields.find((candidate) => candidate.id === rawId.trim());
    if (!field) return "";
    const value = data[field.id];
    if (value === undefined || value === null) return "";
    const plugin = registry.getFieldType(field.kind);
    return plugin?.toText?.(value, (field.config ?? {}) as never, { zone }) ?? String(value);
  });
}
