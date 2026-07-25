import { defineClientPlugin } from "@simitless/plugin-sdk/client";
import { CalculationConfigEditor } from "./builder";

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
      // Computed server-side; the input is read-only.
      Input: ({ value }) => (
        <span className="text-gray-500">
          {value === undefined || value === null ? "(computed on save)" : String(value)}
        </span>
      ),
      Cell: ({ value }) => {
        const text = value === undefined || value === null ? "" : String(value);
        return (
          <span className={text.startsWith("#ERR") ? "text-red-500" : "tabular-nums"}>
            {text}
          </span>
        );
      },
    },
  ],
});

export { FormulaBuilder, CalculationConfigEditor, getAt, replaceAt } from "./builder";
export type { BuilderField, NodePath } from "./builder";
