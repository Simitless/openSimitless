import {
  defineClientPlugin,
  type FieldConfigEditorProps,
  type FieldTypeClientPlugin,
  useAutofocusRef,
} from "@simitless/plugin-sdk/client";

/** B30 (legacy valTrue/valFalse): name the two states — "Paid" / "Outstanding". */
function LabelsEditor({ config, onChange }: FieldConfigEditorProps) {
  const set = (key: "trueLabel" | "falseLabel", raw: string) => {
    const next = { ...config, [key]: raw || undefined };
    if (next[key] === undefined) delete next[key];
    onChange(next);
  };
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <label className="flex items-center gap-1">
        <span className="text-gray-500">Label when on</span>
        <input
          className="w-28 rounded border px-2 py-0.5"
          type="text"
          placeholder="✓"
          value={typeof config.trueLabel === "string" ? String(config.trueLabel) : ""}
          onChange={(event) => set("trueLabel", event.target.value)}
        />
      </label>
      <label className="flex items-center gap-1">
        <span className="text-gray-500">when off</span>
        <input
          className="w-28 rounded border px-2 py-0.5"
          type="text"
          placeholder="—"
          value={typeof config.falseLabel === "string" ? String(config.falseLabel) : ""}
          onChange={(event) => set("falseLabel", event.target.value)}
        />
      </label>
    </div>
  );
}

function checkboxKind(kind: string): FieldTypeClientPlugin {
  return {
    kind,
    ConfigEditor: LabelsEditor,
    Input: ({ value, onChange, autoFocus }) => (
      <input
        ref={useAutofocusRef<HTMLInputElement>(autoFocus)}
        type="checkbox"
        className="size-4 accent-blue-600"
        checked={value === true}
        onChange={(event) => onChange(event.target.checked)}
      />
    ),
    Cell: ({ value, config }) => {
      const label =
        value === true
          ? typeof config.trueLabel === "string" && config.trueLabel !== ""
            ? String(config.trueLabel)
            : "✓"
          : value === false
            ? typeof config.falseLabel === "string" && config.falseLabel !== ""
              ? String(config.falseLabel)
              : "—"
            : "";
      return (
        <span className={value === true ? "text-green-600" : "text-gray-500 dark:text-gray-400"}>
          {label}
        </span>
      );
    },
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
