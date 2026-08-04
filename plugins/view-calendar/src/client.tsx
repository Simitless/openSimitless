import {
  defineClientPlugin,
  expandSpanOccurrences,
  type FieldLike,
  HelpTip,
  type ViewConfigEditorProps,
  type ViewProps,
} from "@simitless/plugin-sdk/client";
import { useEffect, useState } from "react";

function dateFields(fields: FieldLike[]): FieldLike[] {
  return fields.filter((field) => ["date", "datetime", "startend"].includes(field.kind));
}

function DateFieldEditor({ config, onChange, fields }: ViewConfigEditorProps) {
  return (
    <span className="flex flex-wrap items-center gap-3 text-sm">
      <label className="flex items-center gap-2">
        <span className="text-gray-500">Date field</span>
        <select
          className="rounded border px-2 py-1"
          value={typeof config.dateFieldId === "string" ? config.dateFieldId : ""}
          onChange={(event) =>
            onChange({ ...config, dateFieldId: event.target.value || undefined })
          }
        >
          <option value="">—</option>
          {dateFields(fields).map((field) => (
            <option key={field.id} value={field.id}>
              {field.name}
            </option>
          ))}
        </select>
      </label>
      {/* B30 (legacy opts.recent): land on the action, not on an empty month. */}
      <span className="flex items-center gap-1">
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={config.openAtRecent === true}
            onChange={(event) => {
              const next = { ...config, openAtRecent: event.target.checked || undefined };
              if (next.openAtRecent === undefined) delete next.openAtRecent;
              onChange(next);
            }}
          />
          open at most recent
        </label>
        <HelpTip label="Help about the opening month">
          Open on the month of the most recent event instead of today, so a calendar of past work
          lands on the action rather than on an empty month.
        </HelpTip>
      </span>
    </span>
  );
}

/** The instant of an entry's event, however the date kind stores it. */
function eventInstant(raw: unknown, kind: string): Date | null {
  const text =
    typeof raw === "string"
      ? raw
      : raw !== null &&
          typeof raw === "object" &&
          typeof (raw as { start?: unknown }).start === "string"
        ? String((raw as { start: string }).start)
        : null;
  if (!text) return null;
  const date = new Date(kind === "date" ? `${text}T00:00` : text);
  return Number.isNaN(date.getTime()) ? null : date;
}

function monthLabel(year: number, month: number): string {
  return new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(
    new Date(year, month, 1),
  );
}

function CalendarView({ entries, fields, config, renderCell, onEdit }: ViewProps) {
  const now = new Date();
  const [cursor, setCursor] = useState({ year: now.getFullYear(), month: now.getMonth() });
  const dateField = fields.find((field) => field.id === config.dateFieldId);
  // B30 (legacy opts.recent): once the entries are in, land on the month of
  // the latest event — unless the user has already navigated somewhere.
  const [autoJumped, setAutoJumped] = useState(false);
  useEffect(() => {
    if (config.openAtRecent !== true || autoJumped || !dateField || entries.length === 0) return;
    let latest: Date | null = null;
    for (const entry of entries) {
      const instant = eventInstant(entry.data[dateField.id], dateField.kind);
      if (instant && (!latest || instant > latest)) latest = instant;
    }
    setAutoJumped(true);
    if (latest) setCursor({ year: latest.getFullYear(), month: latest.getMonth() });
  }, [config.openAtRecent, autoJumped, dateField, entries]);
  if (!dateField) {
    return <p className="text-sm text-gray-400">Pick a date field to use the calendar view.</p>;
  }
  const titleField = fields.find((field) => field.id !== dateField.id);

  const first = new Date(cursor.year, cursor.month, 1);
  const startOffset = (first.getDay() + 6) % 7; // Monday-first
  const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate();
  const cells = Array.from({ length: startOffset + daysInMonth }, (_, index) =>
    index < startOffset ? null : index - startOffset + 1,
  );

  const monthStart = new Date(cursor.year, cursor.month, 1);
  const monthEnd = new Date(cursor.year, cursor.month + 1, 0, 23, 59);
  const byDay = new Map<number, typeof entries>();
  const addOnDay = (date: Date, entry: (typeof entries)[number]) => {
    if (date.getFullYear() === cursor.year && date.getMonth() === cursor.month) {
      const day = date.getDate();
      const existing = byDay.get(day) ?? [];
      if (!existing.includes(entry)) byDay.set(day, [...existing, entry]);
    }
  };
  for (const entry of entries) {
    const raw = entry.data[dateField.id];
    if (dateField.kind === "startend") {
      // Event spans (incl. recurrence rules) place the entry on each
      // occurrence's start day within the visible month.
      for (const occurrence of expandSpanOccurrences(raw, monthStart, monthEnd, 62)) {
        addOnDay(occurrence.start, entry);
      }
      continue;
    }
    if (typeof raw !== "string") continue;
    const date = new Date(dateField.kind === "date" ? `${raw}T00:00` : raw);
    if (!Number.isNaN(date.getTime())) addOnDay(date, entry);
  }

  const shift = (delta: number) => {
    setAutoJumped(true); // the user is navigating — never jump under them
    const next = new Date(cursor.year, cursor.month + delta, 1);
    setCursor({ year: next.getFullYear(), month: next.getMonth() });
  };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <button
          className="rounded border px-2 py-1 text-sm"
          type="button"
          onClick={() => shift(-1)}
        >
          ←
        </button>
        <h4 className="font-medium">{monthLabel(cursor.year, cursor.month)}</h4>
        <button className="rounded border px-2 py-1 text-sm" type="button" onClick={() => shift(1)}>
          →
        </button>
      </div>
      <div className="grid grid-cols-7 gap-px rounded-lg border bg-gray-200 text-sm">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
          <div key={day} className="bg-gray-50 px-2 py-1 text-center text-xs text-gray-500">
            {day}
          </div>
        ))}
        {cells.map((day, index) => (
          <div key={index} className="min-h-20 bg-white p-1">
            {day && (
              <>
                <div className="text-xs text-gray-400">{day}</div>
                {(byDay.get(day) ?? []).map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    className="mt-0.5 block w-full truncate rounded bg-blue-50 px-1 py-0.5 text-left text-xs text-blue-800 hover:bg-blue-100"
                    onClick={() => onEdit(entry.id)}
                  >
                    {titleField ? renderCell(titleField, entry.data[titleField.id]) : entry.id}
                  </button>
                ))}
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default defineClientPlugin({
  name: "@simitless/view-calendar",
  views: [
    { kind: "calendar", name: "Calendar", View: CalendarView, ConfigEditor: DateFieldEditor },
  ],
});
