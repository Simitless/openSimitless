import { defineClientPlugin, useAutofocusRef } from "@simitless/plugin-sdk/client";

export default defineClientPlugin({
  name: "@simitless/field-postal",
  fieldTypes: [
    {
      kind: "postal",
      Input: ({ value, onChange, autoFocus }) => (
        <input
          className="w-28 rounded border px-2 py-1 uppercase"
          type="text"
          ref={useAutofocusRef<HTMLInputElement>(autoFocus)}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
        />
      ),
      Cell: ({ value }) => (
        <span className="tabular-nums">{typeof value === "string" ? value : ""}</span>
      ),
    },
  ],
});
