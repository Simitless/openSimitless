import type { FieldConfig } from "@simitless/plugin-sdk";
import {
  defineClientPlugin,
  type FieldConfigEditorProps,
  type FieldTypeClientPlugin,
} from "@simitless/plugin-sdk/client";

function PrefixEditor({ config, onChange }: FieldConfigEditorProps) {
  const prefix = typeof (config as FieldConfig).prefix === "string" ? String(config.prefix) : "";
  return (
    <label className="block text-sm">
      <span className="text-gray-500">Prefix</span>
      <input
        className="ml-2 w-28 rounded border px-2 py-0.5"
        type="text"
        placeholder="e.g. INV-"
        value={prefix}
        onChange={(event) => onChange({ ...config, prefix: event.target.value })}
      />
    </label>
  );
}

function identifierKind(kind: string): FieldTypeClientPlugin {
  return {
    kind,
    ConfigEditor: PrefixEditor,
    Input: ({ value, onChange }) => (
      <input
        className="w-40 rounded border px-2 py-1 font-mono text-sm"
        type="text"
        placeholder="(auto-generated)"
        value={typeof value === "string" ? value : ""}
        onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
      />
    ),
    Cell: ({ value }) => (
      <span className="font-mono text-sm text-gray-600">
        {typeof value === "string" ? value : ""}
      </span>
    ),
  };
}

export default defineClientPlugin({
  name: "@simitless/field-identifier",
  fieldTypes: [identifierKind("identicode"), identifierKind("identitext")],
});
