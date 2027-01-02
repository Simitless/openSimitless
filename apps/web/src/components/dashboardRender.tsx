import { useQuery } from "@tanstack/react-query";
import { api, type Dashboard, type DashboardWidget } from "../api";
import { tablesOf } from "../fieldContext";
import { clientRegistry } from "../plugins";
import "../widgetsPlugin";

/**
 * Dashboard widget rendering, shared by the Dashboards page and the `dash`
 * app main view (M44). A widget's own content comes from its registered
 * `WidgetPlugin` (M44 Phase 2) — this module owns the shared card chrome
 * (border, padding, title) and the `stats` capability every built-in kind
 * uses, same as the editor's delete-button overlay already layers outside
 * the widget rather than inside it.
 *
 * The `../widgetsPlugin` side-effect import keeps echarts out of the main
 * bundle: only this module and `DashboardsPage.tsx` reach it, and both are
 * already lazy-loaded.
 */

function widgetContext(workspaceId: string, appId: string) {
  return {
    workspaceId,
    appId,
    stats: (request: {
      typeId: string;
      agg: string;
      fieldId?: string;
      groupBy?: string;
      groupBy2?: string;
      groupUnit?: string;
      groupUnit2?: string;
      filters?: { fieldId: string; op: string; value?: unknown }[];
      sort?: "key" | "value";
      dir?: "asc" | "desc";
      limit?: number;
      binX?: string;
      binY?: string;
      bins?: number;
    }) => api.stats(workspaceId, appId, request),
    series: (request: {
      typeId: string;
      xFieldId: string;
      yFieldIds: string[];
      filters?: { fieldId: string; op: string; value?: unknown }[];
      limit?: number;
    }) => api.statsSeries(workspaceId, appId, request),
  };
}

/**
 * M40 P2 — the host's half of the size preset: `xl` spans the grid's full
 * row. The chart's *height* is the plugin's half (`chartHeight` in
 * `@simitless/widgets`), because the grid is the host's layout and the
 * canvas is the widget's — one stored knob, read once on each side.
 */
export function widgetSpanClass(widget: DashboardWidget): string {
  return widget.config.size === "xl" ? "sm:col-span-2" : "";
}

export function Widget({
  workspaceId,
  appId,
  widget,
}: {
  workspaceId: string;
  appId: string;
  widget: DashboardWidget;
}) {
  const plugin = clientRegistry.getWidget(widget.kind);
  // The same query the rest of the app keeps, so a page of widgets asks once.
  const tree = useQuery({
    queryKey: ["types", workspaceId, appId],
    queryFn: () => api.types(workspaceId, appId),
  });
  const table = tablesOf(tree.data ?? []).find((candidate) => candidate.id === widget.typeId);
  return (
    <div className={`rounded-lg border p-4 ${widgetSpanClass(widget)}`}>
      <h4 className="mb-2 text-sm font-semibold text-gray-600">{widget.title || "Untitled"}</h4>
      {plugin ? (
        <plugin.Widget
          id={widget.id}
          typeId={widget.typeId}
          config={widget.config}
          fields={table?.fields}
          context={widgetContext(workspaceId, appId)}
        />
      ) : (
        <p className="text-gray-500 dark:text-gray-400">Unknown widget kind "{widget.kind}".</p>
      )}
    </div>
  );
}

/** Read-only render of a whole dashboard's widget grid (the `dash` app view). */
export default function DashboardInline({
  workspaceId,
  appId,
  dashboardId,
}: {
  workspaceId: string;
  appId: string;
  dashboardId: string;
}) {
  const dashboards = useQuery({
    queryKey: ["dashboards", workspaceId, appId],
    queryFn: () => api.dashboards(workspaceId, appId),
  });
  const dashboard: Dashboard | undefined = dashboards.data?.find(
    (candidate) => candidate.id === dashboardId,
  );
  if (!dashboard) return <p className="text-gray-500 dark:text-gray-400">…</p>;
  if (dashboard.widgets.length === 0)
    return <p className="text-gray-500 dark:text-gray-400">This dashboard has no widgets yet.</p>;
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {dashboard.widgets.map((widget) => (
        <Widget key={widget.id} workspaceId={workspaceId} appId={appId} widget={widget} />
      ))}
    </div>
  );
}
