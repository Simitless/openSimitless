import {
  defineClientPlugin,
  type FieldTypeClientPlugin,
} from "@simitless/plugin-sdk/client";

const INPUT_TYPES: Record<string, string> = {
  date: "date",
  datetime: "datetime-local",
  time: "time",
};

function temporalKind(kind: string): FieldTypeClientPlugin {
  return {
    kind,
    Input: ({ value, onChange, autoFocus }) => (
      <input
        className="rounded border px-2 py-1"
        type={INPUT_TYPES[kind]}
        autoFocus={autoFocus}
        value={typeof value === "string" ? value : ""}
        onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
      />
    ),
    Cell: ({ value }) => {
      if (typeof value !== "string" || !value) return <span />;
      if (kind === "time") return <span className="tabular-nums">{value}</span>;
      const date = new Date(kind === "date" ? `${value}T00:00` : value);
      const formatted = Number.isNaN(date.getTime())
        ? value
        : new Intl.DateTimeFormat(undefined, {
            dateStyle: "medium",
            ...(kind === "datetime" ? { timeStyle: "short" } : {}),
          }).format(date);
      return <span className="tabular-nums">{formatted}</span>;
    },
  };
}

export default defineClientPlugin({
  name: "@simitless/field-datetime",
  fieldTypes: [temporalKind("date"), temporalKind("datetime"), temporalKind("time")],
});
