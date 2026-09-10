import { defineClientPlugin, useAutofocusRef } from "@simitless/plugin-sdk/client";

const ZONES: string[] = (() => {
  try {
    return Intl.supportedValuesOf("timeZone");
  } catch {
    return ["UTC", "Europe/Paris", "America/New_York", "Asia/Tokyo"];
  }
})();

function offsetLabel(zone: string): string {
  try {
    const part = new Intl.DateTimeFormat("en", { timeZone: zone, timeZoneName: "shortOffset" })
      .formatToParts(new Date())
      .find((candidate) => candidate.type === "timeZoneName");
    return part ? ` (${part.value})` : "";
  } catch {
    return "";
  }
}

export default defineClientPlugin({
  name: "@simitless/field-timezone",
  fieldTypes: [
    {
      kind: "timezone",
      Input: ({ value, onChange, autoFocus }) => (
        <select
          className="rounded border px-2 py-1"
          ref={useAutofocusRef<HTMLSelectElement>(autoFocus)}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
        >
          <option value="">—</option>
          {ZONES.map((zone) => (
            <option key={zone} value={zone}>
              {zone}
            </option>
          ))}
        </select>
      ),
      Cell: ({ value }) =>
        typeof value === "string" && value ? (
          <span>
            {value}
            <span className="text-gray-500 dark:text-gray-400">{offsetLabel(value)}</span>
          </span>
        ) : (
          <span />
        ),
    },
  ],
});
