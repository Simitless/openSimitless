import {
  defineClientPlugin,
  type FieldLike,
  parseStoredInstant,
  useFieldZone,
  useFormatDate,
  type ViewConfigEditorProps,
  type ViewProps,
} from "@simitless/plugin-sdk/client";

/**
 * Gantt view (legacy gant): horizontal bars over a shared time window.
 * Works with any pair of date/datetime fields (start + end); the legacy
 * `startend` event kind will feed it too once that field type lands.
 */

function dateFields(fields: FieldLike[]): FieldLike[] {
  return fields.filter((field) => ["date", "datetime"].includes(field.kind));
}

function GanttConfigEditor({ config, onChange, fields }: ViewConfigEditorProps) {
  const candidates = dateFields(fields);
  const select = (key: "startFieldId" | "endFieldId", label: string) => (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-gray-500">{label}</span>
      <select
        className="rounded border px-2 py-1"
        value={typeof config[key] === "string" ? (config[key] as string) : ""}
        onChange={(event) => onChange({ ...config, [key]: event.target.value || undefined })}
      >
        <option value="">—</option>
        {candidates.map((field) => (
          <option key={field.id} value={field.id}>
            {field.name}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <span className="flex flex-wrap gap-3">
      {select("startFieldId", "Start")}
      {select("endFieldId", "End")}
    </span>
  );
}

/**
 * A bar's endpoint as an instant. A zone-less `date` is pinned to midnight in
 * the reader's zone — the only reading that keeps it on the day it names —
 * and a stored `datetime` is already an instant.
 */
function parseDay(value: unknown, zone: string): number | null {
  if (typeof value !== "string" || value === "") return null;
  const instant = parseStoredInstant(value.length === 10 ? `${value}T00:00` : value, zone);
  return instant ? instant.getTime() : null;
}

const DAY = 86_400_000;

function GanttView({ entries, fields, config, renderCell, onEdit }: ViewProps) {
  const format = useFormatDate();
  const startField = fields.find((field) => field.id === config.startFieldId);
  const endField = fields.find((field) => field.id === config.endFieldId);
  // Each end on its own field's clock: the pin, else the view's (#400). The
  // two can differ, a departure pinned to one city and an arrival to another.
  const startZone = useFieldZone(startField?.config ?? {});
  const endZone = useFieldZone(endField?.config ?? {});
  if (!startField || !endField) {
    return (
      <p className="text-sm text-gray-500 dark:text-gray-400">
        Pick start and end date fields to use the gantt view.
      </p>
    );
  }
  const titleField = fields.find((field) => field.id !== startField.id && field.id !== endField.id);

  const spans = entries
    .map((entry) => ({
      entry,
      start: parseDay(entry.data[startField.id], startZone),
      end: parseDay(entry.data[endField.id], endZone),
    }))
    .filter(
      (item): item is { entry: typeof item.entry; start: number; end: number } =>
        item.start !== null && item.end !== null && item.end >= item.start,
    )
    .sort((a, b) => a.start - b.start);

  if (spans.length === 0)
    return <p className="text-gray-500 dark:text-gray-400">No entries with a valid date range.</p>;

  const windowStart = Math.min(...spans.map((span) => span.start)) - DAY;
  const windowEnd = Math.max(...spans.map((span) => span.end)) + DAY;
  const windowSize = Math.max(DAY, windowEnd - windowStart);
  const label = (time: number, zone: string) => format(new Date(time), { timeZone: zone });

  return (
    <div className="rounded-lg border p-3">
      <div className="mb-2 flex justify-between text-xs text-gray-500 dark:text-gray-400">
        <span>{label(windowStart, startZone)}</span>
        <span>{label(windowEnd, endZone)}</span>
      </div>
      <div className="space-y-1.5">
        {spans.map(({ entry, start, end }) => {
          const left = ((start - windowStart) / windowSize) * 100;
          const width = Math.max(1.5, ((end - start + DAY) / windowSize) * 100);
          return (
            <div key={entry.id} className="flex items-center gap-2">
              <span className="w-40 shrink-0 truncate text-sm">
                {titleField
                  ? renderCell(titleField, entry.data[titleField.id])
                  : entry.id.slice(0, 8)}
              </span>
              <div className="relative h-6 flex-1 rounded bg-gray-50">
                <button
                  type="button"
                  title={`${label(start, startZone)} → ${label(end, endZone)}`}
                  className="absolute h-6 rounded bg-blue-500/80 hover:bg-blue-600"
                  style={{ left: `${left}%`, width: `${width}%` }}
                  onClick={() => onEdit(entry.id)}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default defineClientPlugin({
  name: "@simitless/view-gantt",
  views: [
    {
      kind: "gant",
      name: "Gantt",
      View: GanttView,
      ConfigEditor: GanttConfigEditor,
      // M43 item 8: bars need at least one date to sit on.
      requires: [{ kinds: ["date", "datetime"] }],
    },
  ],
});
