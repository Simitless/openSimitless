import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { api, PAGE_KIND, type Entry, type TypeNode } from "../api";
import { useT } from "../i18n";

/** Depth-first order, roots first — a flat indented list rather than a collapsible tree (P1). */
function orderedPages(entries: Entry[]): { entry: Entry; depth: number }[] {
  const byParent = new Map<string | null, Entry[]>();
  for (const entry of entries) {
    const list = byParent.get(entry.parentId) ?? [];
    list.push(entry);
    byParent.set(entry.parentId, list);
  }
  for (const list of byParent.values()) {
    list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }
  const out: { entry: Entry; depth: number }[] = [];
  const walk = (parentId: string | null, depth: number) => {
    for (const entry of byParent.get(parentId) ?? []) {
      out.push({ entry, depth });
      walk(entry.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

/**
 * M60 P1: the app sidebar's "Pages" section — a notebook page is an entry of
 * the app's one `page`-kind type (created on first use), tree-nested via
 * `entries.parentId` exactly like a table's nested sub-records.
 */
export default function PagesTree({
  workspaceId,
  appId,
  allTypes,
  navItem,
  onNavigate,
  canCreate = true,
}: {
  workspaceId: string;
  appId: string;
  allTypes: TypeNode[];
  navItem: string;
  onNavigate?: () => void;
  /** Whether to offer "New page". False hides the form — and, with no pages, the section. */
  canCreate?: boolean;
}) {
  const t = useT();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pageType = allTypes.find((node) => node.kind === PAGE_KIND && node.parentId === null);
  const titleField = pageType
    ? allTypes.find((node) => node.parentId === pageType.id && node.kind === "text")
    : undefined;

  const pages = useQuery({
    queryKey: ["entries", workspaceId, appId, pageType?.id],
    queryFn: () => api.entries(workspaceId, appId, pageType!.id),
    enabled: Boolean(pageType),
  });

  const [newPageName, setNewPageName] = useState("");
  const [creating, setCreating] = useState(false);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["types", workspaceId, appId] });
    void queryClient.invalidateQueries({ queryKey: ["entries", workspaceId, appId] });
  };

  const createPage = async () => {
    const name = newPageName.trim();
    if (!name || creating) return;
    setCreating(true);
    try {
      // First page ever in this app: the container type (with its Title/Body
      // fields) is created on demand rather than when the app itself is
      // created, so an app with no notebook pays nothing for the feature.
      let type = pageType;
      let titleFieldId = titleField?.id;
      if (!type) {
        type = await api.createType(workspaceId, appId, { kind: PAGE_KIND, name: t("app.pages") });
        const fields = await api.types(workspaceId, appId);
        titleFieldId = fields.find(
          (node) => node.parentId === type!.id && node.kind === "text",
        )?.id;
      }
      const entry = await api.createEntry(workspaceId, appId, {
        typeId: type.id,
        data: titleFieldId ? { [titleFieldId]: name } : {},
      });
      setNewPageName("");
      invalidate();
      void navigate({
        to: "/w/$workspaceId/a/$appId/pages/$pageId",
        params: { workspaceId, appId, pageId: entry.id },
      });
      onNavigate?.();
    } finally {
      setCreating(false);
    }
  };

  const rows = pages.data ? orderedPages(pages.data) : [];

  // Nothing to read and nothing to add: a "Pages" heading over an empty space.
  if (!canCreate && rows.length === 0) return null;

  return (
    <div>
      <p className="mb-1 px-3 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
        {t("app.pages")}
      </p>
      <ul className="flex flex-col gap-0.5">
        {rows.map(({ entry, depth }) => (
          <li key={entry.id}>
            <Link
              className={navItem}
              style={{ paddingLeft: `${0.75 + depth * 0.9}rem` }}
              to="/w/$workspaceId/a/$appId/pages/$pageId"
              params={{ workspaceId, appId, pageId: entry.id }}
              onClick={() => onNavigate?.()}
            >
              📄{" "}
              <span className="truncate">
                {titleField && typeof entry.data[titleField.id] === "string"
                  ? (entry.data[titleField.id] as string) || t("page.untitled")
                  : t("page.untitled")}
              </span>
            </Link>
          </li>
        ))}
        {pageType && rows.length === 0 && (
          <li className="px-3 text-xs text-gray-500 dark:text-gray-400">{t("app.noPages")}</li>
        )}
      </ul>
      {canCreate && (
        <form
          className="mt-2 flex gap-1 px-1"
          onSubmit={(event) => {
            event.preventDefault();
            void createPage();
          }}
        >
          <input
            className="min-w-0 flex-1 rounded-lg border px-2 py-1 text-sm"
            placeholder={t("app.newPage")}
            value={newPageName}
            onChange={(event) => setNewPageName(event.target.value)}
          />
          <button
            className="rounded-lg border px-2 py-1 text-sm disabled:opacity-50"
            type="submit"
            title={t("app.newPage")}
            disabled={creating}
          >
            +
          </button>
        </form>
      )}
    </div>
  );
}
