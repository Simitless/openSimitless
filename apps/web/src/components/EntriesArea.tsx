import {
  DisplayZoneProvider,
  type FieldCellContext,
  localZone,
  ZoneSwitcher,
} from "@simitless/plugin-sdk/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  api,
  type EntryFilter,
  type FilterGroup,
  type FilterNode,
  type FilterTree,
  isFilterGroup,
  setRequestZone,
  type TypeNode,
} from "../api";
import { buildCellContext, buildInputContext } from "../fieldContext";
import { clientRegistry } from "../plugins";
import { statsScope, toggleSelected } from "../selection";
import BulkBar from "./BulkBar";
import Dropdown, { dropdownItem } from "./Dropdown";
import EmbedSnippet from "./EmbedSnippet";
import EntriesTable, { type TableViewState } from "./EntriesTable";
import EntryFormPanel from "./EntryFormPanel";
import ImportPanel from "./ImportPanel";

/**
 * Representative glyph per display type (legacy each view carried its own
 * icon in the display picker). Keyed by view `kind`; falls back to a neutral
 * dot so new plugins still render.
 */
const VIEW_ICONS: Record<string, string> = {
  table: "▦",
  tableh: "▤",
  cards: "🗂",
  cardssm: "▫",
  cardgallery: "🖼",
  minicardgallery: "🔲",
  gallery: "🖼",
  kanban: "📋",
  kanbanlist: "🗒",
  calendar: "📅",
  agenda: "🗓",
  bulletlist: "•",
  indexlist: "🔢",
  orderlist: "①",
  checklist: "☑",
  audiolist: "🎵",
  videolist: "🎬",
  tree: "🌳",
  folder: "📁",
  map: "🗺",
  discussion: "💬",
  gant: "📊",
};
const viewIcon = (kind: string): string => VIEW_ICONS[kind] ?? "▦";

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

/** The empty root of a filter tree (AND of nothing = match everything). */
export const EMPTY_TREE: FilterTree = { match: "all", conditions: [] };

/** One leaf condition row: field · operator · value · remove. */
function ConditionRow({
  fields,
  condition,
  operatorsFor,
  onChange,
  onRemove,
}: {
  fields: TypeNode[];
  condition: EntryFilter;
  operatorsFor: (fieldId: string) => string[];
  onChange: (patch: Partial<EntryFilter>) => void;
  onRemove: () => void;
}) {
  return (
    <span className="flex items-center gap-1 rounded-lg border bg-white px-2 py-1 dark:bg-gray-900">
      <select
        className="rounded border px-1 py-0.5"
        value={condition.fieldId}
        onChange={(event) => {
          const fieldId = event.target.value;
          onChange({ fieldId, op: operatorsFor(fieldId)[0] ?? "eq" });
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
        value={condition.op}
        onChange={(event) => onChange({ op: event.target.value })}
      >
        {operatorsFor(condition.fieldId).map((op) => (
          <option key={op} value={op}>
            {op}
          </option>
        ))}
      </select>
      {!["empty", "notEmpty"].includes(condition.op) && (
        <input
          className="w-28 rounded border px-1 py-0.5"
          placeholder="value"
          value={condition.value === undefined ? "" : String(condition.value)}
          onChange={(event) => {
            const raw = event.target.value;
            const asNumber = Number(raw);
            onChange({
              value: raw !== "" && Number.isFinite(asNumber) && raw.trim() !== "" ? asNumber : raw,
            });
          }}
        />
      )}
      <button
        className="text-gray-400 hover:text-red-500"
        type="button"
        title="Remove condition"
        onClick={onRemove}
      >
        ×
      </button>
    </span>
  );
}

/**
 * Recursive AND/OR filter builder (legacy nested dataFilter): a group has a
 * match combiner (all/any) and a list of children, each a condition or a
 * nested group. This lets users express `(A AND B) OR (C AND (D OR E))`.
 */
function FilterGroupBuilder({
  fields,
  group,
  operatorsFor,
  onChange,
  onRemove,
  depth = 0,
}: {
  fields: TypeNode[];
  group: FilterGroup;
  operatorsFor: (fieldId: string) => string[];
  onChange: (group: FilterGroup) => void;
  onRemove?: () => void;
  depth?: number;
}) {
  const setChild = (index: number, node: FilterNode) =>
    onChange({ ...group, conditions: group.conditions.map((c, i) => (i === index ? node : c)) });
  const removeChild = (index: number) =>
    onChange({ ...group, conditions: group.conditions.filter((_, i) => i !== index) });
  const addCondition = () => {
    const first = fields[0];
    if (first)
      onChange({
        ...group,
        conditions: [
          ...group.conditions,
          { fieldId: first.id, op: operatorsFor(first.id)[0] ?? "eq", value: "" },
        ],
      });
  };
  const addGroup = () =>
    onChange({ ...group, conditions: [...group.conditions, { match: "all", conditions: [] }] });

  const joinWord = group.match === "any" ? "or" : "and";
  return (
    <div
      className={`flex flex-col gap-1.5 rounded-lg text-sm ${
        depth > 0 ? "border border-l-4 border-l-blue-300 bg-gray-50/60 p-2 dark:bg-gray-800/40" : ""
      }`}
    >
      <div className="flex items-center gap-2 text-gray-500">
        <span>Match</span>
        <select
          className="rounded-lg border px-1.5 py-0.5"
          value={group.match}
          onChange={(event) =>
            onChange({ ...group, match: event.target.value === "any" ? "any" : "all" })
          }
        >
          <option value="all">all (AND)</option>
          <option value="any">any (OR)</option>
        </select>
        <span>of:</span>
        {onRemove && (
          <button
            type="button"
            className="ml-auto text-gray-400 hover:text-red-500"
            title="Remove this group"
            onClick={onRemove}
          >
            🗑
          </button>
        )}
      </div>
      {group.conditions.map((node, index) => (
        <div key={index} className="flex items-start gap-2">
          <span className="w-8 shrink-0 pt-1.5 text-right text-xs uppercase text-gray-400">
            {index === 0 ? "" : joinWord}
          </span>
          {isFilterGroup(node) ? (
            <div className="min-w-0 flex-1">
              <FilterGroupBuilder
                fields={fields}
                group={node}
                operatorsFor={operatorsFor}
                onChange={(next) => setChild(index, next)}
                onRemove={() => removeChild(index)}
                depth={depth + 1}
              />
            </div>
          ) : (
            <ConditionRow
              fields={fields}
              condition={node}
              operatorsFor={operatorsFor}
              onChange={(patch) => setChild(index, { ...node, ...patch })}
              onRemove={() => removeChild(index)}
            />
          )}
        </div>
      ))}
      <div className="flex gap-2 pl-10">
        <button
          className="rounded-lg border px-2 py-0.5 text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-800"
          type="button"
          onClick={addCondition}
        >
          + condition
        </button>
        <button
          className="rounded-lg border border-dashed px-2 py-0.5 text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-800"
          type="button"
          onClick={addGroup}
        >
          + group
        </button>
      </div>
    </div>
  );
}

/** Count the leaf conditions in a tree (for the "N filters" summary chip). */
function countConditions(node: FilterNode): number {
  return isFilterGroup(node)
    ? node.conditions.reduce((sum, child) => sum + countConditions(child), 0)
    : 1;
}
/** Flatten a single-level all/any group back to the legacy flat filters shape. */
function flattenTree(
  tree: FilterTree,
): { filters: EntryFilter[]; filterMatch: "all" | "any" } | null {
  if (tree.conditions.some((node) => isFilterGroup(node))) return null;
  return { filters: tree.conditions as EntryFilter[], filterMatch: tree.match };
}

export default function EntriesArea({
  workspaceId,
  appId,
  table,
  fields,
  subTables = [],
  onEditSchema,
  embedded = false,
  initialPerspectiveId,
}: {
  workspaceId: string;
  appId: string;
  table: TypeNode;
  fields: TypeNode[];
  /** Nested sub-tables of this table (for hierarchy views). */
  subTables?: TypeNode[];
  /** Opens this table's fields & settings drawer (legacy type-edit wrench). */
  onEditSchema?: () => void;
  /**
   * M60 P2 — rendered inside a page's prose rather than as the screen.
   *
   * The one behaviour that has to change is the address bar: applying a
   * perspective normally writes `?ppv=` so the current URL is a shareable link
   * to the exact view. An embed doing that would rewrite the *page's* URL to
   * point at something the page merely contains, and a page holding two
   * embedded views would have them fight over it.
   */
  embedded?: boolean;
  /** M60 P2 — the perspective an embed names, in place of the `?ppv=` link. */
  initialPerspectiveId?: string;
}) {
  const queryClient = useQueryClient();
  const [viewKind, setViewKind] = useState("table");
  const [viewConfig, setViewConfig] = useState<Record<string, unknown>>({});
  // Live table view state (sort / hidden columns / group / page size) reported
  // up from EntriesTable, so "Save as perspective" can persist it. A ref (not
  // state) — it must not re-render EntriesArea on every table interaction.
  const tableViewRef = useRef<TableViewState>({});
  // The view state to seed EntriesTable with; set when a perspective is applied.
  const [initialTableView, setInitialTableView] = useState<TableViewState>({});
  const [filterTree, setFilterTree] = useState<FilterTree>(EMPTY_TREE);
  const [filterOpen, setFilterOpen] = useState(false);
  // Inline perspective rename (legacy perspectiveEdit) — id being renamed + draft.
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  // `perspectiveRow` below is a plain closure invoked per-row via .map(), not
  // its own component, so it can't call a hook itself (rules of hooks) — a
  // stable callback ref focusing on mount stands in for `autoFocus` instead.
  // Defined once here (not per-row) so its identity never changes, or React
  // would re-fire it — and re-focus — on every keystroke into the field it
  // is attached to.
  const autofocusRenameInput = useCallback((el: HTMLInputElement | null) => {
    el?.focus();
  }, []);
  const [activePerspectiveId, setActivePerspectiveId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [importingKind, setImportingKind] = useState<string | null>(null);
  const [statsOpen, setStatsOpen] = useState(false);
  /**
   * B18 — the ticked records, held here rather than in `EntriesTable`.
   *
   * Selection is a property of "these records", not of the thing drawing them:
   * ticking four rows, switching to the gallery to look at their photos and
   * switching back should leave four rows ticked. It also has to be readable
   * by the Stats panel, which lives at this level and not inside the table.
   */
  const [selected, setSelected] = useState<string[]>([]);
  // `AppPage` reuses this component when the maker picks a different table in
  // the nav — it swaps the `table` prop instead of remounting — so the ticks
  // have to be dropped explicitly. Bulk actions fire against bare ids, and an
  // id from the previous table still resolves. Adjusted during render, not in
  // an effect, so no frame ever draws the bulk bar over records that left the
  // screen.
  const [selectionTableId, setSelectionTableId] = useState(table.id);
  if (selectionTableId !== table.id) {
    setSelectionTableId(table.id);
    setSelected([]);
  }
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  /**
   * B35 — the zone this view reads its datetimes in. Starts at the reader's
   * own and is deliberately *not* persisted: switching it is a way to check
   * something ("what time is that in Tokyo?"), not a preference. Legacy was
   * the same, per template instance.
   */
  const [displayZone, setDisplayZone] = useState(localZone);
  const filterCount = filterTree.conditions.reduce((sum, node) => sum + countConditions(node), 0);

  /**
   * B35 P2 — a remembered zone, if this person set one. Absent means "follow
   * this device", which is deliberately not the same as a stored copy of
   * today's zone: someone who travels should travel with the app.
   */
  const prefs = useQuery({ queryKey: ["me-prefs"], queryFn: api.mePrefs });
  const rememberedZone = prefs.data?.displayPrefs?.zone ?? null;
  // Adopt it once it arrives, unless the reader has already switched away.
  const [zoneTouched, setZoneTouched] = useState(false);
  useEffect(() => {
    if (!zoneTouched && rememberedZone) setDisplayZone(rememberedZone);
  }, [rememberedZone, zoneTouched]);

  const rememberZone = useMutation({
    mutationFn: (zone: string | null) => api.setMePrefs({ displayPrefs: { zone } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["me-prefs"] }),
  });

  /**
   * The switcher moves the *question*, not just the rendering.
   *
   * A filter for "the 4th" is answered against day boundaries in the zone the
   * request declares, so switching to Tokyo has to re-ask: otherwise the
   * column renders Tokyo times while the rows in it were selected by Paris's
   * midnight, which is a worse answer than either zone alone would give.
   */
  useEffect(() => {
    setRequestZone(displayZone);
    void queryClient.invalidateQueries({ queryKey: ["entries", workspaceId, appId, table.id] });
  }, [displayZone, queryClient, workspaceId, appId, table.id]);

  const views = clientRegistry.listViews();
  const activeView = clientRegistry.getView(viewKind);

  // Operators per field (legacy operator whitelist) — shared by every row of
  // the recursive filter builder.
  const fieldTypes = useQuery({ queryKey: ["field-types"], queryFn: api.fieldTypes });
  const operatorsFor = (fieldId: string): string[] => {
    const field = fields.find((candidate) => candidate.id === fieldId);
    return fieldTypes.data?.find((meta) => meta.kind === field?.kind)?.operators ?? [];
  };

  const perspectives = useQuery({
    queryKey: ["perspectives", workspaceId, appId, table.id],
    queryFn: () => api.perspectives(workspaceId, appId, table.id),
  });

  const pageSize = (table.config?.pageSize as number | undefined) || undefined;
  // B15 (legacy per-type display-option sweep) — see EntriesTable.tsx's own
  // chrome flags for the ones that live there instead.
  const chrome = table.config as Record<string, unknown> | undefined;
  const noViewSwitch = Boolean(chrome?.noViewSwitch);
  // Read here too (EntriesTable has its own copy): the flag governs the whole
  // selection affordance, not just the table's checkbox column.
  const noBulk = Boolean(chrome?.noBulk);
  const noImportBtn = Boolean(chrome?.noImportBtn);
  const noExportBtn = Boolean(chrome?.noExportBtn);
  const resolved = useQuery({
    queryKey: [
      "entries",
      workspaceId,
      appId,
      table.id,
      "resolved",
      JSON.stringify(filterTree),
      pageSize,
    ],
    queryFn: () =>
      api.entriesResolved(
        workspaceId,
        appId,
        table.id,
        undefined,
        undefined,
        undefined,
        pageSize,
        undefined,
        undefined,
        undefined,
        filterTree,
      ),
    enabled: viewKind !== "table" || statsOpen,
  });
  const entries = { data: resolved.data?.entries };
  const cellContext = buildCellContext(resolved.data?.refs, resolved.data?.users);
  /**
   * B18 — statistics describe the ticked records when any are ticked.
   *
   * That is the whole point of a selection: "what do these four add up to?"
   * is a question the panel could not answer before, because the ticks lived
   * one component down. With nothing ticked it falls back to everything
   * loaded, which is the behaviour that was there.
   */
  const statsRows = statsScope(entries.data ?? [], selected);

  /**
   * M62 P2 — data quality, surfaced in the table.
   *
   * A *quiet* indicator, per the roadmap: a chip that appears only when there
   * is something to say, never a modal. The report is bounded server-side, so
   * a big table costs a scan of the first 10,000 records rather than all of
   * them; `exact` tells the chip whether to say "12" or "12+".
   */
  const issues = useQuery({
    queryKey: ["entry-issues", workspaceId, appId, table.id],
    queryFn: () => api.entryIssues(workspaceId, appId, table.id),
  });
  /**
   * Which records the table is narrowed to, or undefined for all of them.
   *
   * Kept beside the filter state rather than inside it: validity is a plugin
   * predicate, not a SQL one, so "records with issues" cannot be expressed as a
   * filter condition and is not one — it is a set of ids the report handed back.
   */
  const [issueFilter, setIssueFilter] = useState<{ label: string; ids: string[] } | null>(null);

  const share = useMutation({
    mutationFn: (perspectiveId: string) => api.sharePerspective(workspaceId, appId, perspectiveId),
    onSuccess: ({ token }, perspectiveId) => {
      setActivePerspectiveId(perspectiveId);
      setShareUrl(`${location.origin}/p/${token}`);
    },
  });

  // Toggle workspace sharing (legacy `public` — visible to all members).
  const setShared = useMutation({
    mutationFn: ({ perspectiveId, shared }: { perspectiveId: string; shared: boolean }) =>
      api.setPerspectiveShared(workspaceId, appId, perspectiveId, shared),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["perspectives", workspaceId, appId] }),
  });

  const savePerspective = useMutation({
    mutationFn: (name: string) =>
      api.createPerspective(workspaceId, appId, {
        typeId: table.id,
        name: name.trim() || `${table.name} ${viewKind}`,
        viewKind,
        config: {
          ...viewConfig,
          filterTree,
          ...(flattenTree(filterTree) ?? {}),
          table: tableViewRef.current,
        },
      }),
    onSuccess: (created) => {
      setActivePerspectiveId(created.id);
      void queryClient.invalidateQueries({ queryKey: ["perspectives", workspaceId, appId] });
    },
  });

  const deletePerspective = useMutation({
    mutationFn: (perspectiveId: string) => api.deletePerspective(workspaceId, appId, perspectiveId),
    onSuccess: (_result, perspectiveId) => {
      if (activePerspectiveId === perspectiveId) setActivePerspectiveId(null);
      void queryClient.invalidateQueries({ queryKey: ["perspectives", workspaceId, appId] });
    },
  });

  // Edit an existing perspective (legacy wrench): rename it and overwrite its
  // saved view (kind + config + filters) with whatever is on screen now.
  const updatePerspectiveMut = useMutation({
    mutationFn: ({ perspectiveId, name }: { perspectiveId: string; name: string }) =>
      api.updatePerspective(workspaceId, appId, perspectiveId, {
        name,
        viewKind,
        config: {
          ...viewConfig,
          filterTree,
          ...(flattenTree(filterTree) ?? {}),
          table: tableViewRef.current,
        },
      }),
    onSuccess: (_result, { perspectiveId }) => {
      setActivePerspectiveId(perspectiveId);
      setRenamingId(null);
      void queryClient.invalidateQueries({ queryKey: ["perspectives", workspaceId, appId] });
    },
  });
  const startRename = (perspectiveId: string, currentName: string) => {
    setRenamingId(perspectiveId);
    setRenameDraft(currentName);
  };
  const commitRename = (perspectiveId: string) => {
    const name = renameDraft.trim();
    if (name) updatePerspectiveMut.mutate({ perspectiveId, name });
    else setRenamingId(null);
  };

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
      api.updateEntry(workspaceId, appId, table.id, entryId, data),
    onSuccess: () => {
      setEditingId(null);
      void queryClient.invalidateQueries({ queryKey: ["entries", workspaceId, appId, table.id] });
    },
  });
  /** B32: a field write from a view's own gesture (drag), not from the form. */
  const patchEntry = useMutation({
    mutationFn: ({ entryId, data }: { entryId: string; data: Record<string, unknown> }) =>
      api.updateEntry(workspaceId, appId, table.id, entryId, data),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["entries", workspaceId, appId, table.id] }),
  });
  const deleteEntry = useMutation({
    mutationFn: (entryId: string) => api.deleteEntry(workspaceId, appId, table.id, entryId),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["entries", workspaceId, appId, table.id] }),
  });

  const applyPerspective = (perspectiveId: string) => {
    const perspective = perspectives.data?.find((candidate) => candidate.id === perspectiveId);
    if (!perspective) return;
    setActivePerspectiveId(perspectiveId);
    setViewKind(perspective.viewKind);
    // A perspective brings its own filters, so the records on screen change
    // wholesale. The selection survives a *view* switch by design — same
    // records, different drawing — but not this one, which is why the table
    // used to be remounted here.
    setSelected([]);
    const {
      filters: savedFilters,
      filterMatch: savedMatch,
      filterTree: savedTree,
      table: savedTable,
      ...rest
    } = perspective.config as {
      filters?: EntryFilter[];
      filterMatch?: "all" | "any";
      filterTree?: FilterTree;
      table?: TableViewState;
    } & Record<string, unknown>;
    setViewConfig(rest);
    // Restore the table's sort / hidden columns / group / page size.
    const nextTableView = savedTable ?? {};
    tableViewRef.current = nextTableView;
    setInitialTableView(nextTableView);
    // Prefer the nested tree; otherwise migrate the legacy flat filters into one.
    if (savedTree && Array.isArray(savedTree.conditions)) {
      setFilterTree(savedTree);
    } else {
      setFilterTree({
        match: savedMatch === "any" ? "any" : "all",
        conditions: savedFilters ?? [],
      });
    }
    // B17 (legacy ?ppv=): reflect the applied perspective in the URL, so the
    // current address is always a shareable deep link to this exact view.
    // Never from an embed — see the `embedded` prop.
    if (embedded) return;
    const url = new URL(window.location.href);
    url.searchParams.set("ppv", perspectiveId);
    window.history.replaceState(null, "", url);
  };

  // First load (legacy behaviour): a `?ppv=` deep link wins, otherwise the
  // table's default perspective. A ppv for another table simply isn't in this
  // table's list and falls through to the default.
  const appliedDefault = useRef(false);
  // Applies the deep link or default exactly once, when the perspectives first
  // arrive. Adding applyPerspective (a new closure each render) would re-run it
  // and stomp on whatever the user has selected since.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once by design, see above
  useEffect(() => {
    if (appliedDefault.current || !perspectives.data) return;
    appliedDefault.current = true;
    // An embed takes its view from the document, never from the address bar:
    // the `?ppv=` on the page's URL belongs to whatever screen the reader came
    // from and has nothing to say about a view this page happens to contain.
    const linked = embedded
      ? (initialPerspectiveId ?? null)
      : new URLSearchParams(window.location.search).get("ppv");
    const fromLink = linked
      ? perspectives.data.find((candidate) => candidate.id === linked)
      : undefined;
    const fallback = fromLink ?? perspectives.data.find((candidate) => candidate.isDefault);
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

  // Split perspectives into the owner's own vs. those shared by others (legacy
  // private / public sections of the telescope dropdown).
  const allPerspectives = perspectives.data ?? [];
  const myPerspectives = allPerspectives.filter((perspective) => perspective.isMine);
  const sharedPerspectives = allPerspectives.filter(
    (perspective) => !perspective.isMine && perspective.isShared,
  );
  /** One perspective row with load + owner-gated default/edit/share/link/delete. */
  const perspectiveRow = (perspective: (typeof allPerspectives)[number]) => (
    <div
      key={perspective.id}
      className={`flex items-center gap-0.5 rounded px-1 ${
        activePerspectiveId === perspective.id
          ? "bg-blue-50 dark:bg-blue-950/40"
          : "hover:bg-gray-100 dark:hover:bg-gray-800"
      }`}
    >
      {renamingId === perspective.id ? (
        <input
          ref={autofocusRenameInput}
          className="min-w-0 flex-1 rounded border px-1 py-0.5 text-sm"
          value={renameDraft}
          onClick={(event) => event.stopPropagation()}
          onChange={(event) => setRenameDraft(event.target.value)}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === "Enter") commitRename(perspective.id);
            if (event.key === "Escape") setRenamingId(null);
          }}
          onBlur={() => commitRename(perspective.id)}
        />
      ) : (
        <button
          type="button"
          className="min-w-0 flex-1 truncate px-1 py-1 text-left"
          title="Load this perspective"
          onClick={() => applyPerspective(perspective.id)}
        >
          {perspective.name}
        </button>
      )}
      {/* Action buttons stopPropagation so the menu stays open for more edits;
          only loading (above) closes it. */}
      <button
        type="button"
        className="px-1 text-gray-400 hover:text-amber-500"
        title={perspective.isDefault ? "Default perspective" : "Make default for everyone"}
        onClick={(event) => {
          event.stopPropagation();
          setDefault.mutate(perspective.id);
        }}
      >
        {perspective.isDefault ? "★" : "☆"}
      </button>
      {perspective.isMine && (
        <>
          <button
            type="button"
            className="px-1 text-gray-400 hover:text-emerald-600"
            title="Rename & save the current filters/sort/display into this perspective"
            onClick={(event) => {
              event.stopPropagation();
              if (renamingId === perspective.id) commitRename(perspective.id);
              else startRename(perspective.id, perspective.name);
            }}
          >
            {renamingId === perspective.id ? "✓" : "✏️"}
          </button>
          <button
            type="button"
            className={`px-1 ${perspective.isShared ? "text-emerald-600" : "text-gray-400 hover:text-emerald-600"}`}
            title={
              perspective.isShared
                ? "Shared with the workspace — click to make private"
                : "Share with everyone in the workspace"
            }
            onClick={(event) => {
              event.stopPropagation();
              setShared.mutate({ perspectiveId: perspective.id, shared: !perspective.isShared });
            }}
          >
            {perspective.isShared ? "👥" : "🔒"}
          </button>
          <button
            type="button"
            className="px-1 text-gray-400 hover:text-blue-500"
            title="Public read-only link (anyone with the link)"
            onClick={(event) => {
              event.stopPropagation();
              share.mutate(perspective.id);
            }}
          >
            🔗
          </button>
          <button
            type="button"
            className="px-1 text-gray-400 hover:text-red-500"
            title="Delete perspective"
            onClick={(event) => {
              event.stopPropagation();
              if (window.confirm(`Delete the perspective “${perspective.name}”?`))
                deletePerspective.mutate(perspective.id);
            }}
          >
            🗑
          </button>
        </>
      )}
    </div>
  );

  const viewContext = {
    // B15 `displc`: the TABLE's config, distinct from the perspective's, which
    // arrives separately as `config`. A view needs both — what is true of these
    // records, and how this saved view draws them.
    typeConfig: (table.config ?? {}) as Record<string, unknown>,
    subTables: subTables.map((subTable) => ({ id: subTable.id, name: subTable.name })),
    listChildren: (typeId: string, parentEntryId: string) =>
      api.entries(workspaceId, appId, typeId, undefined, undefined, parentEntryId),
    members: (members.data ?? []).map((member) => ({
      id: member.userId,
      label: member.name || member.email,
    })),
    // B32 drag-to-reorder: one atomic renumber, then re-read.
    reorder: async (fieldId: string, orderedIds: string[]) => {
      await api.reorderEntries(workspaceId, appId, table.id, fieldId, orderedIds);
      await queryClient.invalidateQueries({
        queryKey: ["entries", workspaceId, appId, table.id],
      });
    },
  };

  return (
    /* B35 — one zone for the whole view. Every datetime under here, in cells,
       the detail panel, the calendar and the kanban alike, reads on the same
       clock; a column showing two zones at once is not a column. */
    <DisplayZoneProvider zone={displayZone}>
      <div>
        {/* Unified toolbar (legacy searchedData bar): one icon-led row — display
          type · perspective · filters · utilities · new-entry. The data is the
          star; controls stay compact icons with tooltips. */}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {/* Display type — icon picker (legacy per-view glyphs). B15's
            noViewSwitch just hides the picker; the view itself doesn't reset. */}
          {!noViewSwitch && (
            <Dropdown
              label={
                <span className="inline-flex items-center gap-1.5" title="Display as">
                  <span className="text-base leading-none">{viewIcon(viewKind)}</span>
                  <span>{viewKind === "table" ? "Table" : (activeView?.name ?? viewKind)}</span>
                </span>
              }
            >
              <div className="max-h-80 min-w-48 overflow-y-auto" data-testid="view-picker">
                <button
                  type="button"
                  className={`${dropdownItem} ${viewKind === "table" ? "bg-blue-50 dark:bg-blue-950/40" : ""}`}
                  onClick={() => {
                    setViewKind("table");
                    setEditingId(null);
                    setAdding(false);
                  }}
                >
                  <span className="w-5 text-center text-base">{viewIcon("table")}</span> Table
                </button>
                {views.map((view) => (
                  <button
                    key={view.kind}
                    type="button"
                    className={`${dropdownItem} ${viewKind === view.kind ? "bg-blue-50 dark:bg-blue-950/40" : ""}`}
                    onClick={() => {
                      setViewKind(view.kind);
                      setEditingId(null);
                      setAdding(false);
                    }}
                  >
                    <span className="w-5 text-center text-base">{viewIcon(view.kind)}</span>{" "}
                    {view.name}
                  </button>
                ))}
              </div>
            </Dropdown>
          )}

          {/* Perspectives — saved filter/sort/view combos (legacy telescope). */}
          <Dropdown
            label={
              <span
                className="inline-flex items-center gap-1.5"
                title="Perspectives — saved views of this data"
              >
                🔭
                <span>
                  {activePerspectiveId
                    ? (allPerspectives.find((candidate) => candidate.id === activePerspectiveId)
                        ?.name ?? "Perspective")
                    : "Perspective"}
                </span>
              </span>
            }
          >
            <div className="min-w-64">
              <div className="px-2 py-1 text-xs font-semibold uppercase tracking-wide text-gray-400">
                Your perspectives
              </div>
              {myPerspectives.length === 0 && (
                <div className="px-2 py-1 text-sm text-gray-400">
                  None yet — save the current view below.
                </div>
              )}
              {myPerspectives.map(perspectiveRow)}
              {sharedPerspectives.length > 0 && (
                <>
                  <hr className="my-1 border-gray-100 dark:border-gray-800" />
                  <div className="px-2 py-1 text-xs font-semibold uppercase tracking-wide text-gray-400">
                    Shared with the workspace
                  </div>
                  {sharedPerspectives.map(perspectiveRow)}
                </>
              )}
              <hr className="my-1 border-gray-100 dark:border-gray-800" />
              <button
                type="button"
                className={dropdownItem}
                onClick={() => {
                  const name = window.prompt("Name this perspective:", `${table.name} ${viewKind}`);
                  if (name !== null && name.trim()) savePerspective.mutate(name.trim());
                }}
              >
                💾 Save current as perspective…
              </button>
              <button
                type="button"
                className={dropdownItem}
                onClick={() => {
                  setFilterTree(EMPTY_TREE);
                  setActivePerspectiveId(null);
                }}
              >
                ↺ Clear filters
              </button>
            </div>
          </Dropdown>

          <span className="mx-1 h-5 w-px bg-gray-200 dark:bg-gray-700" />

          {/* Filter toggle — opens the recursive AND/OR builder panel below. */}
          <button
            type="button"
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2 text-sm ${
              filterCount > 0
                ? "border-blue-300 bg-blue-50 text-blue-700 dark:bg-blue-950/40"
                : "text-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800"
            }`}
            title="Filter — nested AND/OR conditions"
            onClick={() => setFilterOpen((previous) => !previous)}
          >
            🔎 Filter{filterCount > 0 ? ` · ${filterCount}` : ""}
          </button>
          {filterCount > 0 && (
            <button
              type="button"
              className="text-sm text-gray-400 hover:text-red-500"
              title="Clear all filters"
              onClick={() => {
                setFilterTree(EMPTY_TREE);
                setActivePerspectiveId(null);
              }}
            >
              ✕
            </button>
          )}

          {/* Data quality (M62 P2) — only when there is something to say. */}
          {(issues.data?.records ?? 0) > 0 && (
            <Dropdown
              label={
                <span
                  className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-500"
                  title="Records holding a value their field no longer accepts"
                >
                  ⚠ {issues.data?.records}
                  {issues.data?.exact === false ? "+" : ""}
                </span>
              }
            >
              <div className="min-w-72 max-w-96">
                <div className="px-2 py-1 text-xs font-semibold uppercase tracking-wide text-gray-400">
                  Values their field no longer accepts
                </div>
                {issues.data?.fields.map((field) => (
                  <div key={field.fieldId} className="px-2 py-1">
                    <div className="text-sm font-medium">
                      {field.name}{" "}
                      <span className="text-xs font-normal text-gray-400">
                        · {field.count} record{field.count === 1 ? "" : "s"}
                      </span>
                    </div>
                    {field.rules.map((rule) => (
                      <button
                        key={rule.error}
                        type="button"
                        className={`${dropdownItem} text-left`}
                        title="Show only these records"
                        onClick={() =>
                          setIssueFilter({
                            label: `${field.name}: ${rule.error}`,
                            ids: rule.entryIds,
                          })
                        }
                      >
                        <span className="text-gray-400">{rule.count}×</span> {rule.error}
                      </button>
                    ))}
                  </div>
                ))}
                {issues.data?.exact === false && (
                  <div className="border-t border-gray-100 px-2 py-1 text-xs text-gray-400 dark:border-gray-800">
                    Counted in the first {issues.data.scanned.toLocaleString()} records — there may
                    be more.
                  </div>
                )}
              </div>
            </Dropdown>
          )}
          {issueFilter && (
            <button
              type="button"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
              title="Stop showing only the records with this issue"
              onClick={() => setIssueFilter(null)}
            >
              ⚠ {issueFilter.label} ✕
            </button>
          )}

          {/* Utilities — icon-only with tooltips (lean, per "more icons"). */}
          <span className="ml-auto flex items-center gap-1.5">
            {/* B35 — the 🌐 switcher, shown only when it would do something: at
              least one instant-storing field that is neither pinned to a zone
              of its own (a pin overrides the switcher by design) nor opted out
              with legacy's `hideTZ`. */}
            {fields.some(
              (field) =>
                (field.kind === "datetime" || field.kind === "startend") &&
                field.config?.hideTZ !== true &&
                typeof field.config?.zone !== "string",
            ) && (
              <ZoneSwitcher
                zone={displayZone}
                onChange={(zone) => {
                  setZoneTouched(true);
                  setDisplayZone(zone);
                }}
                onRemember={(zone) => rememberZone.mutate(zone)}
                remembered={rememberedZone}
              />
            )}
            {ViewConfigEditor && (
              <ViewConfigEditor config={viewConfig} onChange={setViewConfig} fields={fields} />
            )}
            {onEditSchema && (
              <button
                className="inline-flex h-8 items-center rounded-lg border px-2.5 text-base text-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800"
                type="button"
                title="Fields, settings & access rights"
                onClick={onEditSchema}
              >
                🛠
              </button>
            )}
            <button
              className={`inline-flex h-8 items-center rounded-lg border px-2.5 text-base ${statsOpen ? "bg-gray-800 text-white" : "text-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800"}`}
              type="button"
              title="Statistics panels"
              onClick={() => setStatsOpen((previous) => !previous)}
            >
              Σ
            </button>
            <Dropdown label={<span title="Import / export data">⇅</span>} align="right">
              {!noExportBtn &&
                (exporters.data ?? [{ kind: "csv", label: "CSV", app: false }]).map((exporter) => (
                  <a
                    key={exporter.kind}
                    className={dropdownItem}
                    href={api.exportUrl(workspaceId, appId, table.id, exporter.kind)}
                    download
                  >
                    ⬇ Export {exporter.label}
                  </a>
                ))}
              {!noImportBtn &&
                clientRegistry.listImporters().map((importer) => (
                  <button
                    key={importer.kind}
                    className={dropdownItem}
                    type="button"
                    onClick={() =>
                      setImportingKind((previous) =>
                        previous === importer.kind ? null : importer.kind,
                      )
                    }
                  >
                    ⬆ Import {importer.label}
                  </button>
                ))}
              {fields.some((field) => field.kind === "calculation") && (
                <button
                  className={dropdownItem}
                  type="button"
                  disabled={recalculate.isPending}
                  title="Re-evaluate all computed fields of this data type"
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

        {/* Recursive AND/OR filter builder (legacy nested dataFilter). */}
        {filterOpen && (
          <div className="mb-3 rounded-lg border bg-gray-50/60 p-3 dark:bg-gray-900/40">
            <FilterGroupBuilder
              fields={fields}
              group={filterTree}
              operatorsFor={operatorsFor}
              onChange={(next) => {
                setFilterTree(next);
                setActivePerspectiveId(null);
              }}
            />
          </div>
        )}

        {shareUrl && (
          <p className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border bg-green-50 px-3 py-2 text-sm">
            Public link:{" "}
            <a className="text-blue-600 underline" href={shareUrl} target="_blank" rel="noreferrer">
              {shareUrl}
            </a>
            <button
              className="text-gray-500 hover:underline"
              type="button"
              onClick={() => void navigator.clipboard?.writeText(shareUrl)}
            >
              Copy
            </button>
            <EmbedSnippet url={shareUrl} title="Shared view" />
            <button
              className="text-red-500 hover:underline"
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
          <div className="mb-3 rounded-lg border bg-gray-50/50 p-3">
            {statsRows.scoped && (
              <p className="mb-2 flex items-center gap-2 text-xs text-gray-500">
                <span>
                  Describing the {statsRows.rows.length} selected record
                  {statsRows.rows.length === 1 ? "" : "s"}
                  {/* The selection can name records this page never loaded
                      (select-all-matching), and those cannot be counted from
                      here. Say so rather than present a smaller number as the
                      whole answer. */}
                  {statsRows.rows.length < selected.length &&
                    ` of ${selected.length} — the rest are on other pages`}
                  .
                </span>
                <button
                  type="button"
                  className="text-blue-600 hover:underline"
                  onClick={() => setSelected([])}
                >
                  Describe all
                </button>
              </p>
            )}
            <div className="flex flex-wrap gap-4" data-testid="stats-panel">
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
                      values={statsRows.rows
                        .map((entry) => entry.data[field.id])
                        .filter((value) => value !== undefined && value !== null)}
                      total={statsRows.rows.length}
                      config={field.config}
                    />
                  </div>
                ))}
              {fields.every((field) => !clientRegistry.getFieldType(field.kind)?.Stats) && (
                <p className="text-sm text-gray-400">
                  No fields with statistics on this data type.
                </p>
              )}
            </div>
          </div>
        )}

        {importingKind && (
          <ImportPanel
            workspaceId={workspaceId}
            appId={appId}
            table={table}
            fields={fields}
            kind={importingKind}
            onDone={() => {
              setImportingKind(null);
              void queryClient.invalidateQueries({
                queryKey: ["entries", workspaceId, appId, table.id],
              });
            }}
          />
        )}

        {viewKind === "table" ? (
          <EntriesTable
            // Re-mount when a perspective is applied so the saved view state
            // (sort / columns / group / page size) re-seeds the table.
            key={activePerspectiveId ?? "none"}
            workspaceId={workspaceId}
            appId={appId}
            table={table}
            fields={fields}
            filterTree={filterTree}
            issueIds={issueFilter?.ids}
            onEditSchema={onEditSchema}
            initialView={initialTableView}
            onViewChange={(view) => {
              tableViewRef.current = view;
            }}
            selected={selected}
            onSelectedChange={setSelected}
          />
        ) : (
          <>
            {/* The table renders its own (it owns filter-to-selection, which
              only a table can do). Here the same selection gets the same
              actions minus that one — otherwise ticking a card would be a tick
              with nowhere to go. */}
            {!noBulk && selected.length > 0 && (
              <BulkBar
                workspaceId={workspaceId}
                appId={appId}
                tableId={table.id}
                fields={fields}
                selected={selected}
                rows={(entries.data ?? []).filter((entry) => selected.includes(entry.id))}
                onDone={() => setSelected([])}
                inputContext={buildInputContext(workspaceId, appId)}
              />
            )}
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
                  <FieldCellRenderer
                    field={field as TypeNode}
                    value={value}
                    context={cellContext}
                  />
                )}
                onEdit={(entryId) => {
                  updateEntry.reset();
                  setEditingId(entryId);
                  setAdding(false);
                }}
                // B32 direct manipulation (kanban drag): writes the field
                // without routing through the form — so it must NOT reuse
                // `updateEntry`, whose success closes the open editor.
                onPatch={(entryId, data) => patchEntry.mutate({ entryId, data })}
                onDelete={(entryId) => deleteEntry.mutate(entryId)}
                selected={selected}
                // B15 `noBulk` hides the table's checkbox column; a view that
                // drew a tick regardless would offer a selection with no bulk
                // bar to spend it on. Withholding the callback is how a view
                // is told not to render the affordance at all.
                onToggleSelect={
                  noBulk
                    ? undefined
                    : (entryId, on) =>
                        setSelected((previous) => toggleSelected(previous, entryId, on))
                }
              />
            )}
          </>
        )}
      </div>
    </DisplayZoneProvider>
  );
}
