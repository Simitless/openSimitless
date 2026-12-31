import type { FieldConfig, PluginRegistry } from "@simitless/plugin-sdk";
import type { FieldRow } from "../entries/validate";

export interface SyncableConnector {
  id: string;
  workspaceId: string;
  appId: string;
  typeId: string;
  kind: string;
  config: Record<string, unknown>;
}

/**
 * What two match values are compared by: the value as its field stores it (a
 * text field may trim or change case), and an address without regard to case,
 * or `Ada@Example.com` is added again beside `ada@example.com`. Only an
 * address: a service's own ids may differ by case alone.
 */
export function matchValueOf(
  field: FieldRow,
  value: unknown,
  registry: PluginRegistry,
  zone: string,
): string {
  if (value === null || value === undefined) return "";
  const plugin = registry.getFieldType(field.kind);
  try {
    const normal = plugin?.normalize
      ? plugin.normalize(value, (field.config ?? {}) as FieldConfig, { zone })
      : value;
    return comparable(field, normal ?? "");
  } catch {
    return comparable(field, value);
  }
}

function comparable(field: FieldRow, value: unknown): string {
  const text = String(value).trim();
  return field.kind === "email" ? text.toLowerCase() : text;
}
