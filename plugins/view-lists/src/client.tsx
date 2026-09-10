import {
  defineClientPlugin,
  type FieldLike,
  type ViewConfigEditorProps,
  type ViewPlugin,
  type ViewProps,
} from "@simitless/plugin-sdk/client";
import { useState } from "react";

/**
 * List family (legacy indexlist/checklist/bulletlist/orderlist): one row
 * per entry, first visible field as the label, remaining fields inline.
 */

function visibleFields(fields: FieldLike[], config: Record<string, unknown>): FieldLike[] {
  const ids = Array.isArray(config.visibleFieldIds) ? (config.visibleFieldIds as string[]) : null;
  return ids && ids.length > 0 ? fields.filter((field) => ids.includes(field.id)) : fields;
}

interface DragHandlers {
  dragging: boolean;
  onDragStart: (event: React.DragEvent) => void;
  onDragEnd: () => void;
  onDragOver: (event: React.DragEvent) => void;
  onDrop: (event: React.DragEvent) => void;
  onKeyDown: (event: React.KeyboardEvent) => void;
  position: string;
}

function ListRow({
  entry,
  fields,
  renderCell,
  onEdit,
  marker,
  drag,
}: Pick<ViewProps, "renderCell" | "onEdit"> & {
  entry: ViewProps["entries"][number];
  fields: FieldLike[];
  marker?: React.ReactNode;
  drag?: DragHandlers;
}) {
  const [label, ...rest] = fields;
  return (
    <li
      className={`flex items-center gap-3 px-3 py-2 hover:bg-gray-50 ${
        drag?.dragging ? "opacity-40" : ""
      }`}
      draggable={drag !== undefined}
      onDragStart={drag?.onDragStart}
      onDragEnd={drag?.onDragEnd}
      onDragOver={drag?.onDragOver}
      onDrop={drag?.onDrop}
    >
      {drag && (
        // The keyboard equivalent of dragging the row: a focusable handle
        // that moves it with ↑/↓. A drag with no keyboard path is a feature
        // only some people get.
        <button
          type="button"
          aria-label={`Reorder — ${drag.position}. Up and down arrow keys move this row.`}
          title="Drag to reorder, or focus and use ↑/↓"
          className="cursor-grab select-none px-1 text-gray-300 hover:text-gray-500 active:cursor-grabbing"
          onKeyDown={drag.onKeyDown}
        >
          ⠿
        </button>
      )}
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

/**
 * B32 — drag-to-reorder for the ordered list (legacy orderlist).
 *
 * Only when the table HAS a manual-order field and the host offers
 * `context.reorder`: without somewhere to store the order, a rearranged list
 * would spring back on the next read, which is worse than no dragging. The
 * whole visible order is sent at once and the server renumbers it in one
 * transaction (moving one row shifts the ones it passed).
 */
function useReorder(
  entries: ViewProps["entries"],
  fields: FieldLike[],
  context: ViewProps["context"],
) {
  const [order, setOrder] = useState<string[] | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const orderField = fields.find((field) => field.kind === "order");
  const enabled = orderField !== undefined && typeof context?.reorder === "function";

  // The list as shown: the optimistic order while a save is in flight,
  // falling back to the server's whenever the ids change under us.
  const ids = entries.map((entry) => entry.id);
  const shownIds =
    order && order.length === ids.length && order.every((id) => ids.includes(id)) ? order : ids;
  const shown = shownIds
    .map((id) => entries.find((entry) => entry.id === id))
    .filter((entry): entry is ViewProps["entries"][number] => entry !== undefined);

  const move = (fromId: string, toIndex: number) => {
    if (!enabled || !orderField) return;
    const from = shownIds.indexOf(fromId);
    const target = Math.max(0, Math.min(shownIds.length - 1, toIndex));
    if (from < 0 || from === target) return;
    const next = [...shownIds];
    next.splice(target, 0, ...next.splice(from, 1));
    setOrder(next);
    void context?.reorder?.(orderField.id, next);
  };

  return { enabled, dragging, setDragging, shown, shownIds, move };
}

function makeListView(
  kind: string,
  markerOf: (index: number) => React.ReactNode,
): (props: ViewProps) => React.ReactNode {
  return function ListView({ entries, fields, config, renderCell, onEdit, context }: ViewProps) {
    const shownFields = visibleFields(fields, config);
    const reorder = useReorder(entries, fields, context);
    // Reordering is what an *ordered* list is for; the other list kinds
    // render the same rows without the handle.
    const draggable = kind === "orderlist" && reorder.enabled;
    const rows = draggable ? reorder.shown : entries;
    return (
      <ul className={`divide-y rounded-lg border ${kind === "orderlist" ? "tabular-nums" : ""}`}>
        {rows.map((entry, index) => (
          <ListRow
            key={entry.id}
            entry={entry}
            fields={shownFields}
            renderCell={renderCell}
            onEdit={onEdit}
            marker={markerOf(index)}
            drag={
              draggable
                ? {
                    dragging: reorder.dragging === entry.id,
                    position: `position ${index + 1} of ${rows.length}`,
                    onDragStart: (event) => {
                      event.dataTransfer.setData("text/plain", entry.id);
                      event.dataTransfer.effectAllowed = "move";
                      reorder.setDragging(entry.id);
                    },
                    onDragEnd: () => reorder.setDragging(null),
                    onDragOver: (event) => {
                      if (reorder.dragging) event.preventDefault();
                    },
                    onDrop: (event) => {
                      event.preventDefault();
                      const moved = reorder.dragging ?? event.dataTransfer.getData("text/plain");
                      reorder.setDragging(null);
                      if (moved && moved !== entry.id) reorder.move(moved, index);
                    },
                    onKeyDown: (event) => {
                      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                      event.preventDefault();
                      reorder.move(entry.id, index + (event.key === "ArrowDown" ? 1 : -1));
                    },
                  }
                : undefined
            }
          />
        ))}
        {rows.length === 0 && (
          <li className="px-3 py-3 text-gray-500 dark:text-gray-400">No entries.</li>
        )}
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
              className={`text-left font-medium hover:underline ${done ? "text-gray-500 dark:text-gray-400 line-through" : ""}`}
              onClick={() => onEdit(entry.id)}
            >
              {shown[0] ? renderCell(shown[0], entry.data[shown[0].id]) : entry.id.slice(0, 8)}
            </button>
          </li>
        );
      })}
      {entries.length === 0 && (
        <li className="px-3 py-3 text-gray-500 dark:text-gray-400">No entries.</li>
      )}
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
      <span className="w-6 text-right text-sm tabular-nums text-gray-500 dark:text-gray-400">
        {index + 1}.
      </span>
    )),
  },
  {
    kind: "orderlist",
    // M43 item 8: manual ordering is the kind's whole point (legacy req).
    requires: [{ kinds: ["order"] }],
    name: "Ordered list",
    View: makeListView("orderlist", (index) => (
      <span className="w-6 text-right text-sm tabular-nums text-gray-500 dark:text-gray-400">
        {index + 1}
      </span>
    )),
  },
  {
    kind: "checklist",
    name: "Checklist",
    View: ChecklistView,
    ConfigEditor: CheckFieldEditor,
    // M43 item 8: the box to tick — CheckFieldEditor's own candidate list.
    requires: [{ kinds: ["checkbox", "toggle", "checkicon"] }],
  },
];

export default defineClientPlugin({ name: "@simitless/view-lists", views });
