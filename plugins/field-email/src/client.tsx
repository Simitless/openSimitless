import { defineClientPlugin } from "@simitless/plugin-sdk/client";

export default defineClientPlugin({
  name: "@simitless/field-email",
  fieldTypes: [
    {
      kind: "email",
      Input: ({ value, onChange, autoFocus }) => (
        <input
          className="w-full rounded border px-2 py-1"
          type="email"
          autoFocus={autoFocus}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
        />
      ),
      Cell: ({ value }) =>
        typeof value === "string" && value ? (
          <a className="text-blue-600 hover:underline" href={`mailto:${value}`}>
            {value}
          </a>
        ) : (
          <span />
        ),
    },
  ],
});
