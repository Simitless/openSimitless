import { useQuery } from "@tanstack/react-query";
import type { EChartsCoreOption } from "echarts/core";
import { api, type Dashboard, type DashboardWidget } from "../api";
import EChart from "./EChart";

/**
 * Dashboard widget rendering, shared by the Dashboards page and the `dash`
 * app main view (M44). Kept in one module so ECharts stays in a single lazy
 * chunk (both importers are lazy-loaded).
 */

const COLORS = ["#2563eb", "#16a34a", "#f59e0b", "#dc2626", "#7c3aed", "#0891b2", "#be185d"];

export const GRAPH_TYPES = [
  "bar",
  "hbar",
  "line",
  "area",
  "pie",
  "donut",
  "rose",
  "funnel",
  "treemap",
  "gauge",
] as const;

/** Every graph type renders from the same 1-D grouped stats rows (M40). */
function chartOption(
  data: { key: string; value: number }[],
  graphType?: string,
): EChartsCoreOption {
  const keys = data.map((row) => row.key);
  const values = data.map((row) => row.value);
  const named = data.map((row) => ({ name: row.key, value: row.value }));
  const base = { color: COLORS, backgroundColor: "transparent", tooltip: {} };
  const grid = { left: 44, right: 16, top: 24, bottom: 28 };

  switch (graphType) {
    case "pie":
    case "donut":
    case "rose":
      return {
        ...base,
        series: [
          {
            type: "pie",
            radius: graphType === "donut" ? ["40%", "70%"] : "70%",
            ...(graphType === "rose" ? { roseType: "radius" } : {}),
            data: named,
            label: { fontSize: 11 },
          },
        ],
      };
    case "funnel":
      return { ...base, series: [{ type: "funnel", data: named, label: { fontSize: 11 } }] };
    case "treemap":
      return {
        ...base,
        series: [{ type: "treemap", data: named, breadcrumb: { show: false } }],
      };
    case "gauge": {
      const total = Math.round(values.reduce((sum, value) => sum + value, 0) * 100) / 100;
      return {
        ...base,
        series: [
          {
            type: "gauge",
            progress: { show: true },
            max: Math.max(total, 1),
            data: [{ value: total }],
            detail: { fontSize: 18 },
            axisLabel: { show: false },
          },
        ],
      };
    }
    case "hbar":
      return {
        ...base,
        grid: { ...grid, left: 80 },
        xAxis: { type: "value", axisLabel: { fontSize: 11 } },
        yAxis: { type: "category", data: keys, axisLabel: { fontSize: 11 } },
        series: [{ type: "bar", data: values }],
      };
    case "line":
    case "area":
      return {
        ...base,
        grid,
        xAxis: { type: "category", data: keys, axisLabel: { fontSize: 11 } },
        yAxis: { type: "value", axisLabel: { fontSize: 11 } },
        series: [
          {
            type: "line",
            smooth: true,
            ...(graphType === "area" ? { areaStyle: {} } : {}),
            data: values,
          },
        ],
      };
    default:
      return {
        ...base,
        grid,
        xAxis: { type: "category", data: keys, axisLabel: { fontSize: 11 } },
        yAxis: { type: "value", axisLabel: { fontSize: 11 } },
        series: [{ type: "bar", data: values }],
      };
  }
}

export function WidgetChart({
  data,
  graphType,
}: {
  data: { key: string; value: number }[];
  graphType?: string;
}) {
  return <EChart option={chartOption(data, graphType)} height={220} />;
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
  const stats = useQuery({
    queryKey: ["entries", workspaceId, appId, "stats", JSON.stringify(widget)],
    queryFn: () =>
      api.stats(workspaceId, appId, {
        typeId: widget.typeId,
        agg: widget.config.agg ?? "count",
        fieldId: widget.config.fieldId,
        groupBy: widget.kind === "graph" ? widget.config.groupByFieldId : undefined,
      }),
  });

  return (
    <div className="rounded-lg border p-4">
      <h4 className="mb-2 text-sm font-semibold text-gray-600">{widget.title || "Untitled"}</h4>
      {widget.kind === "stat" ? (
        <p className="text-3xl font-bold tabular-nums">
          {stats.data && "value" in stats.data
            ? Math.round((stats.data.value + Number.EPSILON) * 100) / 100
            : "…"}
        </p>
      ) : Array.isArray(stats.data) ? (
        <WidgetChart data={stats.data} graphType={widget.config.graphType} />
      ) : (
        <p className="text-gray-400">…</p>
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
