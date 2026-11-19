import { type CSSProperties, type ReactNode, useState } from "react";
import {
  defineClientPlugin,
  type AppTableSummary,
  type AppViewConfigEditorProps,
  type AppViewContext,
  type AppViewPlugin,
  type AppViewProps,
  type PlaceLink,
} from "@simitless/plugin-sdk/client";

/**
 * App main views (legacy AppViewsConfig): pluggable renderings of an app's
 * landing screen. Each keys by `kind` so third parties can add or replace
 * one. Views arrange the app's tables / dashboards / navigation; they embed
 * record data through the host `renderTable` / `renderDashboard` callbacks.
 */

// ---- shared helpers --------------------------------------------------------

/**
 * A control that goes to a place: a table, the dashboards, the workflows.
 *
 * A link wherever the host gives an address (B103), so it can be opened in a
 * new tab, copied and bookmarked, and so a screen reader calls it what it is.
 * A button calling the host's function where it does not, which is how every
 * one of these was drawn before and is all an older host can offer.
 */
function Place({
  link,
  onOpen,
  className,
  style,
  children,
}: {
  link: PlaceLink | undefined;
  onOpen: () => void;
  className: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return link ? (
    <a {...link} className={className} style={style}>
      {children}
    </a>
  ) : (
    <button type="button" onClick={onOpen} className={className} style={style}>
      {children}
    </button>
  );
}

function TableCard({ table, context }: { table: AppTableSummary; context: AppViewContext }) {
  return (
    <Place
      link={context.tableLink?.(table.id)}
      onOpen={() => context.openTable(table.id)}
      className="flex items-center gap-2 rounded-lg border p-4 text-left hover:bg-gray-50 dark:hover:bg-gray-800"
    >
      <span className="text-xl">{table.icon || "🗂"}</span>
      <span className="font-medium">{table.name}</span>
    </Place>
  );
}

function SectionLinks({ context }: { context: AppViewContext }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Place
        link={context.dashboardsLink}
        onOpen={context.openDashboards}
        className="rounded-lg border px-3 py-1.5 text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
      >
        📊 Dashboards
      </Place>
      <Place
        link={context.workflowsLink}
        onOpen={context.openWorkflows}
        className="rounded-lg border px-3 py-1.5 text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
      >
        ⚡ Workflows
      </Place>
    </div>
  );
}

/** Resolve the configured typeId, falling back to the first table. */
function resolveTypeId(config: Record<string, unknown>, tables: AppTableSummary[]): string | null {
  const id = typeof config.typeId === "string" ? config.typeId : null;
  if (id && tables.some((table) => table.id === id)) return id;
  return tables[0]?.id ?? null;
}

/** Resolve the configured panel typeIds, falling back to all tables. */
function resolvePanels(
  config: Record<string, unknown>,
  tables: AppTableSummary[],
): AppTableSummary[] {
  const ids = Array.isArray(config.panels) ? (config.panels as string[]) : null;
  if (!ids || ids.length === 0) return tables;
  const byId = new Map(tables.map((table) => [table.id, table]));
  return ids.map((id) => byId.get(id)).filter((table): table is AppTableSummary => Boolean(table));
}

// ---- config editors --------------------------------------------------------

function PickTableEditor({ config, onChange, tables }: AppViewConfigEditorProps) {
  return (
    <label className="flex items-center gap-2 text-sm">
      Table
      <select
        className="rounded-lg border px-2 py-1"
        value={typeof config.typeId === "string" ? config.typeId : ""}
        onChange={(event) => onChange({ ...config, typeId: event.target.value || undefined })}
      >
        <option value="">First table</option>
        {tables.map((table) => (
          <option key={table.id} value={table.id}>
            {table.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function PickDashboardEditor({ config, onChange, dashboards }: AppViewConfigEditorProps) {
  return (
    <label className="flex items-center gap-2 text-sm">
      Dashboard
      <select
        className="rounded-lg border px-2 py-1"
        value={typeof config.dashboardId === "string" ? config.dashboardId : ""}
        onChange={(event) => onChange({ ...config, dashboardId: event.target.value || undefined })}
      >
        <option value="">First dashboard</option>
        {dashboards.map((dashboard) => (
          <option key={dashboard.id} value={dashboard.id}>
            {dashboard.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function PickPanelsEditor({ config, onChange, tables }: AppViewConfigEditorProps) {
  const selected = Array.isArray(config.panels) ? (config.panels as string[]) : [];
  const toggle = (id: string) => {
    const next = selected.includes(id)
      ? selected.filter((entry) => entry !== id)
      : [...selected, id];
    onChange({ ...config, panels: next });
  };
  return (
    <div className="text-sm">
      <p className="mb-1 text-gray-500">Panels (none = all tables)</p>
      <div className="flex flex-wrap gap-2">
        {tables.map((table) => (
          <label key={table.id} className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={selected.includes(table.id)}
              onChange={() => toggle(table.id)}
            />
            {table.name}
          </label>
        ))}
      </div>
    </div>
  );
}

// ---- 1. lists (default) ----------------------------------------------------

function ListsView({ context }: AppViewProps) {
  return (
    <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
      <div>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          Tables
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {context.tables.map((table) => (
            <TableCard key={table.id} table={table} context={context} />
          ))}
          {context.tables.length === 0 && (
            <p className="text-gray-500 dark:text-gray-400">No tables yet.</p>
          )}
        </div>
      </div>
      <div className="rounded-lg border p-4">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          App
        </h2>
        <SectionLinks context={context} />
      </div>
    </div>
  );
}

// ---- 2. sun (radial) -------------------------------------------------------

function SunView({ context }: AppViewProps) {
  const tables = context.tables;
  const radius = 150;
  return (
    <div className="flex justify-center py-8">
      <div className="relative" style={{ width: radius * 2 + 160, height: radius * 2 + 40 }}>
        <div className="absolute left-1/2 top-1/2 flex h-28 w-28 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border-2 bg-white text-center shadow dark:bg-gray-900">
          <span className="text-2xl">{context.appIcon || "☀️"}</span>
          <span className="px-1 text-xs font-medium">{context.appName}</span>
        </div>
        {tables.map((table, index) => {
          const angle = (index / Math.max(tables.length, 1)) * 2 * Math.PI - Math.PI / 2;
          const x = Math.cos(angle) * radius;
          const y = Math.sin(angle) * radius;
          return (
            <Place
              key={table.id}
              link={context.tableLink?.(table.id)}
              onOpen={() => context.openTable(table.id)}
              className="absolute flex w-24 -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1 rounded-lg border bg-white p-2 text-center text-sm shadow-sm hover:bg-gray-50 dark:bg-gray-900 dark:hover:bg-gray-800"
              style={{ left: `calc(50% + ${x}px)`, top: `calc(50% + ${y}px)` }}
            >
              <span className="text-lg">{table.icon || "🗂"}</span>
              <span className="truncate">{table.name}</span>
            </Place>
          );
        })}
      </div>
    </div>
  );
}

// ---- 3. mobile (big tiles) -------------------------------------------------

function MobileView({ context }: AppViewProps) {
  const tile =
    "flex aspect-square flex-col items-center justify-center gap-2 rounded-xl border text-center hover:bg-gray-50 dark:hover:bg-gray-800";
  return (
    <div className="mx-auto grid max-w-md grid-cols-2 gap-3 sm:grid-cols-3">
      {context.tables.map((table) => (
        <Place
          key={table.id}
          link={context.tableLink?.(table.id)}
          onOpen={() => context.openTable(table.id)}
          className={tile}
        >
          <span className="text-3xl">{table.icon || "🗂"}</span>
          <span className="px-1 text-sm font-medium">{table.name}</span>
        </Place>
      ))}
      <Place link={context.dashboardsLink} onOpen={context.openDashboards} className={tile}>
        <span className="text-3xl">📊</span>
        <span className="text-sm font-medium">Dashboards</span>
      </Place>
      <Place link={context.workflowsLink} onOpen={context.openWorkflows} className={tile}>
        <span className="text-3xl">⚡</span>
        <span className="text-sm font-medium">Workflows</span>
      </Place>
    </div>
  );
}

// ---- 4. data (embed one table) ---------------------------------------------

function SingleTableView({ config, context }: AppViewProps) {
  const typeId = resolveTypeId(config, context.tables);
  if (!typeId) return <p className="text-gray-500 dark:text-gray-400">No table to show.</p>;
  return <div>{context.renderTable(typeId)}</div>;
}

// ---- 5. type (embed one table, focused) ------------------------------------

function TypeView({ config, context }: AppViewProps) {
  const typeId = resolveTypeId(config, context.tables);
  if (!typeId) return <p className="text-gray-500 dark:text-gray-400">No table to show.</p>;
  const table = context.tables.find((entry) => entry.id === typeId);
  return (
    <div className="mx-auto max-w-4xl">
      <h2 className="mb-3 text-xl font-semibold">
        {table?.icon && <span className="mr-1">{table.icon}</span>}
        {table?.name}
      </h2>
      {context.renderTable(typeId)}
    </div>
  );
}

// ---- 6. dash (embed one dashboard) -----------------------------------------

function DashView({ config, context }: AppViewProps) {
  const id = typeof config.dashboardId === "string" ? config.dashboardId : null;
  const dashboardId =
    (id && context.dashboards.some((d) => d.id === id) ? id : context.dashboards[0]?.id) ?? null;
  if (!dashboardId)
    return (
      <div className="text-gray-500 dark:text-gray-400">
        No dashboard yet.{" "}
        <Place
          link={context.dashboardsLink}
          onOpen={context.openDashboards}
          className="text-blue-600 hover:underline"
        >
          Create one
        </Place>
      </div>
    );
  return <div>{context.renderDashboard(dashboardId)}</div>;
}

// ---- 7. puzzle (grid of table panels) --------------------------------------

function PuzzleView({ config, context }: AppViewProps) {
  const panels = resolvePanels(config, context.tables);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {panels.map((table) => (
        <section key={table.id} className="rounded-lg border p-3">
          <h2 className="mb-2 font-medium">
            {table.icon && <span className="mr-1">{table.icon}</span>}
            {table.name}
          </h2>
          {context.renderTable(table.id)}
        </section>
      ))}
    </div>
  );
}

// ---- 8. tab (tabs of table panels) -----------------------------------------

function TabView({ config, context }: AppViewProps) {
  const panels = resolvePanels(config, context.tables);
  const [active, setActive] = useState(panels[0]?.id ?? "");
  const current = panels.find((table) => table.id === active) ?? panels[0];
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-1 border-b">
        {panels.map((table) => (
          <button
            key={table.id}
            type="button"
            onClick={() => setActive(table.id)}
            className={`rounded-t-lg px-3 py-1.5 text-sm ${
              current?.id === table.id
                ? "border-x border-t bg-white font-medium dark:bg-gray-900"
                : "text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-800"
            }`}
          >
            {table.icon && <span className="mr-1">{table.icon}</span>}
            {table.name}
          </button>
        ))}
      </div>
      {current && context.renderTable(current.id)}
    </div>
  );
}

// ---- 9. accordion (collapsible table panels) -------------------------------

function AccordionView({ config, context }: AppViewProps) {
  const panels = resolvePanels(config, context.tables);
  const [open, setOpen] = useState<string | null>(panels[0]?.id ?? null);
  return (
    <div className="flex flex-col gap-2">
      {panels.map((table) => (
        <section key={table.id} className="rounded-lg border">
          <button
            type="button"
            className="flex w-full items-center justify-between px-3 py-2 text-left font-medium hover:bg-gray-50 dark:hover:bg-gray-800"
            onClick={() => setOpen((previous) => (previous === table.id ? null : table.id))}
          >
            <span>
              {table.icon && <span className="mr-1">{table.icon}</span>}
              {table.name}
            </span>
            <span className="text-gray-500 dark:text-gray-400">
              {open === table.id ? "▾" : "▸"}
            </span>
          </button>
          {open === table.id && <div className="border-t p-3">{context.renderTable(table.id)}</div>}
        </section>
      ))}
    </div>
  );
}

// ---- 10. buttons (wall of buttons) -----------------------------------------

function ButtonsView({ context }: AppViewProps) {
  return (
    <div className="flex flex-wrap justify-center gap-3 py-6">
      {context.tables.map((table) => (
        <Place
          key={table.id}
          link={context.tableLink?.(table.id)}
          onOpen={() => context.openTable(table.id)}
          className="rounded-xl bg-blue-600 px-6 py-4 text-lg font-medium text-white shadow hover:bg-blue-700"
        >
          {table.icon && <span className="mr-2">{table.icon}</span>}
          {table.name}
        </Place>
      ))}
    </div>
  );
}

// ---- manifest --------------------------------------------------------------

const appViews: AppViewPlugin[] = [
  { kind: "lists", name: "Lists", icon: "▤", View: ListsView },
  { kind: "sun", name: "Sun", icon: "☀️", View: SunView },
  { kind: "mobile", name: "Mobile tiles", icon: "▦", View: MobileView },
  {
    kind: "data",
    name: "Single table",
    icon: "🗂",
    View: SingleTableView,
    ConfigEditor: PickTableEditor,
  },
  {
    kind: "type",
    name: "Focused table",
    icon: "🔍",
    View: TypeView,
    ConfigEditor: PickTableEditor,
  },
  {
    kind: "dash",
    name: "Dashboard",
    icon: "📊",
    View: DashView,
    ConfigEditor: PickDashboardEditor,
  },
  {
    kind: "puzzle",
    name: "Puzzle grid",
    icon: "🧩",
    View: PuzzleView,
    ConfigEditor: PickPanelsEditor,
  },
  { kind: "tab", name: "Tabs", icon: "🗂", View: TabView, ConfigEditor: PickPanelsEditor },
  {
    kind: "accordion",
    name: "Accordion",
    icon: "☰",
    View: AccordionView,
    ConfigEditor: PickPanelsEditor,
  },
  { kind: "buttons", name: "Buttons", icon: "⬛", View: ButtonsView },
];

export default defineClientPlugin({ name: "app-views", appViews });
