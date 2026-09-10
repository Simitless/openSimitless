import { defineClientPlugin, useAutofocusRef } from "@simitless/plugin-sdk/client";

export default defineClientPlugin({
  name: "@simitless/field-email",
  fieldTypes: [
    {
      kind: "email",
      Input: ({ value, onChange, autoFocus }) => (
        <input
          className="w-full rounded border px-2 py-1"
          type="email"
          ref={useAutofocusRef<HTMLInputElement>(autoFocus)}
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
      // Legacy domainDistrib stats: count per email domain.
      Stats: ({ values, total }) => {
        const domains = new Map<string, number>();
        for (const value of values) {
          if (typeof value !== "string") continue;
          const domain = value.split("@")[1]?.toLowerCase();
          if (domain) domains.set(domain, (domains.get(domain) ?? 0) + 1);
        }
        const rows = [...domains.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
        if (rows.length === 0)
          return <span className="text-xs text-gray-500 dark:text-gray-400">no values</span>;
        return (
          <div className="text-xs">
            <p className="text-gray-600">
              {values.length}/{total} filled · {domains.size} domains
            </p>
            {rows.map(([domain, count]) => (
              <p key={domain} className="text-gray-500">
                {count}× @{domain}
              </p>
            ))}
          </div>
        );
      },
    },
  ],
});
