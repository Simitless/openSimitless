/**
 * Client-side plugin contract (React). Kept in a separate entry point so the
 * server can depend on `@simitless/plugin-sdk` without ever importing React.
 *
 * A field-type addon ships two halves with the same `kind`:
 *  - server half (src/index.ts): validate/deserialize/toText/operators
 *  - client half (src/client.tsx): Input + Cell React components
 */
import type { ComponentType } from "react";
import type { FieldConfig, FieldValue } from "./index";

export interface FieldInputProps {
  value: FieldValue | undefined;
  /** Pass null to clear the field. */
  onChange: (value: FieldValue | null) => void;
  config: FieldConfig;
  autoFocus?: boolean;
}

export interface FieldCellProps {
  value: FieldValue | undefined;
  config: FieldConfig;
}

export interface FieldConfigEditorProps {
  config: FieldConfig;
  onChange: (config: FieldConfig) => void;
}

export interface FieldTypeClientPlugin {
  /** Must match the server half's kind. */
  kind: string;
  /** Editing widget used in entry forms and inline edit. */
  Input: ComponentType<FieldInputProps>;
  /** Read-only renderer used in table cells and detail views. */
  Cell: ComponentType<FieldCellProps>;
  /**
   * Optional editor for the field's config (options list, min/max, currency…)
   * shown in the schema designer when creating a field of this kind.
   * The `required` flag is handled by the designer itself.
   */
  ConfigEditor?: ComponentType<FieldConfigEditorProps>;
}

export interface ClientPluginManifest {
  name: string;
  fieldTypes?: FieldTypeClientPlugin[];
  // Future: views, dashboard widgets, workflow step editors.
}

export function defineClientPlugin(manifest: ClientPluginManifest): ClientPluginManifest {
  return manifest;
}

export class ClientPluginRegistry {
  private fieldTypes = new Map<string, FieldTypeClientPlugin>();

  register(manifest: ClientPluginManifest): void {
    for (const fieldType of manifest.fieldTypes ?? []) {
      if (this.fieldTypes.has(fieldType.kind)) {
        throw new Error(
          `Client field type kind "${fieldType.kind}" is already registered (while loading ${manifest.name})`,
        );
      }
      this.fieldTypes.set(fieldType.kind, fieldType);
    }
  }

  getFieldType(kind: string): FieldTypeClientPlugin | undefined {
    return this.fieldTypes.get(kind);
  }
}
