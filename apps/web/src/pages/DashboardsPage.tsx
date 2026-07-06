import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, OBJECT_KIND, type Dashboard, type DashboardWidget, type TypeNode } from "../api";

const COLORS = ["#2563eb", "#16a34a", "#f59e0b", "#dc2626", "#7c3aed", "#0891b2", "#be185d"];

const CHART_WIDTH = 420;
const CHART_HEIGHT = 200;

function WidgetChart({ data, graphType }: { data: { key: string; value: number }[]; graphType?: string }) {
  if (graphType === "pie") {
    return (
      <PieChart width={CHART_WIDTH} height={CHART_HEIGHT}>
        <Pie data={data} dataKey="value" nameKey="key" outerRadius={80} label isAnimationActive={false}>
          {data.map((_, index) => (
            <Cell key={index} fill={COLORS[index % COLORS.length]} />
          ))}
        </Pie>
        <Tooltip />
      </PieChart>
    );
  }
  if (graphType === "line") {
    return (
      <LineChart width={CHART_WIDTH} height={CHART_HEIGHT} data={data}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="key" tick={{ fontSize: 11 }} />
        <YAxis tick={{ fontSize: 11 }} />
        <Tooltip />
        <Line type="monotone" dataKey="value" stroke={COLORS[0]} isAnimationActive={false} />
      </LineChart>
    );
  }
  return (
    <BarChart width={CHART_WIDTH} height={CHART_HEIGHT} data={data}>
      <CartesianGrid strokeDasharray="3 3" />
      <XAxis dataKey="key" tick={{ fontSize: 11 }} />
      <YAxis tick={{ fontSize: 11 }} />
      <Tooltip />
      <Bar dataKey="value" fill={COLORS[0]} isAnimationActive={false} />
    </BarChart>
  );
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
  const [graphType, setGraphType] = useState<"bar" | "line" | "pie">("bar");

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
          <select className="rounded border px-2 py-1" value={graphType} onChange={(event) => setGraphType(event.target.value as "bar" | "line" | "pie")}>
            <option value="bar">bar</option>
            <option value="line">line</option>
            <option value="pie">pie</option>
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
