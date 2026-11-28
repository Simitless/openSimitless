import {
  defineClientPlugin,
  expandSpanOccurrences,
  instantToWall,
  parseStoredInstant,
  recurrenceZone,
  useFieldZone,
  useWorkspaceZone,
  type ViewConfigEditorProps,
  type ViewProps,
} from "@simitless/plugin-sdk/client";

/** Agenda (legacy agenda): chronological list grouped by day. */

function DateFieldEditor({ config, onChange, fields }: ViewConfigEditorProps) {
  const dateFields = fields.filter((field) =>
    ["date", "datetime", "startend"].includes(field.kind),
  );
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-gray-500">Date field</span>
      <select
        className="rounded border px-2 py-1"
        value={typeof config.dateFieldId === "string" ? config.dateFieldId : ""}
        onChange={(event) => onChange({ ...config, dateFieldId: event.target.value || undefined })}
      >
        <option value="">—</option>
        {dateFields.map((field) => (
          <option key={field.id} value={field.id}>
            {field.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function AgendaView({ entries, fields, config, renderCell, onEdit }: ViewProps) {
  const dateField = fields.find((field) => field.id === config.dateFieldId);
  // On the date field's clock: its pin, else the view's display zone (#400).
  const zone = useFieldZone(dateField?.config ?? {});
  const workspaceZone = useWorkspaceZone();
  if (!dateField) {
    return (
      <p className="text-sm text-gray-500 dark:text-gray-400">
        Pick a date field to use the agenda view.
      </p>
    );
  }
  const titleField = fields.find((field) => field.id !== dateField.id);

  /**
   * Every row is keyed by its wall clock in the field's zone (its pin, else
   * the reader's), because that is what the agenda groups on: an event at
   * 23:30 UTC belongs under *tomorrow* for a reader in Paris, and slicing the
   * stored instant would file it under today with a time nobody in the room
   * recognises.
   */
  const wallOf = (raw: unknown): string | null => {
    if (typeof raw !== "string" || raw === "") return null;
    // A zone-less date stays the day it names; nothing to convert.
    if (dateField.kind === "date") return raw.slice(0, 10);
    const instant = parseStoredInstant(raw, zone);
    return instant ? instantToWall(instant, zone) : null;
  };

  const dated =
    dateField.kind === "startend"
      ? // Event spans: expand recurrences into the next 90 days.
        (() => {
          const rangeStart = new Date();
          rangeStart.setDate(rangeStart.getDate() - 7);
          const rangeEnd = new Date();
          rangeEnd.setDate(rangeEnd.getDate() + 90);
          return entries
            .flatMap((entry) =>
              // Repeated on the event's clock, listed on the reader's (#394):
              // `zone` decides only which day an occurrence is shown under.
              expandSpanOccurrences(
                entry.data[dateField.id],
                rangeStart,
                rangeEnd,
                30,
                recurrenceZone(entry.data[dateField.id], dateField.config?.zone, workspaceZone),
              ).map((occurrence) => ({ entry, raw: instantToWall(occurrence.start, zone) })),
            )
            .sort((a, b) => a.raw.localeCompare(b.raw));
        })()
      : entries
          .map((entry) => ({ entry, raw: wallOf(entry.data[dateField.id]) }))
          .filter(
            (item): item is { entry: typeof item.entry; raw: string } =>
              typeof item.raw === "string",
          )
          .sort((a, b) => a.raw.localeCompare(b.raw));

  const byDay = new Map<string, typeof dated>();
  for (const item of dated) {
    const day = item.raw.slice(0, 10);
    byDay.set(day, [...(byDay.get(day) ?? []), item]);
  }

  return (
    <div className="space-y-4">
      {[...byDay.entries()].map(([day, items]) => (
        <section key={day}>
          <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            {new Intl.DateTimeFormat(undefined, { dateStyle: "full" }).format(
              new Date(`${day}T00:00`),
            )}
          </h4>
          <ul className="divide-y rounded-lg border">
            {items.map(({ entry, raw }) => (
              <li key={entry.id} className="flex items-center gap-3 px-3 py-2 hover:bg-gray-50">
                <span className="w-12 text-sm tabular-nums text-gray-500 dark:text-gray-400">
                  {raw.length > 10 ? raw.slice(11, 16) : ""}
                </span>
                <button
                  type="button"
                  className="text-left font-medium hover:underline"
                  onClick={() => onEdit(entry.id)}
                >
                  {titleField
                    ? renderCell(titleField, entry.data[titleField.id])
                    : entry.id.slice(0, 8)}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {dated.length === 0 && <p className="text-gray-500 dark:text-gray-400">No dated entries.</p>}
    </div>
  );
}

export default defineClientPlugin({
  name: "@simitless/view-agenda",
  views: [
    {
      kind: "agenda",
      name: "Agenda",
      View: AgendaView,
      ConfigEditor: DateFieldEditor,
      // M43 item 8: an agenda needs something dated to list (legacy autofields.req).
      requires: [{ kinds: ["date", "datetime", "startend"] }],
    },
  ],
});
