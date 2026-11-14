import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { api, type Dashboard, type DashboardWidget, OBJECT_KIND, type TypeNode } from "../api";
import { Widget, widgetSpanClass } from "../components/dashboardRender";
import { clientRegistry } from "../plugins";
import "../widgetsPlugin";
import { useAppBuilding } from "../appBuilding";
import BuildToggle from "../components/BuildToggle";
import NotFoundPage from "./NotFoundPage";

/**
 * Add-a-widget form: kind picker from the registry (M44 Phase 2), a shared
 * title + table picker (the concerns every widget needs), and the selected
 * kind's own `ConfigEditor` for everything specific to it. Legacy parity —
 * the original form only ever supported add + delete, never editing an
 * existing widget's config, so this keeps that scope rather than growing it.
 */
function WidgetForm({
  tables,
  fieldsByTable,
  onAdd,
}: {
  tables: TypeNode[];
  fieldsByTable: (typeId: string) => TypeNode[];
  onAdd: (widget: DashboardWidget) => void;
}) {
  const widgetKinds = clientRegistry.listWidgets();
  const [kind, setKind] = useState(widgetKinds[0]?.kind ?? "stat");
  const [title, setTitle] = useState("");
  const [typeId, setTypeId] = useState(tables[0]?.id ?? "");
  const [config, setConfig] = useState<Record<string, unknown>>({});

  const meta = widgetKinds.find((candidate) => candidate.kind === kind);
  const ConfigEditor = meta?.ConfigEditor;
  const fields = meta?.needsType ? fieldsByTable(typeId) : [];

  return (
    <form
      className="flex flex-wrap items-center gap-2 rounded-lg border p-3 text-sm"
      onSubmit={(event) => {
        event.preventDefault();
        if (meta?.needsType && !typeId) return;
        onAdd({
          id: crypto.randomUUID(),
          kind,
          title: title || meta?.name || kind,
          typeId: meta?.needsType ? typeId : undefined,
          config,
        });
        setTitle("");
        setConfig({});
      }}
    >
      <select
        className="rounded border px-2 py-1"
        data-testid="widget-kind"
        value={kind}
        onChange={(event) => {
          setKind(event.target.value);
          setConfig({});
        }}
      >
        {widgetKinds.map((candidate) => (
          <option key={candidate.kind} value={candidate.kind}>
            {candidate.icon ? `${candidate.icon} ` : ""}
            {candidate.name}
          </option>
        ))}
      </select>
      <input
        className="w-36 rounded border px-2 py-1"
        placeholder="Title"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
      />
      {meta?.needsType && (
        <select
          className="rounded border px-2 py-1"
          data-testid="widget-table"
          value={typeId}
          onChange={(event) => setTypeId(event.target.value)}
        >
          {tables.map((table) => (
            <option key={table.id} value={table.id}>
              {table.name}
            </option>
          ))}
        </select>
      )}
      {/* M40 P2 — a size is a concern every widget shares, like its title,
          so it lives here rather than in each kind's own ConfigEditor. */}
      <select
        className="rounded border px-2 py-1"
        data-testid="widget-size"
        title="Widget size"
        value={typeof config.size === "string" ? config.size : "m"}
        onChange={(event) =>
          setConfig({
            ...config,
            size: event.target.value === "m" ? undefined : event.target.value,
          })
        }
      >
        <option value="s">small</option>
        <option value="m">medium</option>
        <option value="l">tall</option>
        <option value="xl">wide</option>
      </select>
      {ConfigEditor && <ConfigEditor config={config} onChange={setConfig} fields={fields} />}
      <button className="rounded bg-gray-800 px-3 py-1 text-white" type="submit">
        Add widget
      </button>
    </form>
  );
}

export default function DashboardsPage() {
  // Two routes: the list (which shows the first dashboard) and one dashboard
  // by address. The selection is the address, so a dashboard can be sent.
  const {
    workspaceId,
    appId,
    dashboardId: selectedId = null,
  } = useParams({ strict: false }) as {
    workspaceId: string;
    appId: string;
    dashboardId?: string;
  };
  const navigate = useNavigate();
  const setSelectedId = (dashboardId: string) =>
    void navigate({
      to: "/w/$workspaceId/a/$appId/dashboards/$dashboardId",
      params: { workspaceId, appId, dashboardId },
    });
  const queryClient = useQueryClient();
  // Looking at a dashboard is using the app; changing one is building it.
  const { access, building } = useAppBuilding(workspaceId, appId);
  const editing = building && access.can("dashboard.edit", { appId });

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
  const dashboard: Dashboard | undefined = selectedId
    ? dashboards.data?.find((candidate) => candidate.id === selectedId)
    : dashboards.data?.[0];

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

  if (selectedId && dashboards.isSuccess && !dashboard) return <NotFoundPage />;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-4 flex items-baseline justify-between">
        <h2 className="text-lg font-semibold">Dashboards</h2>
        <span className="flex items-center gap-3">
          <Link
            className="text-sm text-blue-600 hover:underline"
            to="/w/$workspaceId/a/$appId"
            params={{ workspaceId, appId }}
          >
            ← Back to data
          </Link>
          <BuildToggle workspaceId={workspaceId} appId={appId} />
        </span>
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
        {editing && (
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
        )}
      </div>

      {dashboard ? (
        <>
          {editing && (
            <div className="mb-4">
              <WidgetForm
                tables={tables}
                fieldsByTable={fieldsByTable}
                onAdd={(widget) => update.mutate([...dashboard.widgets, widget])}
              />
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {dashboard.widgets.map((widget) => (
              // The span rides on the grid child — here that is this wrapper,
              // not the Widget card it decorates. Same rule as dashboardRender.
              <div key={widget.id} className={`relative ${widgetSpanClass(widget)}`}>
                {editing && (
                  <button
                    className="absolute right-2 top-2 z-10 text-sm text-gray-300 hover:text-red-600 dark:text-red-400"
                    type="button"
                    onClick={() =>
                      update.mutate(
                        dashboard.widgets.filter((candidate) => candidate.id !== widget.id),
                      )
                    }
                  >
                    ×
                  </button>
                )}
                <Widget workspaceId={workspaceId} appId={appId} widget={widget} />
              </div>
            ))}
            {dashboard.widgets.length === 0 && (
              <p className="text-gray-500 dark:text-gray-400">
                {editing ? "No widgets yet — add one above." : "Nothing has been set up here yet."}
              </p>
            )}
          </div>
        </>
      ) : (
        <p className="text-gray-500 dark:text-gray-400">
          {editing ? "Create a dashboard to get started." : "Nothing has been set up here yet."}
        </p>
      )}
    </div>
  );
}
