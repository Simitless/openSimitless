import { useQuery } from "@tanstack/react-query";
import { api, type Dashboard, type DashboardWidget } from "../api";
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
      groupUnit?: string;
      filters?: { fieldId: string; op: string; value?: unknown }[];
      sort?: "key" | "value";
      dir?: "asc" | "desc";
      limit?: number;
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
  return (
    <div className="rounded-lg border p-4">
      <h4 className="mb-2 text-sm font-semibold text-gray-600">{widget.title || "Untitled"}</h4>
      {plugin ? (
        <plugin.Widget
          id={widget.id}
          typeId={widget.typeId}
          config={widget.config}
          context={widgetContext(workspaceId, appId)}
        />
      ) : (
        <p className="text-gray-400">Unknown widget kind "{widget.kind}".</p>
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
  if (!dashboard) return <p className="text-gray-400">…</p>;
  if (dashboard.widgets.length === 0)
    return <p className="text-gray-400">This dashboard has no widgets yet.</p>;
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {dashboard.widgets.map((widget) => (
        <Widget key={widget.id} workspaceId={workspaceId} appId={appId} widget={widget} />
      ))}
    </div>
  );
}
