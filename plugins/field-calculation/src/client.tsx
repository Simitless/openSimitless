import { defineClientPlugin } from "@simitless/plugin-sdk/client";
import { CalculationConfigEditor } from "./builder";

/** A total beside the amounts it adds up should look like one of them. */
function resultText(value: unknown, currency: unknown): string {
  if (value === undefined || value === null) return "";
  if (typeof value === "number" && typeof currency === "string" && currency)
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(value);
  return String(value);
}

export default defineClientPlugin({
  name: "@simitless/field-calculation",
  fieldTypes: [
    {
      kind: "calculation",
      /**
       * Two views over one stored formula: the graphical node builder and a
       * text editor, both reading/writing `config.tree` through the same
       * parser/printer. Sibling fields arrive via the transient `_fields`
       * config key (same pattern as relations' `_tables`).
       */
      ConfigEditor: CalculationConfigEditor,
      /**
       * Auto mode is computed server-side, so the input is a read-only note.
       * Init/manual modes are hand-editable by design — init computes once at
       * creation and then belongs to the user; manual only changes on request.
       */
      Input: ({ value, onChange, config }) => {
        const mode = config.mode === "init" || config.mode === "manual" ? config.mode : "auto";
        if (mode === "auto") {
          return (
            <span className="text-gray-500">
              {value === undefined || value === null
                ? "(computed on save)"
                : resultText(value, config.currency)}
            </span>
          );
        }
        return (
          <input
            className="w-full rounded border px-2 py-1"
            placeholder={mode === "init" ? "(computed at creation)" : "(recalculated on request)"}
            value={value === undefined || value === null ? "" : String(value)}
            onChange={(event) => {
              const text = event.target.value;
              if (text === "") return onChange(null);
              const asNumber = Number(text);
              onChange(Number.isFinite(asNumber) && text.trim() !== "" ? asNumber : text);
            }}
          />
        );
      },
      Cell: ({ value, config }) => {
        const text = resultText(value, config.currency);
        return (
          <span
            className={text.startsWith("#ERR") ? "text-red-600 dark:text-red-400" : "tabular-nums"}
          >
            {text}
          </span>
        );
      },
    },
  ],
});

export { FormulaBuilder, CalculationConfigEditor, getAt, replaceAt } from "./builder";
export type { BuilderField, NodePath } from "./builder";
