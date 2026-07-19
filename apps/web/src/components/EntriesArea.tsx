import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FieldCellContext } from "@simitless/plugin-sdk/client";
import { api, type EntryFilter, type TypeNode } from "../api";
import { buildCellContext, buildInputContext } from "../fieldContext";
import { clientRegistry } from "../plugins";
import Dropdown, { dropdownItem } from "./Dropdown";
import EntriesTable from "./EntriesTable";
import EntryFormPanel from "./EntryFormPanel";
import ImportPanel from "./ImportPanel";

function FieldCellRenderer({
  field,
  value,
  context,
}: {
  field: TypeNode;
  value: unknown;
  context?: FieldCellContext;
}) {
  const fieldType = clientRegistry.getFieldType(field.kind);
  if (!fieldType) return <span className="text-gray-400">({field.kind})</span>;
  const Cell = fieldType.Cell;
  return <Cell value={value} config={field.config} context={context} />;
}

function FilterBuilder({
  fields,
  filters,
  onChange,
}: {
  fields: TypeNode[];
  filters: EntryFilter[];
  onChange: (filters: EntryFilter[]) => void;
}) {
  const fieldTypes = useQuery({ queryKey: ["field-types"], queryFn: api.fieldTypes });
  const operatorsFor = (fieldId: string): string[] => {
    const field = fields.find((candidate) => candidate.id === fieldId);
    return fieldTypes.data?.find((meta) => meta.kind === field?.kind)?.operators ?? [];
  };
  const update = (index: number, patch: Partial<EntryFilter>) =>
    onChange(filters.map((filter, i) => (i === index ? { ...filter, ...patch } : filter)));

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      {filters.map((filter, index) => (
        <span key={index} className="flex items-center gap-1 rounded-lg border px-2 py-1">
          <select
            className="rounded border px-1 py-0.5"
            value={filter.fieldId}
            onChange={(event) => {
              const fieldId = event.target.value;
              update(index, { fieldId, op: operatorsFor(fieldId)[0] ?? "eq" });
            }}
          >
            {fields.map((field) => (
              <option key={field.id} value={field.id}>
                {field.name}
              </option>
            ))}
          </select>
          <select
            className="rounded border px-1 py-0.5"
            value={filter.op}
            onChange={(event) => update(index, { op: event.target.value })}
          >
            {operatorsFor(filter.fieldId).map((op) => (
              <option key={op} value={op}>
                {op}
              </option>
            ))}
          </select>
          {!["empty", "notEmpty"].includes(filter.op) && (
            <input
              className="w-28 rounded border px-1 py-0.5"
              placeholder="value"
              value={filter.value === undefined ? "" : String(filter.value)}
              onChange={(event) => {
                const raw = event.target.value;
                const asNumber = Number(raw);
                update(index, {
                  value: raw !== "" && Number.isFinite(asNumber) && raw.trim() !== "" ? asNumber : raw,
                });
              }}
            />
          )}
          <button
            className="text-gray-400 hover:text-red-500"
            type="button"
            onClick={() => onChange(filters.filter((_, i) => i !== index))}
          >
            ×
          </button>
        </span>
      ))}
      <button
        className="rounded-lg border px-2 py-1 text-gray-500 hover:bg-gray-50"
        type="button"
        onClick={() => {
          const first = fields[0];
          if (first) onChange([...filters, { fieldId: first.id, op: "eq", value: "" }]);
        }}
      >
        + filter
      </button>
    </div>
  );
}

export default function EntriesArea({
  workspaceId,
  appId,
  table,
  fields,
  subTables = [],
  onEditSchema,
}: {
  workspaceId: string;
  appId: string;
  table: TypeNode;
  fields: TypeNode[];
  /** Nested sub-tables of this table (for hierarchy views). */
  subTables?: TypeNode[];
  /** Opens this table's fields & settings drawer (legacy type-edit wrench). */
  onEditSchema?: () => void;
}) {
  const queryClient = useQueryClient();
  const [viewKind, setViewKind] = useState("table");
  const [viewConfig, setViewConfig] = useState<Record<string, unknown>>({});
  const [filters, setFilters] = useState<EntryFilter[]>([]);
  const [filterMatch, setFilterMatch] = useState<"all" | "any">("all");
  const [activePerspectiveId, setActivePerspectiveId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);

  const views = clientRegistry.listViews();
  const activeView = clientRegistry.getView(viewKind);

  const perspectives = useQuery({
    queryKey: ["perspectives", workspaceId, appId, table.id],
    queryFn: () => api.perspectives(workspaceId, appId, table.id),
  });

  const pageSize = (table.config?.pageSize as number | undefined) || undefined;
  const resolved = useQuery({
    queryKey: ["entries", workspaceId, appId, table.id, "resolved", JSON.stringify(filters), filterMatch, pageSize],
    queryFn: () =>
      api.entriesResolved(workspaceId, appId, table.id, undefined, filters, undefined, pageSize, filterMatch),
    enabled: viewKind !== "table" || statsOpen,
  });
  const entries = { data: resolved.data?.entries };
  const cellContext = buildCellContext(resolved.data?.refs, resolved.data?.users);

  const share = useMutation({
    mutationFn: (perspectiveId: string) => api.sharePerspective(workspaceId, appId, perspectiveId),
    onSuccess: ({ token }, perspectiveId) => {
      setActivePerspectiveId(perspectiveId);
      setShareUrl(`${location.origin}/p/${token}`);
    },
  });

  const savePerspective = useMutation({
    mutationFn: (name: string) =>
      api.createPerspective(workspaceId, appId, {
        typeId: table.id,
        name: name.trim() || `${table.name} ${viewKind}`,
        viewKind,
        config: { ...viewConfig, filters, filterMatch },
      }),
    onSuccess: (created) => {
      setActivePerspectiveId(created.id);
      void queryClient.invalidateQueries({ queryKey: ["perspectives", workspaceId, appId] });
    },
  });

  const deletePerspective = useMutation({
    mutationFn: (perspectiveId: string) =>
      api.deletePerspective(workspaceId, appId, perspectiveId),
    onSuccess: (_result, perspectiveId) => {
      if (activePerspectiveId === perspectiveId) setActivePerspectiveId(null);
      void queryClient.invalidateQueries({ queryKey: ["perspectives", workspaceId, appId] });
    },
  });

  const createEntry = useMutation({
    mutationFn: (data: Record<string, unknown>) =>
      api.createEntry(workspaceId, appId, { typeId: table.id, data }),
    onSuccess: () => {
      setAdding(false);
      void queryClient.invalidateQueries({ queryKey: ["entries", workspaceId, appId, table.id] });
    },
  });
  const updateEntry = useMutation({
    mutationFn: ({ entryId, data }: { entryId: string; data: Record<string, unknown> }) =>
      api.updateEntry(workspaceId, appId, entryId, data),
    onSuccess: () => {
      setEditingId(null);
      void queryClient.invalidateQueries({ queryKey: ["entries", workspaceId, appId, table.id] });
    },
  });
  const deleteEntry = useMutation({
    mutationFn: (entryId: string) => api.deleteEntry(workspaceId, appId, entryId),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["entries", workspaceId, appId, table.id] }),
  });

  const applyPerspective = (perspectiveId: string) => {
    const perspective = perspectives.data?.find((candidate) => candidate.id === perspectiveId);
    if (!perspective) return;
    setActivePerspectiveId(perspectiveId);
    setViewKind(perspective.viewKind);
    const { filters: savedFilters, filterMatch: savedMatch, ...rest } = perspective.config;
    setViewConfig(rest);
    setFilters((savedFilters as EntryFilter[] | undefined) ?? []);
    setFilterMatch(savedMatch === "any" ? "any" : "all");
  };

  // Open the table's default perspective on first load (legacy defaultPerspective).
  const appliedDefault = useRef(false);
  useEffect(() => {
    if (appliedDefault.current || !perspectives.data) return;
    appliedDefault.current = true;
    const fallback = perspectives.data.find((candidate) => candidate.isDefault);
    if (fallback) applyPerspective(fallback.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once when loaded
  }, [perspectives.data]);

  const setDefault = useMutation({
    mutationFn: (perspectiveId: string) =>
      api.setDefaultPerspective(workspaceId, appId, perspectiveId),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["perspectives", workspaceId, appId] }),
  });
  const recalculate = useMutation({
    mutationFn: () => api.recalculateType(workspaceId, appId, table.id),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["entries", workspaceId, appId, table.id] }),
  });

  const editingEntry = useMemo(
    () => entries.data?.find((entry) => entry.id === editingId),
    [entries.data, editingId],
  );

  const ViewComponent = activeView?.View;
  const ViewConfigEditor = activeView?.ConfigEditor;

  const members = useQuery({
    queryKey: ["workspaces", workspaceId, "members"],
    queryFn: () => api.members(workspaceId),
    enabled: viewKind !== "table",
  });
  const exporters = useQuery({ queryKey: ["exporters"], queryFn: api.exporters });
  const viewContext = {
    subTables: subTables.map((subTable) => ({ id: subTable.id, name: subTable.name })),
    listChildren: (typeId: string, parentEntryId: string) =>
      api.entries(workspaceId, appId, typeId, undefined, undefined, parentEntryId),
    members: (members.data ?? []).map((member) => ({
      id: member.userId,
      label: member.name || member.email,
    })),
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5 text-sm text-gray-500">
          👁
          <select
            className="rounded-lg border px-2 py-1 text-sm"
            title="Display as"
            value={viewKind}
            onChange={(event) => {
              setViewKind(event.target.value);
              setEditingId(null);
              setAdding(false);
            }}
          >
            <option value="table">Table</option>
            {views.map((view) => (
              <option key={view.kind} value={view.kind}>
                {view.name}
              </option>
            ))}
          </select>
        </label>
        <span className="mx-2 h-5 w-px bg-gray-200" />
        <Dropdown
          label={
            <>
              🔭{" "}
              {activePerspectiveId
                ? (perspectives.data?.find((candidate) => candidate.id === activePerspectiveId)?.name ??
                  "Views")
                : "Views"}
            </>
          }
        >
          <div className="min-w-56">
            <div className="px-2 py-1 text-xs font-semibold uppercase tracking-wide text-gray-400">
              Saved views
            </div>
            {(perspectives.data ?? []).length === 0 && (
              <div className="px-2 py-1 text-sm text-gray-400">None yet — save the current view below.</div>
            )}
            {(perspectives.data ?? []).map((perspective) => (
              <div
                key={perspective.id}
                className={`flex items-center gap-1 rounded px-1 ${
                  activePerspectiveId === perspective.id
                    ? "bg-blue-50 dark:bg-blue-950/40"
                    : "hover:bg-gray-100 dark:hover:bg-gray-800"
                }`}
              >
                <button
                  type="button"
                  className="min-w-0 flex-1 truncate px-1 py-1 text-left"
                  title="Load this view"
                  onClick={() => applyPerspective(perspective.id)}
                >
                  {perspective.name}
                </button>
                <button
                  type="button"
                  className="px-1 text-gray-400 hover:text-amber-500"
                  title={perspective.isDefault ? "Default view" : "Make default"}
                  onClick={() => setDefault.mutate(perspective.id)}
                >
                  {perspective.isDefault ? "★" : "☆"}
                </button>
                <button
                  type="button"
                  className="px-1 text-gray-400 hover:text-blue-500"
                  title="Share (public link)"
                  onClick={() => share.mutate(perspective.id)}
                >
                  🔗
                </button>
                <button
                  type="button"
                  className="px-1 text-gray-400 hover:text-red-500"
                  title="Delete view"
                  onClick={() => {
                    if (window.confirm(`Delete the view “${perspective.name}”?`))
                      deletePerspective.mutate(perspective.id);
                  }}
                >
                  🗑
                </button>
              </div>
            ))}
            <hr className="my-1 border-gray-100 dark:border-gray-800" />
            <button
              type="button"
              className={dropdownItem}
              onClick={() => {
                const name = window.prompt("Name this view:", `${table.name} ${viewKind}`);
                if (name !== null) savePerspective.mutate(name);
              }}
            >
              💾 Save current view…
            </button>
            <button
              type="button"
              className={dropdownItem}
              onClick={() => {
                setFilters([]);
                setActivePerspectiveId(null);
              }}
            >
              ↺ Clear filters
            </button>
          </div>
        </Dropdown>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-4">
        <FilterBuilder fields={fields} filters={filters} onChange={setFilters} />
        {filters.length >= 2 && (
          <label className="flex items-center gap-1 text-sm text-gray-500" title="Combine the filters">
            Match
            <select
              className="rounded-lg border px-2 py-1 text-sm"
              value={filterMatch}
              onChange={(event) => setFilterMatch(event.target.value === "any" ? "any" : "all")}
            >
              <option value="all">all (AND)</option>
              <option value="any">any (OR)</option>
            </select>
          </label>
        )}
        <span className="flex gap-2 text-sm">
          {onEditSchema && (
            <button
              className="rounded-lg border px-2 py-1 text-gray-600 hover:bg-gray-50"
              type="button"
              title="Edit this table's fields, settings & access rights"
              onClick={onEditSchema}
            >
              🛠 Fields &amp; settings
            </button>
          )}
          <button
            className={`rounded-lg border px-2 py-1 ${statsOpen ? "bg-gray-800 text-white" : "text-gray-600 hover:bg-gray-50"}`}
            type="button"
            onClick={() => setStatsOpen((previous) => !previous)}
          >
            Σ Stats
          </button>
          <Dropdown label="⇅ Data">
            {(exporters.data ?? [{ kind: "csv", label: "CSV", app: false }]).map((exporter) => (
              <a
                key={exporter.kind}
                className={dropdownItem}
                href={api.exportUrl(workspaceId, appId, table.id, exporter.kind)}
                download
              >
                ⬇ Export {exporter.label}
              </a>
            ))}
            <button
              className={dropdownItem}
              type="button"
              onClick={() => setImporting((previous) => !previous)}
            >
              ⬆ Import CSV
            </button>
            {fields.some((field) => field.kind === "calculation") && (
              <button
                className={dropdownItem}
                type="button"
                disabled={recalculate.isPending}
                title="Re-evaluate all computed fields of this table"
                onClick={() => recalculate.mutate()}
              >
                {recalculate.isPending
                  ? "↻ Recalculating…"
                  : recalculate.data
                    ? `↻ ${recalculate.data.updated}/${recalculate.data.scanned} updated`
                    : "↻ Recalculate"}
              </button>
            )}
          </Dropdown>
        </span>
        {ViewConfigEditor && (
          <ViewConfigEditor config={viewConfig} onChange={setViewConfig} fields={fields} />
        )}
        {viewKind !== "table" && (
          <button
            className="ml-auto rounded-lg bg-blue-600 px-4 py-1.5 text-sm text-white"
            type="button"
            onClick={() => {
              createEntry.reset();
              setAdding(true);
              setEditingId(null);
            }}
          >
            New entry
          </button>
        )}
      </div>

      {shareUrl && (
        <p className="mb-3 rounded-lg border bg-green-50 px-3 py-2 text-sm">
          Public link:{" "}
          <a className="text-blue-600 underline" href={shareUrl} target="_blank" rel="noreferrer">
            {shareUrl}
          </a>{" "}
          <button
            className="ml-2 text-gray-500 hover:underline"
            type="button"
            onClick={() => void navigator.clipboard?.writeText(shareUrl)}
          >
            Copy
          </button>
          <button
            className="ml-2 text-red-500 hover:underline"
            type="button"
            onClick={() => {
              void api.revokePerspectiveShare(workspaceId, appId, activePerspectiveId!);
              setShareUrl(null);
            }}
          >
            Revoke
          </button>
        </p>
      )}

      {statsOpen && (
        <div className="mb-3 flex flex-wrap gap-4 rounded-lg border bg-gray-50/50 p-3">
          {fields
            .map((field) => ({ field, Stats: clientRegistry.getFieldType(field.kind)?.Stats }))
            .filter((item): item is typeof item & { Stats: NonNullable<typeof item.Stats> } =>
              Boolean(item.Stats),
            )
            .map(({ field, Stats }) => (
              <div key={field.id} className="min-w-40">
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-400">
                  {field.name}
                </p>
                <Stats
                  values={(entries.data ?? [])
                    .map((entry) => entry.data[field.id])
                    .filter((value) => value !== undefined && value !== null)}
                  total={entries.data?.length ?? 0}
                  config={field.config}
                />
              </div>
            ))}
          {fields.every((field) => !clientRegistry.getFieldType(field.kind)?.Stats) && (
            <p className="text-sm text-gray-400">No fields with statistics on this table.</p>
          )}
        </div>
      )}

      {importing && (
        <ImportPanel
          workspaceId={workspaceId}
          appId={appId}
          table={table}
          fields={fields}
          onDone={() => {
            setImporting(false);
            void queryClient.invalidateQueries({
              queryKey: ["entries", workspaceId, appId, table.id],
            });
          }}
        />
      )}

      {viewKind === "table" ? (
        <EntriesTable
          workspaceId={workspaceId}
          appId={appId}
          table={table}
          fields={fields}
          filters={filters}
          filterMatch={filterMatch}
          onEditSchema={onEditSchema}
        />
      ) : (
        <>
          {adding && (
            <EntryFormPanel
              context={buildInputContext(workspaceId, appId)}
              fields={fields}
              initial={{}}
              pending={createEntry.isPending}
              error={createEntry.error}
              onSave={(data) => createEntry.mutate(data)}
              onCancel={() => setAdding(false)}
            />
          )}
          {editingEntry && (
            <EntryFormPanel
              context={buildInputContext(workspaceId, appId)}
              key={editingEntry.id}
              fields={fields}
              initial={editingEntry.data}
              pending={updateEntry.isPending}
              error={updateEntry.error}
              onSave={(data) => updateEntry.mutate({ entryId: editingEntry.id, data })}
              onCancel={() => setEditingId(null)}
            />
          )}
          {ViewComponent && (
            <ViewComponent
              entries={entries.data ?? []}
              fields={fields}
              config={viewConfig}
              context={viewContext}
              renderCell={(field, value) => (
                <FieldCellRenderer field={field as TypeNode} value={value} context={cellContext} />
              )}
              onEdit={(entryId) => {
                updateEntry.reset();
                setEditingId(entryId);
                setAdding(false);
              }}
              onDelete={(entryId) => deleteEntry.mutate(entryId)}
            />
          )}
        </>
      )}
    </div>
  );
}
