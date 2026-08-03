import {
  defineClientPlugin,
  type FieldTypeClientPlugin,
  useAutofocusRef,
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
        ref={useAutofocusRef<HTMLInputElement>(autoFocus)}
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

interface SpanValue {
  start?: string;
  end?: string;
  recurrence?: { freq: string; interval?: number; until?: string };
}

const startend: FieldTypeClientPlugin = {
  kind: "startend",
  Input: ({ value, onChange, autoFocus }) => {
    const span = (value ?? null) as SpanValue | null;
    const emit = (next: SpanValue) => onChange(!next.start && !next.end ? null : next);
    const set = (part: "start" | "end") => (event: React.ChangeEvent<HTMLInputElement>) =>
      emit({ ...span, start: span?.start ?? "", end: span?.end ?? "", [part]: event.target.value });
    const setRecurrence = (patch: Partial<NonNullable<SpanValue["recurrence"]>> | null) => {
      const base: SpanValue = { start: span?.start ?? "", end: span?.end ?? "" };
      if (patch === null) {
        emit(base);
        return;
      }
      emit({
        ...base,
        recurrence: { freq: "weekly", ...span?.recurrence, ...patch },
      });
    };
    const startRef = useAutofocusRef<HTMLInputElement>(autoFocus);
    return (
      <span className="flex flex-wrap items-center gap-1 text-sm">
        <input
          className="rounded border px-2 py-1"
          type="datetime-local"
          ref={startRef}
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
        <select
          className="rounded border px-2 py-1"
          title="repeats"
          value={span?.recurrence?.freq ?? ""}
          onChange={(event) =>
            event.target.value === ""
              ? setRecurrence(null)
              : setRecurrence({ freq: event.target.value })
          }
        >
          <option value="">no repeat</option>
          <option value="daily">daily</option>
          <option value="weekly">weekly</option>
          <option value="monthly">monthly</option>
          <option value="yearly">yearly</option>
        </select>
        {span?.recurrence && (
          <>
            every
            <input
              className="w-14 rounded border px-2 py-1"
              type="number"
              min={1}
              value={span.recurrence.interval ?? 1}
              onChange={(event) =>
                setRecurrence({ interval: Math.max(1, event.target.valueAsNumber || 1) })
              }
            />
            until
            <input
              className="rounded border px-2 py-1"
              type="date"
              value={span.recurrence.until ?? ""}
              onChange={(event) => setRecurrence({ until: event.target.value || undefined })}
            />
          </>
        )}
      </span>
    );
  },
  Cell: ({ value }) => {
    const span = (value ?? null) as SpanValue | null;
    if (!span?.start) return <span />;
    const fmt = (iso: string) => {
      const parsed = new Date(iso);
      return Number.isNaN(parsed.getTime())
        ? iso
        : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(
            parsed,
          );
    };
    return (
      <span className="tabular-nums text-sm">
        {fmt(span.start)} → {span.end ? fmt(span.end) : "?"}
        {span.recurrence && (
          <span
            className="ml-1"
            title={`repeats every ${span.recurrence.interval ?? 1} ${span.recurrence.freq}${span.recurrence.until ? ` until ${span.recurrence.until}` : ""}`}
          >
            ↻
          </span>
        )}
      </span>
    );
  },
};

export default defineClientPlugin({
  name: "@simitless/field-datetime",
  fieldTypes: [temporalKind("date"), temporalKind("datetime"), temporalKind("time"), startend],
});
