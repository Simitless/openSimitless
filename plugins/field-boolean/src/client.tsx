import {
  defineClientPlugin,
  type FieldTypeClientPlugin,
} from "@simitless/plugin-sdk/client";

function checkboxKind(kind: string): FieldTypeClientPlugin {
  return {
    kind,
    Input: ({ value, onChange, autoFocus }) => (
      <input
        type="checkbox"
        className="size-4 accent-blue-600"
        autoFocus={autoFocus}
        checked={value === true}
        onChange={(event) => onChange(event.target.checked)}
      />
    ),
    Cell: ({ value }) => (
      <span className={value === true ? "text-green-600" : "text-gray-300"}>
        {value === true ? "✓" : value === false ? "—" : ""}
      </span>
    ),
  };
}

export default defineClientPlugin({
  name: "@simitless/field-boolean",
  fieldTypes: [checkboxKind("checkbox"), checkboxKind("toggle"), checkboxKind("checkicon")],
});
