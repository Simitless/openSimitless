import { useState } from "react";
import { defineClientPlugin, type EntryLike, type ViewProps } from "@simitless/plugin-sdk/client";

/**
 * Hierarchy view over nested records (legacy tree): each entry expands to
 * reveal its sub-table children, fetched through the host's
 * ViewContext.listChildren.
 *
 * B32 — `folder` used to be registered here too, as the same component with a
 * 📁 for an icon. That was a misreading: legacy's folder view has no child
 * expansion anywhere in it, it is a tiled wall of records showing each one's
 * file. It now lives in `@simitless/view-gallery`, which is where tiled walls
 * are built.
 */

function ChildList({
  typeId,
  parentEntryId,
  context,
  onEdit,
  depthLabel,
}: Pick<ViewProps, "context" | "onEdit"> & {
  typeId: string;
  parentEntryId: string;
  depthLabel: string;
}) {
  const [children, setChildren] = useState<EntryLike[] | null>(null);
  const [loading, setLoading] = useState(false);
  const list = context?.listChildren;

  if (!list)
    return <p className="text-xs text-gray-500 dark:text-gray-400">child lookups unavailable</p>;
  if (children === null && !loading) {
    setLoading(true);
    list(typeId, parentEntryId)
      .then(setChildren)
      .catch(() => setChildren([]))
      .finally(() => setLoading(false));
  }
  if (children === null)
    return <p className="text-xs text-gray-500 dark:text-gray-400">loading…</p>;
  return (
    <ul className="ml-5 border-l pl-3">
      {children.map((child) => {
        const firstValue = Object.values(child.data).find((value) => typeof value === "string");
        return (
          <li key={child.id} className="py-0.5 text-sm">
            <span className="mr-1 text-gray-300">{depthLabel}</span>
            <button type="button" className="hover:underline" onClick={() => onEdit(child.id)}>
              {typeof firstValue === "string" && firstValue !== ""
                ? firstValue.slice(0, 80)
                : `#${child.id.slice(0, 8)}`}
            </button>
          </li>
        );
      })}
      {children.length === 0 && (
        <li className="py-0.5 text-xs text-gray-500 dark:text-gray-400">empty</li>
      )}
    </ul>
  );
}

function TreeNode({
  entry,
  fields,
  renderCell,
  onEdit,
  context,
  icon,
}: Pick<ViewProps, "fields" | "config" | "renderCell" | "onEdit" | "context"> & {
  entry: EntryLike;
  icon: string;
}) {
  const [open, setOpen] = useState(false);
  const subTables = context?.subTables ?? [];
  const [title] = fields;
  return (
    <li className="py-1">
      <span className="flex items-center gap-2">
        {subTables.length > 0 ? (
          <button
            type="button"
            className="w-4 text-gray-500 dark:text-gray-400 hover:text-gray-700"
            onClick={() => setOpen((previous) => !previous)}
          >
            {open ? "▾" : "▸"}
          </button>
        ) : (
          <span className="w-4" />
        )}
        <span>{icon}</span>
        <button
          type="button"
          className="font-medium hover:underline"
          onClick={() => onEdit(entry.id)}
        >
          {title ? renderCell(title, entry.data[title.id]) : entry.id.slice(0, 8)}
        </button>
      </span>
      {open &&
        subTables.map((subTable) => (
          <div key={subTable.id} className="ml-6">
            <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
              {subTable.name}
            </p>
            <ChildList
              typeId={subTable.id}
              parentEntryId={entry.id}
              context={context}
              onEdit={onEdit}
              depthLabel="•"
            />
          </div>
        ))}
      {open && subTables.length === 0 && (
        <p className="ml-6 text-xs text-gray-500 dark:text-gray-400">no sub-tables on this table</p>
      )}
    </li>
  );
}

function makeHierarchyView(icon: string): (props: ViewProps) => React.ReactNode {
  return function HierarchyView(props: ViewProps) {
    return (
      <ul className="rounded-lg border px-3 py-2">
        {props.entries.map((entry) => (
          <TreeNode key={entry.id} entry={entry} icon={icon} {...props} />
        ))}
        {props.entries.length === 0 && (
          <li className="py-1 text-gray-500 dark:text-gray-400">No entries.</li>
        )}
      </ul>
    );
  };
}

export default defineClientPlugin({
  name: "@simitless/view-tree",
  views: [
    {
      kind: "tree",
      name: "Tree",
      View: makeHierarchyView("🌿"),
      // M43 item 8: this tree renders SUB-TABLE children (not legacy's
      // self-relation), so the thing it cannot do without is a sub-table.
      requires: [{ kinds: ["object"] }],
    },
  ],
});
