import {
  defineClientPlugin,
  type FieldLike,
  type ViewConfigEditorProps,
  type ViewProps,
} from "@simitless/plugin-sdk/client";
import { useState } from "react";

const GROUPABLE = [
  "dropdownselect",
  "valueselect",
  "buttonselect",
  "checkbox",
  "toggle",
  "checkicon",
  "rating",
];

/** Fields whose values make natural kanban columns. */
function groupableFields(fields: FieldLike[]): FieldLike[] {
  return fields.filter((field) => GROUPABLE.includes(field.kind));
}

function GroupByEditor({ config, onChange, fields }: ViewConfigEditorProps) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-gray-500">Group by</span>
      <select
        className="rounded border px-2 py-1"
        value={typeof config.groupByFieldId === "string" ? config.groupByFieldId : ""}
        onChange={(event) =>
          onChange({ ...config, groupByFieldId: event.target.value || undefined })
        }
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

/**
 * What a card says beneath its title, in the table's order. A title alone
 * makes a board of names, and every other question costs a click.
 */
function onCard(
  config: Record<string, unknown>,
  fields: FieldLike[],
  ...not: (FieldLike | undefined)[]
): FieldLike[] {
  const ids = Array.isArray(config.visibleFieldIds) ? config.visibleFieldIds : [];
  return fields.filter((field) => ids.includes(field.id) && !not.includes(field));
}

const isBlank = (value: unknown) =>
  value === undefined ||
  value === null ||
  value === "" ||
  (Array.isArray(value) && value.length === 0);

function BoardEditor(props: ViewConfigEditorProps) {
  const { config, onChange, fields } = props;
  const group = fields.find((field) => field.id === config.groupByFieldId);
  const title = fields.find((field) => field !== group);
  const shown = onCard(config, fields).map((field) => field.id);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <GroupByEditor {...props} />
      <details className="relative text-sm">
        <summary className="cursor-pointer text-gray-500 dark:text-gray-400">
          On the card{shown.length > 0 && ` (${shown.length})`}
        </summary>
        <div className="absolute z-20 mt-1 max-h-72 w-56 space-y-1 overflow-y-auto rounded-lg border bg-white p-3 shadow-lg dark:bg-gray-900">
          {fields
            .filter((field) => field !== group && field !== title)
            .map((field) => (
              <label key={field.id} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={shown.includes(field.id)}
                  onChange={(event) =>
                    onChange({
                      ...config,
                      visibleFieldIds: event.target.checked
                        ? [...shown, field.id]
                        : shown.filter((id) => id !== field.id),
                    })
                  }
                />
                {field.name}
              </label>
            ))}
        </div>
      </details>
    </div>
  );
}

/**
 * B32 — moving a card between columns.
 *
 * A boolean group field's columns are its two states, so the value written
 * has to match the field's own type rather than always being the column's
 * string key: dropping onto "Done" on a checkbox-grouped board must store
 * `true`, not `"true"`.
 */
function columnValue(groupField: FieldLike, key: string): unknown {
  if (key === "") return null;
  if (["checkbox", "toggle", "checkicon"].includes(groupField.kind)) return key === "true";
  if (groupField.kind === "rating") {
    const parsed = Number(key);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return key;
}

function KanbanView({ entries, fields, config, renderCell, onEdit, onPatch }: ViewProps) {
  const [dragging, setDragging] = useState<string | null>(null);
  const [overColumn, setOverColumn] = useState<string | null>(null);
  const groupField = fields.find((field) => field.id === config.groupByFieldId);
  if (!groupField) {
    return (
      <p className="text-sm text-gray-500 dark:text-gray-400">
        Pick a “group by” field to use the kanban view.
      </p>
    );
  }

  const options = Array.isArray(groupField.config.options)
    ? (groupField.config.options as string[])
    : [...new Set(entries.map((entry) => String(entry.data[groupField.id] ?? "")))].filter(Boolean);
  const columns: { key: string; label: string }[] = [
    ...options.map((option) => ({ key: option, label: option })),
    { key: "", label: "—" },
  ];
  const titleField = fields.find((field) => field.id !== groupField.id);
  const extra = onCard(config, fields, groupField, titleField);
  const movable = typeof onPatch === "function";

  const moveTo = (entryId: string, key: string) => {
    onPatch?.(entryId, { [groupField.id]: columnValue(groupField, key) });
  };
  /** Keyboard equivalent of the drag: ← / → on a focused card. */
  const nudge = (entryId: string, fromKey: string, delta: number) => {
    const index = columns.findIndex((column) => column.key === fromKey);
    const next = columns[index + delta];
    if (next) moveTo(entryId, next.key);
  };

  return (
    <div className="flex gap-3 overflow-x-auto pb-2">
      {columns.map((column) => {
        const columnEntries = entries.filter(
          (entry) => String(entry.data[groupField.id] ?? "") === column.key,
        );
        return (
          // A drop target is a pointer-only affordance. The keyboard path to the
          // same outcome lives on the cards themselves (←/→ moves the focused card
          // between columns), so giving this column a role would announce an
          // interactive element keyboard users can neither reach usefully nor need.
          // biome-ignore lint/a11y/noStaticElementInteractions: pointer-only drop zone; see above
          <div
            key={column.key || "__none"}
            className={`w-64 shrink-0 rounded-lg p-2 ${
              overColumn === column.key ? "bg-blue-50 ring-2 ring-blue-300" : "bg-gray-50"
            }`}
            onDragOver={(event) => {
              if (!movable || !dragging) return;
              event.preventDefault(); // without this the drop never fires
              setOverColumn(column.key);
            }}
            onDragLeave={() =>
              setOverColumn((current) => (current === column.key ? null : current))
            }
            onDrop={(event) => {
              event.preventDefault();
              setOverColumn(null);
              const entryId = dragging ?? event.dataTransfer.getData("text/plain");
              setDragging(null);
              if (!entryId) return;
              const entry = entries.find((candidate) => candidate.id === entryId);
              // Dropping a card back where it started is not an edit.
              if (entry && String(entry.data[groupField.id] ?? "") === column.key) return;
              moveTo(entryId, column.key);
            }}
          >
            <h4 className="mb-2 px-1 text-sm font-semibold text-gray-600">
              {column.label}
              <span className="ml-1 text-gray-500 dark:text-gray-400">
                ({columnEntries.length})
              </span>
            </h4>
            <div className="space-y-2">
              {columnEntries.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  draggable={movable}
                  aria-label={
                    movable
                      ? `${titleField ? "" : entry.id} in ${column.label}. Left and right arrow keys move it between columns.`
                      : undefined
                  }
                  className={`block w-full rounded border bg-white p-2 text-left text-sm shadow-sm hover:shadow ${
                    movable ? "cursor-grab active:cursor-grabbing" : ""
                  } ${dragging === entry.id ? "opacity-40" : ""}`}
                  onDragStart={(event) => {
                    event.dataTransfer.setData("text/plain", entry.id);
                    event.dataTransfer.effectAllowed = "move";
                    setDragging(entry.id);
                  }}
                  onDragEnd={() => {
                    setDragging(null);
                    setOverColumn(null);
                  }}
                  onKeyDown={(event) => {
                    if (!movable) return;
                    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                    event.preventDefault();
                    nudge(entry.id, column.key, event.key === "ArrowRight" ? 1 : -1);
                  }}
                  onClick={() => onEdit(entry.id)}
                >
                  {titleField ? renderCell(titleField, entry.data[titleField.id]) : entry.id}
                  {extra.some((field) => !isBlank(entry.data[field.id])) && (
                    <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-gray-600 dark:text-gray-300">
                      {extra
                        .filter((field) => !isBlank(entry.data[field.id]))
                        .map((field) => (
                          <span key={field.id} title={field.name}>
                            {renderCell(field, entry.data[field.id])}
                          </span>
                        ))}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Kanban as a vertical grouped list (legacy kanbanlist). */
function KanbanListView({ entries, fields, config, renderCell, onEdit }: ViewProps) {
  const groupField = fields.find((field) => field.id === config.groupByFieldId);
  if (!groupField) {
    return (
      <p className="text-sm text-gray-500 dark:text-gray-400">
        Pick a “group by” field to use the grouped list.
      </p>
    );
  }
  const options = Array.isArray(groupField.config.options)
    ? (groupField.config.options as string[])
    : [...new Set(entries.map((entry) => String(entry.data[groupField.id] ?? "")))].filter(Boolean);
  const titleField = fields.find((field) => field.id !== groupField.id);
  const groups: { key: string; label: string }[] = [
    ...options.map((option) => ({ key: option, label: option })),
    { key: "", label: "—" },
  ];

  return (
    <div className="space-y-4">
      {groups.map((group) => {
        const groupEntries = entries.filter(
          (entry) => String(entry.data[groupField.id] ?? "") === group.key,
        );
        if (groupEntries.length === 0) return null;
        return (
          <section key={group.key || "__none"}>
            <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
              {group.label} ({groupEntries.length})
            </h4>
            <ul className="divide-y rounded-lg border">
              {groupEntries.map((entry) => (
                <li key={entry.id} className="px-3 py-2 hover:bg-gray-50">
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
        );
      })}
    </div>
  );
}

export default defineClientPlugin({
  name: "@simitless/view-kanban",
  views: [
    // M43 item 8: columns come from a groupable field — the same list
    // GroupByEditor offers (legacy autofields.req named the select family).
    {
      kind: "kanban",
      name: "Kanban",
      View: KanbanView,
      ConfigEditor: BoardEditor,
      requires: [{ kinds: GROUPABLE }],
    },
    {
      kind: "kanbanlist",
      name: "Grouped list",
      View: KanbanListView,
      ConfigEditor: GroupByEditor,
      requires: [{ kinds: GROUPABLE }],
    },
  ],
});
