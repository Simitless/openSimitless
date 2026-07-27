import { useState } from "react";
import {
  defineClientPlugin,
  expandSpanOccurrences,
  type FieldLike,
  type ViewConfigEditorProps,
  type ViewProps,
} from "@simitless/plugin-sdk/client";

function dateFields(fields: FieldLike[]): FieldLike[] {
  return fields.filter((field) => ["date", "datetime", "startend"].includes(field.kind));
}

function DateFieldEditor({ config, onChange, fields }: ViewConfigEditorProps) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-gray-500">Date field</span>
      <select
        className="rounded border px-2 py-1"
        value={typeof config.dateFieldId === "string" ? config.dateFieldId : ""}
        onChange={(event) => onChange({ ...config, dateFieldId: event.target.value || undefined })}
      >
        <option value="">—</option>
        {dateFields(fields).map((field) => (
          <option key={field.id} value={field.id}>
            {field.name}
          </option>
        ))}
      </select>
    </label>
  );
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
