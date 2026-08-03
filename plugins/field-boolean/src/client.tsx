import {
  defineClientPlugin,
  type FieldTypeClientPlugin,
  useAutofocusRef,
} from "@simitless/plugin-sdk/client";

function checkboxKind(kind: string): FieldTypeClientPlugin {
  return {
    kind,
    Input: ({ value, onChange, autoFocus }) => (
      <input
        ref={useAutofocusRef<HTMLInputElement>(autoFocus)}
        type="checkbox"
        className="size-4 accent-blue-600"
        checked={value === true}
        onChange={(event) => onChange(event.target.checked)}
      />
    ),
    Cell: ({ value }) => (
      <span className={value === true ? "text-green-600" : "text-gray-300"}>
        {value === true ? "✓" : value === false ? "—" : ""}
      </span>
    ),
    Stats: ({ values, total }) => {
      const yes = values.filter((value) => value === true).length;
      const no = values.filter((value) => value === false).length;
      const percent = yes + no > 0 ? Math.round((yes / (yes + no)) * 100) : 0;
      return (
        <div className="text-xs">
          <p className="text-gray-600">
            ✓ {yes} · — {no} · {total - yes - no} empty
          </p>
          <div className="mt-1 flex h-2 w-32 overflow-hidden rounded bg-gray-200">
            <span className="bg-green-500" style={{ width: `${percent}%` }} />
          </div>
        </div>
      );
    },
  };
}

export default defineClientPlugin({
  name: "@simitless/field-boolean",
  fieldTypes: [checkboxKind("checkbox"), checkboxKind("toggle"), checkboxKind("checkicon")],
});
