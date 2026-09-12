import { defineClientPlugin, type FieldLike, type ViewProps } from "@simitless/plugin-sdk/client";

function visibleFields(fields: FieldLike[], config: Record<string, unknown>): FieldLike[] {
  const ids = Array.isArray(config.visibleFieldIds) ? (config.visibleFieldIds as string[]) : null;
  return ids && ids.length > 0 ? fields.filter((field) => ids.includes(field.id)) : fields;
}

function CardsView({
  entries,
  fields,
  config,
  renderCell,
  onEdit,
  onDelete,
  selected,
  onToggleSelect,
}: ViewProps) {
  const shown = visibleFields(fields, config);
  const [title, ...rest] = shown;
  // B18 — the same ticks as the table's checkbox column: the host owns the
  // set, so switching here from the table keeps it, and the bulk bar acts on
  // it either way. No callback means the host has bulk actions off; drawing a
  // tick then would offer a selection nothing can spend.
  const ticked = new Set(selected ?? []);
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {entries.map((entry) => (
        <div
          key={entry.id}
          className="rounded-lg border p-4 hover:shadow-sm"
          data-testid="entry-card"
        >
          {(title || onToggleSelect) && (
            <div className="mb-2 flex items-start gap-2 font-medium">
              {onToggleSelect && (
                <input
                  type="checkbox"
                  className="mt-1"
                  aria-label="Select record"
                  checked={ticked.has(entry.id)}
                  onChange={(event) => onToggleSelect(entry.id, event.target.checked)}
                />
              )}
              {title && (
                <span className="min-w-0 flex-1">{renderCell(title, entry.data[title.id])}</span>
              )}
            </div>
          )}
          <dl className="space-y-1 text-sm">
            {rest.map((field) => (
              <div key={field.id} className="flex justify-between gap-2">
                <dt className="text-gray-500 dark:text-gray-400">{field.name}</dt>
                <dd className="text-right">{renderCell(field, entry.data[field.id])}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-3 flex justify-end gap-3 text-sm">
            <button
              className="text-blue-600 hover:underline"
              type="button"
              onClick={() => onEdit(entry.id)}
            >
              Edit
            </button>
            <button
              className="text-red-600 dark:text-red-400 hover:underline"
              type="button"
              onClick={() => onDelete(entry.id)}
            >
              Delete
            </button>
          </div>
        </div>
      ))}
      {entries.length === 0 && <p className="text-gray-500 dark:text-gray-400">No entries.</p>}
    </div>
  );
}

export default defineClientPlugin({
  name: "@simitless/view-cards",
  views: [{ kind: "cards", name: "Cards", View: CardsView }],
});
