import {
  defineClientPlugin,
  type FieldTypeClientPlugin,
} from "@simitless/plugin-sdk/client";

const INPUT_TYPES: Record<string, string> = {
  date: "date",
  datetime: "datetime-local",
  time: "time",
};

/** Legacy date/timeDistrib stats: counts per month over the result set. */
function TemporalStats({ values, total }: { values: unknown[]; total: number }) {
  const months = new Map<string, number>();
  for (const value of values) {
    if (typeof value !== "string" || value.length < 7) continue;
    const month = value.slice(0, 7);
    months.set(month, (months.get(month) ?? 0) + 1);
  }
  const rows = [...months.entries()].sort().slice(-8);
  if (rows.length === 0) return <span className="text-xs text-gray-400">no values</span>;
  const peak = Math.max(...rows.map(([, count]) => count));
  return (
    <div className="text-xs">
      <p className="text-gray-600">
        {values.length}/{total} filled
      </p>
      <div className="mt-1 flex h-6 items-end gap-1">
        {rows.map(([month, count]) => (
          <span
            key={month}
            className="w-4 rounded-t bg-blue-400"
            style={{ height: `${(count / peak) * 100}%` }}
            title={`${month}: ${count}`}
          />
        ))}
      </div>
    </div>
  );
}

function temporalKind(kind: string): FieldTypeClientPlugin {
  return {
    kind,
    ...(kind !== "time" ? { Stats: TemporalStats } : {}),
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

const startend: FieldTypeClientPlugin = {
  kind: "startend",
  Input: ({ value, onChange, autoFocus }) => {
    const span = (value ?? null) as { start?: string; end?: string } | null;
    const set = (part: "start" | "end") => (event: React.ChangeEvent<HTMLInputElement>) => {
      const next = { start: span?.start ?? "", end: span?.end ?? "", [part]: event.target.value };
      onChange(next.start === "" && next.end === "" ? null : next);
    };
    return (
      <span className="flex flex-wrap items-center gap-1 text-sm">
        <input
          className="rounded border px-2 py-1"
          type="datetime-local"
          autoFocus={autoFocus}
          value={span?.start ?? ""}
          onChange={set("start")}
        />
        →
        <input
          className="rounded border px-2 py-1"
          type="datetime-local"
          value={span?.end ?? ""}
          onChange={set("end")}
        />
      </span>
    );
  },
  Cell: ({ value }) => {
    const span = (value ?? null) as { start?: string; end?: string } | null;
    if (!span?.start) return <span />;
    const fmt = (iso: string) => {
      const parsed = new Date(iso);
      return Number.isNaN(parsed.getTime())
        ? iso
        : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(parsed);
    };
    return (
      <span className="tabular-nums text-sm">
        {fmt(span.start)} → {span.end ? fmt(span.end) : "?"}
      </span>
    );
  },
};

export default defineClientPlugin({
  name: "@simitless/field-datetime",
  fieldTypes: [temporalKind("date"), temporalKind("datetime"), temporalKind("time"), startend],
});
