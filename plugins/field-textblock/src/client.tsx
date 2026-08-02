import { defineClientPlugin, useAutofocusRef } from "@simitless/plugin-sdk/client";

export default defineClientPlugin({
  name: "@simitless/field-textblock",
  fieldTypes: [
    {
      kind: "textblock",
      Input: ({ value, onChange, autoFocus }) => (
        <textarea
          className="w-full rounded border px-2 py-1"
          rows={3}
          ref={useAutofocusRef<HTMLTextAreaElement>(autoFocus)}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
        />
      ),
      Cell: ({ value }) => (
        <span className="line-clamp-2 whitespace-pre-line">
          {typeof value === "string" ? value : ""}
        </span>
      ),
    },
  ],
});
