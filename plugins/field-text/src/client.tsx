import { defineClientPlugin } from "@simitless/plugin-sdk/client";

export default defineClientPlugin({
  name: "@simitless/field-text",
  fieldTypes: [
    {
      kind: "text",
      Input: ({ value, onChange, autoFocus }) => (
        <input
          className="w-full rounded border px-2 py-1"
          type="text"
          autoFocus={autoFocus}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
        />
      ),
      Cell: ({ value }) => <span>{typeof value === "string" ? value : ""}</span>,
    },
  ],
});
