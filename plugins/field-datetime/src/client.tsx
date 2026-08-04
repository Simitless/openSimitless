import {
  defineClientPlugin,
  type FieldConfigEditorProps,
  type FieldTypeClientPlugin,
  HelpTip,
  instantToWall,
  localZone,
  parseStoredInstant,
  sameClock,
  TIME_ZONES,
  useAutofocusRef,
  useFieldZone,
  wallToInstant,
  zoneAbbrev,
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

/**
 * "Now" as this kind's stored string. A `date` or a `time` is the reading on
 * the user's own clock; a `datetime` is the instant itself, which needs no
 * zone at all — `now` is the one wall-clock-free moment there is.
 */
function nowValue(kind: string): string {
  const now = new Date();
  if (kind === "datetime") return now.toISOString();
  const pad = (part: number) => String(part).padStart(2, "0");
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  if (kind === "date") return date;
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

/**
 * B35 zone settings, on the kinds that store an instant.
 *
 * The pin is the setting legacy never had and its users kept asking `hideTZ`
 * to be: hiding the switcher left everyone reading in their *own* zone, which
 * hid the control without settling the question. Pinning answers it — the
 * column means one zone, for everybody.
 */
function ZoneConfigEditor({ config, onChange }: FieldConfigEditorProps) {
  const set = (key: string, value: unknown) => {
    const next = { ...config, [key]: value };
    if (next[key] === undefined || next[key] === "") delete next[key];
    onChange(next);
  };
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <span className="flex items-center gap-1">
        <label className="flex items-center gap-1">
          <span className="text-gray-500">always show in</span>
          <select
            className="rounded border px-2 py-1"
            value={typeof config.zone === "string" ? config.zone : ""}
            onChange={(event) => set("zone", event.target.value || undefined)}
          >
            <option value="">the reader’s time zone</option>
            {TIME_ZONES.map((zone) => (
              <option key={zone} value={zone}>
                {zone}
              </option>
            ))}
          </select>
        </label>
        <HelpTip label="Help about the field’s time zone">
          By default everyone reads this date on their own clock, so the same moment shows as 14:00
          in Paris and 08:00 in New York. Pin a zone when the column means a time <em>there</em> —
          opening hours, a local deadline — and everyone will see that zone instead, whatever
          country they are in.
        </HelpTip>
      </span>
      <span className="flex items-center gap-1">
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={config.hideTZ === true}
            onChange={(event) => set("hideTZ", event.target.checked || undefined)}
          />
          hide the time-zone switcher
        </label>
        <HelpTip label="Help about the time-zone switcher">
          Removes the 🌐 control that lets a reader temporarily view dates in another zone. The
          dates themselves do not change — only the ability to re-read them elsewhere.
        </HelpTip>
      </span>
    </div>
  );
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

/** `date` and `time`: no zone anywhere, and none wanted. */
function zonelessKind(kind: "date" | "time"): FieldTypeClientPlugin {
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
      // `${value}T00:00` and not `value` alone: `new Date("2020-01-05")` parses
      // as UTC midnight and renders a day early west of UTC — legacy's
      // off-by-one. With a time attached it parses as local, which for a
      // zone-less date is the only reading that keeps the day it was given.
      const date = new Date(`${value}T00:00`);
      if (Number.isNaN(date.getTime())) return <span className="tabular-nums">{value}</span>;
      // Legacy opts.countdown: the phrase replaces the date; the exact
      // instant stays a hover away.
      if (config.relative === true) {
        const absolute = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
        return <span title={absolute}>{relativeLabel(date)}</span>;
      }
      return (
        <span className="tabular-nums">
          {new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date)}
        </span>
      );
    },
  };
}

/** Display options and zone options, in the one editor the designer shows. */
function DatetimeConfigEditor(props: FieldConfigEditorProps) {
  return (
    <div className="flex flex-col gap-2">
      <TemporalConfigEditor {...props} />
      <ZoneConfigEditor {...props} />
    </div>
  );
}

/**
 * `datetime`: stored as an instant, read and written on a clock.
 *
 * Both directions cross the same boundary. `<input type="datetime-local">`
 * only ever speaks wall clock, so the stored instant is converted *into* the
 * field's effective zone to fill it and back *out* of that zone on every
 * keystroke. Get this backwards and the value drifts by the offset every time
 * the form is opened and saved.
 */
const datetimeKind: FieldTypeClientPlugin = {
  kind: "datetime",
  Stats: TemporalStats,
  ConfigEditor: DatetimeConfigEditor,
  Input: ({ value, onChange, autoFocus, config }) => {
    const zone = useFieldZone(config);
    const instant = parseStoredInstant(value, zone);
    const foreign = !sameClock(zone, localZone());
    return (
      <span className="inline-flex items-center gap-1">
        <input
          className="rounded border px-2 py-1"
          type="datetime-local"
          ref={useAutofocusRef<HTMLInputElement>(autoFocus)}
          value={instant ? instantToWall(instant, zone) : ""}
          onChange={(event) => {
            if (event.target.value === "") return onChange(null);
            const next = wallToInstant(event.target.value, zone);
            // A half-typed date is not a value to store; leave the field alone
            // until it parses rather than writing null under the user.
            if (next) onChange(next.toISOString());
          }}
        />
        {/* Typing 14:00 into a field pinned to another zone means 14:00
         *there* — say so, or the number looks like it was ignored. */}
        {foreign && (
          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800">
            {instant ? zoneAbbrev(instant, zone) : zone}
          </span>
        )}
        {config.hideNow !== true && (
          <button
            type="button"
            className="rounded border px-1.5 py-1 text-xs text-gray-500 hover:bg-gray-50"
            title="Now"
            onClick={() => onChange(nowValue("datetime"))}
          >
            ⏱
          </button>
        )}
      </span>
    );
  },
  Cell: ({ value, config }) => {
    const zone = useFieldZone(config);
    const instant = parseStoredInstant(value, zone);
    if (!instant) return <span />;
    const formatted = new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: zone,
    }).format(instant);
    if (config.relative === true) {
      return <span title={formatted}>{relativeLabel(instant)}</span>;
    }
    // The zone rides along in the tooltip rather than in the cell: a column of
    // fifty dates does not need the same zone name printed fifty times, but
    // the one date someone is questioning needs it within reach.
    return (
      <span className="tabular-nums" title={`${formatted} (${zoneAbbrev(instant, zone)})`}>
        {formatted}
      </span>
    );
  },
};

interface SpanValue {
  start?: string;
  end?: string;
  recurrence?: { freq: string; interval?: number; until?: string };
}

const startend: FieldTypeClientPlugin = {
  kind: "startend",
  ConfigEditor: ZoneConfigEditor,
  Input: ({ value, onChange, autoFocus, config }) => {
    const zone = useFieldZone(config);
    const span = (value ?? null) as SpanValue | null;
    const emit = (next: SpanValue) => onChange(!next.start && !next.end ? null : next);
    // Each half is an instant in store and a wall clock in the input, exactly
    // as the scalar `datetime` is, and for the same reason.
    const wallOf = (part?: string): string => {
      const instant = parseStoredInstant(part, zone);
      return instant ? instantToWall(instant, zone) : "";
    };
    const set = (part: "start" | "end") => (event: React.ChangeEvent<HTMLInputElement>) => {
      const base = { start: span?.start ?? "", end: span?.end ?? "" };
      if (event.target.value === "") return emit({ ...span, ...base, [part]: "" });
      const next = wallToInstant(event.target.value, zone);
      if (next) emit({ ...span, ...base, [part]: next.toISOString() });
    };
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
          value={wallOf(span?.start)}
          onChange={set("start")}
        />
        →
        <input
          className="rounded border px-2 py-1"
          type="datetime-local"
          value={wallOf(span?.end)}
          onChange={set("end")}
        />
        {!sameClock(zone, localZone()) && (
          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800">{zone}</span>
        )}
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
  Cell: ({ value, config }) => {
    const zone = useFieldZone(config);
    const span = (value ?? null) as SpanValue | null;
    if (!span?.start) return <span />;
    const fmt = (raw: string) => {
      const instant = parseStoredInstant(raw, zone);
      return instant
        ? new Intl.DateTimeFormat(undefined, {
            dateStyle: "medium",
            timeStyle: "short",
            timeZone: zone,
          }).format(instant)
        : raw;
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
  fieldTypes: [zonelessKind("date"), datetimeKind, zonelessKind("time"), startend],
});
