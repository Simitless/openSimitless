import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { useState } from "react";
import type { EChartsCoreOption } from "echarts/core";
import { api, OBJECT_KIND, type Dashboard, type DashboardWidget, type TypeNode } from "../api";
import EChart from "../components/EChart";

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

function WidgetChart({ data, graphType }: { data: { key: string; value: number }[]; graphType?: string }) {
  return <EChart option={chartOption(data, graphType)} height={220} />;
}

function Widget({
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

function WidgetForm({
  tables,
  fieldsByTable,
  onAdd,
}: {
  tables: TypeNode[];
  fieldsByTable: (typeId: string) => TypeNode[];
  onAdd: (widget: DashboardWidget) => void;
}) {
  const [kind, setKind] = useState<"stat" | "graph">("stat");
  const [title, setTitle] = useState("");
  const [typeId, setTypeId] = useState(tables[0]?.id ?? "");
  const [agg, setAgg] = useState<DashboardWidget["config"]["agg"]>("count");
  const [fieldId, setFieldId] = useState("");
  const [groupBy, setGroupBy] = useState("");
  const [graphType, setGraphType] = useState<(typeof GRAPH_TYPES)[number]>("bar");

  const numericFields = fieldsByTable(typeId).filter((field) =>
    ["number", "money", "slider", "rating", "duration", "cumulvote", "order"].includes(field.kind),
  );
  const allFields = fieldsByTable(typeId);

  return (
    <form
      className="flex flex-wrap items-center gap-2 rounded-lg border p-3 text-sm"
      onSubmit={(event) => {
        event.preventDefault();
        if (!typeId) return;
        onAdd({
          id: crypto.randomUUID(),
          kind,
          title: title || `${agg} of ${tables.find((table) => table.id === typeId)?.name ?? ""}`,
          typeId,
          config: {
            agg,
            fieldId: agg === "count" ? undefined : fieldId || undefined,
            groupByFieldId: kind === "graph" ? groupBy || undefined : undefined,
            graphType: kind === "graph" ? graphType : undefined,
          },
        });
        setTitle("");
      }}
    >
      <select className="rounded border px-2 py-1" value={kind} onChange={(event) => setKind(event.target.value as "stat" | "graph")}>
        <option value="stat">Stat</option>
        <option value="graph">Graph</option>
      </select>
      <input
        className="w-36 rounded border px-2 py-1"
        placeholder="Title"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
      />
      <select className="rounded border px-2 py-1" value={typeId} onChange={(event) => setTypeId(event.target.value)}>
        {tables.map((table) => (
          <option key={table.id} value={table.id}>
            {table.name}
          </option>
        ))}
      </select>
      <select className="rounded border px-2 py-1" value={agg} onChange={(event) => setAgg(event.target.value as DashboardWidget["config"]["agg"])}>
        {["count", "sum", "avg", "min", "max"].map((candidate) => (
          <option key={candidate} value={candidate}>
            {candidate}
          </option>
        ))}
      </select>
      {agg !== "count" && (
        <select className="rounded border px-2 py-1" value={fieldId} onChange={(event) => setFieldId(event.target.value)}>
          <option value="">field…</option>
          {numericFields.map((field) => (
            <option key={field.id} value={field.id}>
              {field.name}
            </option>
          ))}
        </select>
      )}
      {kind === "graph" && (
        <>
          <select className="rounded border px-2 py-1" value={groupBy} onChange={(event) => setGroupBy(event.target.value)}>
            <option value="">group by…</option>
            {allFields.map((field) => (
              <option key={field.id} value={field.id}>
                {field.name}
              </option>
            ))}
          </select>
          <select
            className="rounded border px-2 py-1"
            value={graphType}
            onChange={(event) => setGraphType(event.target.value as (typeof GRAPH_TYPES)[number])}
          >
            {GRAPH_TYPES.map((candidate) => (
              <option key={candidate} value={candidate}>
                {candidate}
              </option>
            ))}
          </select>
        </>
      )}
      <button className="rounded bg-gray-800 px-3 py-1 text-white" type="submit">
        Add widget
      </button>
    </form>
  );
}

export default function DashboardsPage() {
  const { workspaceId, appId } = useParams({ from: "/w/$workspaceId/a/$appId/dashboards" });
  const queryClient = useQueryClient();

  const types = useQuery({
    queryKey: ["types", workspaceId, appId],
    queryFn: () => api.types(workspaceId, appId),
  });
  const tables = (types.data ?? []).filter(
    (node) => node.kind === OBJECT_KIND && node.parentId === null,
  );
  const fieldsByTable = (typeId: string) =>
    (types.data ?? []).filter((node) => node.parentId === typeId && node.kind !== OBJECT_KIND);

  const dashboards = useQuery({
    queryKey: ["dashboards", workspaceId, appId],
    queryFn: () => api.dashboards(workspaceId, appId),
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const dashboard: Dashboard | undefined =
    dashboards.data?.find((candidate) => candidate.id === selectedId) ?? dashboards.data?.[0];

  const [name, setName] = useState("");
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["dashboards", workspaceId, appId] });
  const create = useMutation({
    mutationFn: () => api.createDashboard(workspaceId, appId, { name: name.trim() }),
    onSuccess: (created) => {
      setName("");
      setSelectedId(created.id);
      void invalidate();
    },
  });
  const update = useMutation({
    mutationFn: (widgets: DashboardWidget[]) =>
      api.updateDashboard(workspaceId, appId, dashboard!.id, { widgets }),
    onSuccess: () => void invalidate(),
  });

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-4 flex items-baseline justify-between">
        <h2 className="text-lg font-semibold">Dashboards</h2>
        <Link
          className="text-sm text-blue-600 hover:underline"
          to="/w/$workspaceId/a/$appId"
          params={{ workspaceId, appId }}
        >
          ← Back to data
        </Link>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {(dashboards.data ?? []).map((candidate) => (
          <button
            key={candidate.id}
            type="button"
            className={`rounded-lg px-3 py-1.5 text-sm ${
              dashboard?.id === candidate.id ? "bg-gray-800 text-white" : "border hover:bg-gray-50"
            }`}
            onClick={() => setSelectedId(candidate.id)}
          >
            {candidate.name}
          </button>
        ))}
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (name.trim()) create.mutate();
          }}
        >
          <input
            className="rounded-lg border px-3 py-1.5 text-sm"
            placeholder="New dashboard"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <button className="rounded-lg border px-3 py-1.5 text-sm" type="submit">
            Create
          </button>
        </form>
      </div>

      {dashboard ? (
        <>
          <div className="mb-4">
            <WidgetForm
              tables={tables}
              fieldsByTable={fieldsByTable}
              onAdd={(widget) => update.mutate([...dashboard.widgets, widget])}
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {dashboard.widgets.map((widget) => (
              <div key={widget.id} className="relative">
                <button
                  className="absolute right-2 top-2 z-10 text-sm text-gray-300 hover:text-red-500"
                  type="button"
                  onClick={() =>
                    update.mutate(dashboard.widgets.filter((candidate) => candidate.id !== widget.id))
                  }
                >
                  ×
                </button>
                <Widget workspaceId={workspaceId} appId={appId} widget={widget} />
              </div>
            ))}
            {dashboard.widgets.length === 0 && (
              <p className="text-gray-400">No widgets yet — add one above.</p>
            )}
          </div>
        </>
      ) : (
        <p className="text-gray-400">Create a dashboard to get started.</p>
      )}
    </div>
  );
}
