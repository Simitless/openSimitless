import type { EmbedHost, EmbedOption, EmbedTarget } from "@simitless/plugin-sdk/client";
import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useMemo } from "react";
import { api, OBJECT_KIND, type TypeNode } from "../api";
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

    return { options, resolve };
  }, [workspaceId, appId, loading, types.data, perspectives.data, dashboards.data]);
}

function Loading() {
  return <p className="rounded-lg border border-dashed px-3 py-2 text-sm text-gray-400">…</p>;
}
