import type { FieldConfig } from "@simitless/plugin-sdk";
import {
  defineClientPlugin,
  type FieldConfigEditorProps,
  type FieldTypeClientPlugin,
} from "@simitless/plugin-sdk/client";

function optionsOf(config: FieldConfig): string[] {
  return Array.isArray(config.options) ? (config.options as string[]) : [];
}

function OptionsEditor({ config, onChange }: FieldConfigEditorProps) {
  return (
    <label className="block text-sm">
      <span className="text-gray-500">Options (one per line)</span>
      <textarea
        className="mt-1 w-full rounded border px-2 py-1"
        rows={3}
        value={optionsOf(config).join("\n")}
        onChange={(event) =>
          onChange({
            ...config,
            options: event.target.value
              .split("\n")
              .map((option) => option.trim())
              .filter(Boolean),
          })
        }
      />
    </label>
  );
}

function dropdown(kind: string): FieldTypeClientPlugin {
  return {
    kind,
    ConfigEditor: OptionsEditor,
    Input: ({ value, onChange, config, autoFocus }) => (
      <select
        className="rounded border px-2 py-1"
        autoFocus={autoFocus}
        value={typeof value === "string" ? value : ""}
        onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
      >
        <option value="">—</option>
        {optionsOf(config).map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    ),
    Cell: ({ value }) => <span>{typeof value === "string" ? value : ""}</span>,
  };
}

function buttons(kind: string): FieldTypeClientPlugin {
  return {
    kind,
    ConfigEditor: OptionsEditor,
    Input: ({ value, onChange, config }) => (
      <span className="flex flex-wrap gap-1">
        {optionsOf(config).map((option) => (
          <button
            key={option}
            type="button"
            className={`rounded-full border px-2 py-0.5 text-sm ${
              value === option ? "border-blue-600 bg-blue-600 text-white" : "hover:bg-gray-50"
            }`}
            onClick={() => onChange(value === option ? null : option)}
          >
            {option}
          </button>
        ))}
      </span>
    ),
    Cell: ({ value }) =>
      typeof value === "string" && value ? (
        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-sm">{value}</span>
      ) : (
        <span />
      ),
  };
}

export default defineClientPlugin({
  name: "@simitless/field-select",
  fieldTypes: [dropdown("dropdownselect"), buttons("valueselect")],
});
