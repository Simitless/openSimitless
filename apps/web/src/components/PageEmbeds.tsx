import type { EmbedHost, EmbedOption, EmbedTarget } from "@simitless/plugin-sdk/client";
import { shownFields } from "../shownFields";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { lazy, Suspense, useMemo } from "react";
import { api, OBJECT_KIND, type TypeNode } from "../api";
import { buildCellContext } from "../fieldContext";
import { clientRegistry } from "../plugins";
import EntriesArea from "./EntriesArea";

const DashboardInline = lazy(() => import("./dashboardRender"));

/**
 * M60 P2 — the app's answer to "render this embed".
 *
 * ## Every id is checked against this app before anything is fetched
 *
 * An embed lives in authored HTML, which travels: a page can be exported and
 * re-imported, installed from the marketplace, translated, or edited by anyone
 * who can write the field. The id inside it is therefore untrusted input that
 * happens to be stored, and the roadmap settled the rule for it before the
 * feature was built — resolve against the *viewer's* permissions, never trust
 * the document.
 *
 * The check here is the first half of that: an id must name something in
 * **this app**, found in lists the API already filtered for this reader. An id
 * from another workspace, another app, or a table this reader cannot see is
 * simply not in those lists, so it renders "not available here" and no request
 * is ever made for it. That last part matters beyond the obvious: a component
 * that fetched first and rendered the refusal afterwards would still answer
 * "does this id exist?" by how it failed.
 *
 * The second half is unchanged and needs no code — everything the resolved
 * component then loads goes through the ordinary API, under the ordinary ACL.
 * This check only removes the class of leak where the document itself names
 * something the reader was never meant to reach.
 */
export function usePageEmbedHost(workspaceId: string, appId: string): EmbedHost {
  const types = useQuery({
    queryKey: ["types", workspaceId, appId],
    queryFn: () => api.types(workspaceId, appId),
  });
  const perspectives = useQuery({
    queryKey: ["perspectives", workspaceId, appId],
    queryFn: () => api.perspectives(workspaceId, appId),
  });
  const dashboards = useQuery({
    queryKey: ["dashboards", workspaceId, appId],
    queryFn: () => api.dashboards(workspaceId, appId),
  });

  // Memoised on the three query results, and on nothing else.
  //
  // A new host object is a context change, and a context change re-renders
  // every embed in the body — which for a page holding a table means
  // re-rendering a whole data screen. Without this, every keystroke in the
  // title field beside it would do exactly that.
  const loading = types.isLoading || perspectives.isLoading || dashboards.isLoading;
  return useMemo(() => {
    const allTypes = types.data ?? [];
    const tables = allTypes.filter((node) => node.kind === OBJECT_KIND && node.parentId === null);
    const tableById = new Map(tables.map((table) => [table.id, table]));
    const fieldsOf = (typeId: string) => allTypes.filter((node) => node.parentId === typeId);
    const subTablesOf = (typeId: string) =>
      allTypes.filter((node) => node.parentId === typeId && node.kind === OBJECT_KIND);

    // Only perspectives whose table is one this reader can see: a perspective
    // is a saved view *of* a table, so offering one whose table is hidden
    // would embed a window onto data the list above deliberately left out.
    const embeddablePerspectives = (perspectives.data ?? []).filter((perspective) =>
      tableById.has(perspective.typeId),
    );

    const options: EmbedOption[] = [
      ...tables.map((table) => ({
        kind: "table" as const,
        id: table.id,
        label: `▦ ${table.name}`,
        group: "Tables",
      })),
      ...embeddablePerspectives.map((perspective) => ({
        kind: "perspective" as const,
        id: perspective.id,
        label: `◫ ${perspective.name}`,
        group: `Views of ${tableById.get(perspective.typeId)?.name ?? "a table"}`,
      })),
      ...(dashboards.data ?? []).map((dashboard) => ({
        kind: "dashboard" as const,
        id: dashboard.id,
        label: `📊 ${dashboard.name}`,
        group: "Dashboards",
      })),
    ];

    const renderTable = (table: TypeNode, perspectiveId?: string) => (
      <EntriesArea
        // Keyed on the perspective deliberately: EntriesArea applies its
        // initial view exactly once, so two embeds of the same table with
        // different views must not end up sharing one instance's state.
        key={`${table.id}:${perspectiveId ?? ""}`}
        workspaceId={workspaceId}
        appId={appId}
        table={table}
        fields={fieldsOf(table.id)}
        subTables={subTablesOf(table.id)}
        embedded
        initialPerspectiveId={perspectiveId}
      />
    );

    /**
     * M60 P3 — records arrive by search, not as a list.
     *
     * A table has a handful of perspectives and an app a handful of
     * dashboards; a table has as many records as it has records, so the only
     * workable picker is a query. This rides the global search that ⌘K
     * already uses, which is the point: it is scrubbed by field ACL, honours
     * restricted apps and token scopes, and so the author is offered exactly
     * the records they may see, without a second permission path to keep in
     * step with the first.
     */
    const searchRecords = async (query: string): Promise<EmbedOption[]> => {
      if (query.trim() === "") return [];
      const { hits } = await api.globalSearch(query);
      return (
        hits
          .filter((hit) => hit.kind === "entry" && hit.appId === appId && hit.typeId && hit.entryId)
          // Narrowed to this app deliberately. A page can only render what its
          // own host resolves, so offering a record from elsewhere would insert
          // an embed that draws nothing.
          .filter((hit) => tableById.has(hit.typeId as string))
          .map((hit) => ({
            kind: "record" as const,
            id: hit.entryId as string,
            typeId: hit.typeId as string,
            label: `▤ ${hit.label}`,
            group: hit.tableName ? `Records in ${hit.tableName}` : "Records",
          }))
      );
    };

    const resolve = (target: EmbedTarget) => {
      // Still loading: a refusal now would flash "not available here" at a
      // reader whose embed is about to appear, which is worse than a blank
      // moment — and would teach them to distrust a message that means
      // something specific.
      if (loading) return <Loading />;

      if (target.kind === "table") {
        const table = tableById.get(target.id);
        return table ? renderTable(table) : null;
      }
      if (target.kind === "perspective") {
        const perspective = embeddablePerspectives.find((candidate) => candidate.id === target.id);
        const table = perspective ? tableById.get(perspective.typeId) : undefined;
        return table ? renderTable(table, perspective?.id) : null;
      }
      if (target.kind === "record") {
        // The stored embed names its table as well as its row, because since
        // M61 a row id alone names nothing findable. A table the reader
        // cannot see resolves to null — the same refusal every other kind
        // gives, rather than a request that would 403.
        const table = target.typeId ? tableById.get(target.typeId) : undefined;
        return table ? (
          <RecordEmbed
            workspaceId={workspaceId}
            appId={appId}
            table={table}
            fields={fieldsOf(table.id)}
            entryId={target.id}
          />
        ) : null;
      }
      if (target.kind === "dashboard") {
        const dashboard = (dashboards.data ?? []).find((candidate) => candidate.id === target.id);
        return dashboard ? (
          <Suspense fallback={<Loading />}>
            <DashboardInline workspaceId={workspaceId} appId={appId} dashboardId={dashboard.id} />
          </Suspense>
        ) : null;
      }
      return null;
    };

    return { options, resolve, searchRecords };
  }, [workspaceId, appId, loading, types.data, perspectives.data, dashboards.data]);
}

function Loading() {
  return (
    <p className="rounded-lg border border-dashed px-3 py-2 text-sm text-gray-500 dark:text-gray-400">
      …
    </p>
  );
}

/**
 * One embedded record: its label and its fields, read-only.
 *
 * Deliberately not `EntryDetail` — that is a screen, with its own sub-tables,
 * history and actions, and a page holding three of them would be three
 * screens stacked inside a document. What a reader wants where prose says
 * "see this order" is the order, compactly, with a way through to the real
 * thing.
 */
function RecordEmbed({
  workspaceId,
  appId,
  table,
  fields,
  entryId,
}: {
  workspaceId: string;
  appId: string;
  table: TypeNode;
  fields: TypeNode[];
  entryId: string;
}) {
  const detail = useQuery({
    queryKey: ["entries", workspaceId, appId, table.id, entryId],
    queryFn: () => api.entry(workspaceId, appId, table.id, entryId),
    retry: false,
  });

  if (detail.isLoading) return <Loading />;
  // Deleted since the page was written, or never visible to this reader. Both
  // are "nothing to show here", and neither is worth an alarming message
  // inside somebody else's prose.
  if (detail.isError || !detail.data?.entry)
    return (
      <p className="rounded-lg border border-dashed px-3 py-2 text-gray-500 dark:text-gray-400 text-sm">
        This record is no longer available.
      </p>
    );

  const { entry, refs, users } = detail.data;
  const cellContext = buildCellContext(refs, users);
  // The first eight fields worth showing: not sub-tables, and not helpers
  // (B108), which would otherwise use up the eight on working values.
  const shown = shownFields(fields)
    .filter((field) => field.kind !== OBJECT_KIND)
    .slice(0, 8);

  return (
    <div className="rounded-lg border p-3" data-testid="record-embed">
      <p className="mb-2 text-gray-500 dark:text-gray-400 text-xs uppercase tracking-wide">
        {table.name}
      </p>
      <dl className="grid gap-1 text-sm sm:grid-cols-2">
        {shown.map((field) => {
          const fieldType = clientRegistry.getFieldType(field.kind);
          return (
            <div key={field.id} className="flex gap-2">
              <dt className="shrink-0 text-gray-500 dark:text-gray-400">{field.name}</dt>
              <dd className="min-w-0 flex-1">
                {fieldType ? (
                  <fieldType.Cell
                    value={entry.data[field.id]}
                    config={field.config}
                    context={cellContext}
                  />
                ) : null}
              </dd>
            </div>
          );
        })}
      </dl>
      <Link
        className="mt-2 inline-block text-blue-600 text-xs hover:underline"
        to="/w/$workspaceId/a/$appId/t/$typeId/e/$entryId"
        params={{ workspaceId, appId, typeId: table.id, entryId }}
      >
        Open the record →
      </Link>
    </div>
  );
}
