import {
  defineClientPlugin,
  type FieldConfigEditorProps,
  type FieldTypeClientPlugin,
  HelpTip,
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

/**
 * B30 (legacy opts.countdown): "in 3 days" / "2 months ago", locale-aware,
 * unit auto-selected the way moment.fromNow() did it.
 */
function relativeLabel(date: Date): string {
  const format = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  const seconds = (date.getTime() - Date.now()) / 1000;
  const steps: [number, Intl.RelativeTimeFormatUnit][] = [
    [60, "minute"],
    [60 * 60, "hour"],
    [60 * 60 * 24, "day"],
    [60 * 60 * 24 * 30, "month"],
    [60 * 60 * 24 * 365, "year"],
  ];
  let unit: Intl.RelativeTimeFormatUnit = "second";
  let divisor = 1;
  for (const [limit, next] of steps) {
    if (Math.abs(seconds) < limit) break;
    unit = next;
    divisor = limit;
  }
  return format.format(Math.trunc(seconds / divisor), unit);
}

/** The instant "now" as this kind's stored string, in local time. */
function nowValue(kind: string): string {
  const now = new Date();
  const pad = (part: number) => String(part).padStart(2, "0");
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  if (kind === "date") return date;
  if (kind === "time") return time;
  return `${date}T${time}`;
}

/** B30 display options (legacy countdown/hideNow). */
function TemporalConfigEditor({ config, onChange }: FieldConfigEditorProps) {
  const set = (key: string, on: boolean) => {
    const next = { ...config, [key]: on || undefined };
    if (next[key] === undefined) delete next[key];
    onChange(next);
  };
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <span className="flex items-center gap-1">
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={config.relative === true}
            onChange={(event) => set("relative", event.target.checked)}
          />
          relative display
        </label>
        <HelpTip label="Help about relative display">
          Show cells as time remaining or elapsed — “in 3 days”, “2 months ago” — instead of the
          date itself. The exact instant stays a hover away.
        </HelpTip>
      </span>
      <span className="flex items-center gap-1">
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={config.hideNow === true}
            onChange={(event) => set("hideNow", event.target.checked)}
          />
          hide “now” button
        </label>
        <HelpTip label="Help about the “now” button">
          Remove the one-click “now” button next to the input.
        </HelpTip>
      </span>
    </div>
  );
}

function temporalKind(kind: string): FieldTypeClientPlugin {
  return {
    kind,
    ...(kind !== "time" ? { Stats: TemporalStats } : {}),
    ConfigEditor: TemporalConfigEditor,
    Input: ({ value, onChange, autoFocus, config }) => (
      <span className="inline-flex items-center gap-1">
        <input
          className="rounded border px-2 py-1"
          type={INPUT_TYPES[kind]}
          ref={useAutofocusRef<HTMLInputElement>(autoFocus)}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
        />
        {config.hideNow !== true && (
          <button
            type="button"
            className="rounded border px-1.5 py-1 text-xs text-gray-500 hover:bg-gray-50"
            title="Now"
            onClick={() => onChange(nowValue(kind))}
          >
            ⏱
          </button>
        )}
      </span>
    ),
    Cell: ({ value, config }) => {
      if (typeof value !== "string" || !value) return <span />;
      if (kind === "time") return <span className="tabular-nums">{value}</span>;
      const date = new Date(kind === "date" ? `${value}T00:00` : value);
      if (Number.isNaN(date.getTime())) return <span className="tabular-nums">{value}</span>;
      // Legacy opts.countdown: the phrase replaces the date; the exact
      // instant stays a hover away.
      if (config.relative === true) {
        const absolute = new Intl.DateTimeFormat(undefined, {
          dateStyle: "medium",
          ...(kind === "datetime" ? { timeStyle: "short" } : {}),
        }).format(date);
        return <span title={absolute}>{relativeLabel(date)}</span>;
      }
      const formatted = new Intl.DateTimeFormat(undefined, {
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
