import { defineClientPlugin, useAutofocusRef } from "@simitless/plugin-sdk/client";

export default defineClientPlugin({
  name: "@simitless/field-url",
  fieldTypes: [
    {
      kind: "url",
      Input: ({ value, onChange, autoFocus }) => (
        <input
          className="w-full rounded border px-2 py-1"
          type="url"
          placeholder="https://"
          ref={useAutofocusRef<HTMLInputElement>(autoFocus)}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
        />
      ),
      Cell: ({ value }) =>
        typeof value === "string" && value ? (
          <a
            className="text-blue-600 hover:underline"
            href={value}
            target="_blank"
            rel="noreferrer noopener"
          >
            {value.replace(/^https?:\/\//, "")}
          </a>
        ) : (
          <span />
        ),
    },
  ],
});
