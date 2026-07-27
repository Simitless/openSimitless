import {
  defineClientPlugin,
  type FieldLike,
  type ViewConfigEditorProps,
  type ViewPlugin,
  type ViewProps,
} from "@simitless/plugin-sdk/client";

/**
 * List family (legacy indexlist/checklist/bulletlist/orderlist): one row
 * per entry, first visible field as the label, remaining fields inline.
 */

function visibleFields(fields: FieldLike[], config: Record<string, unknown>): FieldLike[] {
  const ids = Array.isArray(config.visibleFieldIds) ? (config.visibleFieldIds as string[]) : null;
  return ids && ids.length > 0 ? fields.filter((field) => ids.includes(field.id)) : fields;
}

function ListRow({
  entry,
  fields,
  renderCell,
  onEdit,
  marker,
}: Pick<ViewProps, "renderCell" | "onEdit"> & {
  entry: ViewProps["entries"][number];
  fields: FieldLike[];
  marker?: React.ReactNode;
}) {
  const [label, ...rest] = fields;
  return (
    <li className="flex items-center gap-3 px-3 py-2 hover:bg-gray-50">
      {marker}
      <button
        type="button"
        className="text-left font-medium hover:underline"
        onClick={() => onEdit(entry.id)}
      >
        {label ? renderCell(label, entry.data[label.id]) : entry.id.slice(0, 8)}
      </button>
      <span className="flex flex-wrap gap-3 text-sm text-gray-500">
        {rest.slice(0, 4).map((field) => (
          <span key={field.id}>{renderCell(field, entry.data[field.id])}</span>
        ))}
      </span>
    </li>
  );
}

function makeListView(
  kind: string,
  markerOf: (index: number) => React.ReactNode,
): (props: ViewProps) => React.ReactNode {
  return function ListView({ entries, fields, config, renderCell, onEdit }: ViewProps) {
    const shown = visibleFields(fields, config);
    return (
      <ul className={`divide-y rounded-lg border ${kind === "orderlist" ? "tabular-nums" : ""}`}>
        {entries.map((entry, index) => (
          <ListRow
            key={entry.id}
            entry={entry}
            fields={shown}
            renderCell={renderCell}
            onEdit={onEdit}
            marker={markerOf(index)}
          />
        ))}
        {entries.length === 0 && <li className="px-3 py-3 text-gray-400">No entries.</li>}
      </ul>
    );
  };
}

function CheckFieldEditor({ config, onChange, fields }: ViewConfigEditorProps) {
  const booleans = fields.filter((field) =>
    ["checkbox", "toggle", "checkicon"].includes(field.kind),
  );
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-gray-500">Check field</span>
      <select
        className="rounded border px-2 py-1"
        value={typeof config.checkFieldId === "string" ? config.checkFieldId : ""}
        onChange={(event) => onChange({ ...config, checkFieldId: event.target.value || undefined })}
      >
        <option value="">—</option>
        {booleans.map((field) => (
          <option key={field.id} value={field.id}>
            {field.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function ChecklistView({ entries, fields, config, renderCell, onEdit }: ViewProps) {
  const checkField = fields.find((field) => field.id === config.checkFieldId);
  const shown = visibleFields(fields, config).filter((field) => field.id !== checkField?.id);
  return (
    <ul className="divide-y rounded-lg border">
      {entries.map((entry) => {
        const done = checkField ? entry.data[checkField.id] === true : false;
        return (
          <li key={entry.id} className="flex items-center gap-3 px-3 py-2 hover:bg-gray-50">
            <span className={done ? "text-green-600" : "text-gray-300"}>{done ? "☑" : "☐"}</span>
            <button
              type="button"
              className={`text-left font-medium hover:underline ${done ? "text-gray-400 line-through" : ""}`}
              onClick={() => onEdit(entry.id)}
            >
              {shown[0] ? renderCell(shown[0], entry.data[shown[0].id]) : entry.id.slice(0, 8)}
            </button>
          </li>
        );
      })}
      {entries.length === 0 && <li className="px-3 py-3 text-gray-400">No entries.</li>}
    </ul>
  );
}

const views: ViewPlugin[] = [
  {
    kind: "bulletlist",
    name: "List",
    View: makeListView("bulletlist", () => <span className="text-gray-300">•</span>),
  },
  {
    kind: "indexlist",
    name: "Indexed list",
    View: makeListView("indexlist", (index) => (
      <span className="w-6 text-right text-sm tabular-nums text-gray-400">{index + 1}.</span>
    )),
  },
  {
    kind: "orderlist",
    name: "Ordered list",
    View: makeListView("orderlist", (index) => (
      <span className="w-6 text-right text-sm tabular-nums text-gray-400">{index + 1}</span>
    )),
  },
  { kind: "checklist", name: "Checklist", View: ChecklistView, ConfigEditor: CheckFieldEditor },
];

export default defineClientPlugin({ name: "@simitless/view-lists", views });
