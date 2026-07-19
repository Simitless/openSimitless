import {
  defineClientPlugin,
  type FieldLike,
  type ViewConfigEditorProps,
  type ViewProps,
} from "@simitless/plugin-sdk/client";

/** Fields whose values make natural kanban columns. */
function groupableFields(fields: FieldLike[]): FieldLike[] {
  return fields.filter((field) =>
    ["dropdownselect", "valueselect", "checkbox", "toggle", "checkicon", "rating"].includes(
      field.kind,
    ),
  );
}

function GroupByEditor({ config, onChange, fields }: ViewConfigEditorProps) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-gray-500">Group by</span>
      <select
        className="rounded border px-2 py-1"
        value={typeof config.groupByFieldId === "string" ? config.groupByFieldId : ""}
        onChange={(event) => onChange({ ...config, groupByFieldId: event.target.value || undefined })}
      >
        <option value="">—</option>
        {groupableFields(fields).map((field) => (
          <option key={field.id} value={field.id}>
            {field.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function KanbanView({ entries, fields, config, renderCell, onEdit }: ViewProps) {
  const groupField = fields.find((field) => field.id === config.groupByFieldId);
  if (!groupField) {
    return <p className="text-sm text-gray-400">Pick a “group by” field to use the kanban view.</p>;
  }

  const options = Array.isArray(groupField.config.options)
    ? (groupField.config.options as string[])
    : [...new Set(entries.map((entry) => String(entry.data[groupField.id] ?? "")))].filter(Boolean);
  const columns: { key: string; label: string }[] = [
    ...options.map((option) => ({ key: option, label: option })),
    { key: "", label: "—" },
  ];
  const titleField = fields.find((field) => field.id !== groupField.id);

  return (
    <div className="flex gap-3 overflow-x-auto pb-2">
      {columns.map((column) => {
        const columnEntries = entries.filter(
          (entry) => String(entry.data[groupField.id] ?? "") === column.key,
        );
        return (
          <div key={column.key || "__none"} className="w-64 shrink-0 rounded-lg bg-gray-50 p-2">
            <h4 className="mb-2 px-1 text-sm font-semibold text-gray-600">
              {column.label}
              <span className="ml-1 text-gray-400">({columnEntries.length})</span>
            </h4>
            <div className="space-y-2">
              {columnEntries.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  className="block w-full rounded border bg-white p-2 text-left text-sm shadow-sm hover:shadow"
                  onClick={() => onEdit(entry.id)}
                >
                  {titleField ? renderCell(titleField, entry.data[titleField.id]) : entry.id}
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default defineClientPlugin({
  name: "@simitless/view-kanban",
  views: [{ kind: "kanban", name: "Kanban", View: KanbanView, ConfigEditor: GroupByEditor }],
});
