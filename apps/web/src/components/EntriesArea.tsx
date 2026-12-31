import { useAppsOrigin } from "../appsOrigin";
import { invalidateSoon } from "../invalidateSoon";
import { fieldsForView } from "../shownFields";
import {
  type CompareParams,
  DisplayZoneProvider,
  type FieldCellContext,
  isViewEligible,
  localZone,
  type MatrixParams,
  ZoneSwitcher,
} from "@simitless/plugin-sdk/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  api,
  type EntryFilter,
  externalViewKind,
  type FilterTree,
  isExternalViewKind,
  inZone,
  isFilterGroup,
  type TypeNode,
} from "../api";
import { CapturesPanel } from "../capture/CapturesPanel";
import { useCaptureApi } from "../capture/context";
import { useT } from "../i18n";
import { useOnlineStatus } from "../useOnlineStatus";
import { useStepUpGate } from "./StepUpGate";
import { usePlacePresence } from "../usePlacePresence";
import { buildCellContext, buildInputContext } from "../fieldContext";
import { clientRegistry } from "../plugins";
import { statsScope, toggleSelected } from "../selection";
import BulkBar from "./BulkBar";
import Dropdown, { dropdownItem } from "./Dropdown";
import EmbedSnippet from "./EmbedSnippet";
import EntriesTable, { type TableViewState } from "./EntriesTable";
import { ExternalViewFrame } from "./ExternalViewFrame";
import PresenceStack from "./PresenceStack";
import FilterGroupBuilder, { countConditions, EMPTY_TREE } from "./FilterBuilder";
import { clearListAddress } from "../listAddress";
import EntryFormPanel from "./EntryFormPanel";
import NewEntryForm from "./NewEntryForm";
import { useSession } from "../auth-client";
import ImportPanel from "./ImportPanel";

/** As many records as one bulk edit takes (`MAX_BULK` in the server's collab.ts). */
const BULK_SIZE = 500;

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
  pivot: "Σ",
  matrix: "▦",
  compare: "⚖️",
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
  if (!fieldType) return <span className="text-gray-500 dark:text-gray-400">({field.kind})</span>;
  const Cell = fieldType.Cell;
  return <Cell value={value} config={field.config} context={context} />;
}

/** Flatten a single-level all/any group back to the legacy flat filters shape. */
function flattenTree(
  tree: FilterTree,
): { filters: EntryFilter[]; filterMatch: "all" | "any" } | null {
  if (tree.conditions.some((node) => isFilterGroup(node))) return null;
  return { filters: tree.conditions as EntryFilter[], filterMatch: tree.match };
}

/** Visually hidden below `sm`, read out at every width. */
const PHONE_ICON_ONLY = "sr-only sm:not-sr-only";

export default function EntriesArea({
  workspaceId,
  appId,
  table,
  fields,
  subTables = [],
  onEditSchema,
  embedded = false,
  initialPerspectiveId,
  addressed = false,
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
  /**
   * B83 — this table is the screen, so its search, sort, grouping and page
   * live in the address. See `EntriesTable`'s prop of the same name.
   */
  addressed?: boolean;
}) {
  const queryClient = useQueryClient();
  const t = useT();
  // B57 — the prompt in front of the export links in the ⇅ menu.
  const stepUp = useStepUpGate();
  // #12 P2 — presence for this table (the record-level stack lives on the
  // record screen; this one is "who is looking at this data").
  const presence = usePlacePresence(workspaceId, appId, table.id);
  // The workspace's own zone, which a recurring event without a zone of its
  // own repeats on (#394). The breadcrumbs load the same list, so this is
  // normally a cache read.
  const workspaces = useQuery({ queryKey: ["workspaces"], queryFn: api.workspaces });
  const workspaceZone = workspaces.data?.find((workspace) => workspace.id === workspaceId)?.settings
    ?.defaultZone;
  // M43 item 8 — the table opens in the maker's stored default (legacy
  // per-type `as`), and the switcher stays a transient override on top of
  // it, exactly legacy's split: the default is configuration, the switch is
  // a whim. Read once at mount; the component remounts per table.
  const [viewKind, setViewKind] = useState(() => {
    const stored = (table.config as { defaultView?: unknown } | null)?.defaultView;
    return typeof stored === "string" && stored !== "" ? stored : "table";
  });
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
  const [viewEpoch, setViewEpoch] = useState(0);
  /**
   * B99 — is it known yet which view the records are drawn with?
   *
   * The table used to be drawn at once, with no saved view, and drawn again
   * when the saved views arrived and one of them applied. The second was a
   * new table (its key is the view), so whatever had been done to the first
   * went with it: a form opened and typed into as soon as the page appeared
   * closed by itself, a few dozen milliseconds later on a fast connection
   * and however long the saved views took on a slow one. The first drawing
   * was also a request for every record unfiltered, thrown away when the
   * view's filters were known, and a flash of a table in front of what the
   * view was about to make a gallery.
   *
   * So nothing is drawn until the choice is made. It is made when the saved
   * views arrive, or when they cannot be had — the request failed after its
   * retries, or is waiting for a connection. A table with no views is still
   * a table, and offline it is where a record gets captured (B77).
   *
   * Views that turn up after that are listed and not applied. Applying them
   * is the redrawing this exists to stop, and the person is by then looking
   * at something, perhaps typing into it.
   */
  const [viewChosen, setViewChosen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  // Who a "whoever makes the record" default names (NewEntryForm).
  const session = useSession();
  /**
   * B77 — records made with no connection, held on this device until the
   * server takes them. Scoped to the account: a shared phone must not show one
   * inspector's captures to the next.
   */
  const captures = useCaptureApi();
  const online = useOnlineStatus();
  /** What the new-record form should say about a capture, if anything. */
  const [captureNotice, setCaptureNotice] = useState<string | null>(null);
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
  // An area belongs to one table for its whole life: every caller keys it on
  // the table (B100). Until then `AppPage` handed a mounted area the next
  // table, and the ticks were dropped here by hand — the one piece of state
  // anybody had noticed was about the table that had gone.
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
  // The root's key (router.tsx): one cached copy, so remembering a zone here
  // updates the reader's request zone there too.
  const prefs = useQuery({ queryKey: ["me", "prefs"], queryFn: api.mePrefs });
  const rememberedZone = prefs.data?.displayPrefs?.zone ?? null;
  // Adopt it once it arrives, unless the reader has already switched away.
  const [zoneTouched, setZoneTouched] = useState(false);
  useEffect(() => {
    if (!zoneTouched && rememberedZone) setDisplayZone(rememberedZone);
  }, [rememberedZone, zoneTouched]);

  const rememberZone = useMutation({
    mutationFn: (zone: string | null) => api.setMePrefs({ displayPrefs: { zone } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["me", "prefs"] }),
  });

  /**
   * The switcher moves the *question*, not just the rendering.
   *
   * A filter for "the 4th" is answered against day boundaries in the zone the
   * request declares, so switching to Tokyo has to re-ask: otherwise the
   * column renders Tokyo times while the rows in it were selected by Paris's
   * midnight, which is a worse answer than either zone alone would give.
   *
   * So this view's reads go out `inZone(displayZone, …)` and carry the zone in
   * their query keys, and a switch is a new question that asks itself. It used
   * to write a zone every later request in the tab carried, and nothing put it
   * back (#398). Writes are not in it: a record made or imported from a table
   * read in Tokyo is still made by somebody in their own zone, and its
   * "today" and wall clocks are theirs.
   */

  const views = clientRegistry.listViews();
  const activeView = clientRegistry.getView(viewKind);
  /**
   * M43 item 8 (legacy `eligibleDisplayAs`) — offer only the views this
   * table's children can feed: a calendar with no date field is an empty
   * grid, and offering it teaches people the picker lies. Gating the MENU,
   * not the render: a perspective may name an ineligible kind (its field
   * was deleted after saving), and that must still open rather than crash —
   * same posture as legacy, which filtered the dropdown and nothing else.
   */
  const eligibilityChildren = [...fields, ...subTables];
  const eligibleViews = views.filter((view) => isViewEligible(view, eligibilityChildren));

  // B42 — runtime-installed plugins add view kinds beside the built-ins. The
  // kinds are namespaced (`ext:<manifest>:<view>`), so a stored perspective
  // survives a reinstall and an uninstall breaks only its own views.
  const installedPlugins = useQuery({
    queryKey: ["workspace-plugins", workspaceId],
    queryFn: () => api.workspacePlugins(workspaceId),
  });
  const externalViews = (installedPlugins.data?.plugins ?? []).flatMap((plugin) =>
    (plugin.manifest.views ?? []).map((view) => ({
      kind: externalViewKind(plugin.manifest.name, view.kind),
      name: view.name,
      url: view.url,
      // P2 — the write capability comes from the INSTALLED snapshot, which
      // is what the admin reviewed. Reading it from the manifest the page
      // claims to ship would let an author grant themselves the power by
      // editing a file on their own server after the install.
      write: view.write === true,
    })),
  );
  const activeExternalView = externalViews.find((view) => view.kind === viewKind);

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
      displayZone,
    ],
    queryFn: () =>
      inZone(displayZone, () =>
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
      ),
    enabled: viewChosen && (viewKind !== "table" || statsOpen),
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

  // B156 — a shared view is handed out on the workspace's host on the apps
  // domain, where there is one.
  const appsOrigin = useAppsOrigin(workspaceId);
  const share = useMutation({
    mutationFn: (perspectiveId: string) => api.sharePerspective(workspaceId, appId, perspectiveId),
    onSuccess: ({ token }, perspectiveId) => {
      setActivePerspectiveId(perspectiveId);
      setShareUrl(`${appsOrigin ?? location.origin}/p/${token}`);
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
    if (appliedDefault.current) return;
    const unavailable = perspectives.isError || perspectives.isPaused;
    if (!perspectives.data && !unavailable) return;
    appliedDefault.current = true;
    // In the same pass as the perspective's own state, so the first drawing
    // is already the chosen view.
    setViewChosen(true);
    if (!perspectives.data) return;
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
    // B100 — a view in the address that is not this table's, and nothing to
    // put in its place: it comes out, so that the address does not name a
    // view the screen is not showing. Only where the table is the screen;
    // on the app's front page the address may name a sibling table's view.
    else if (addressed && linked) {
      const url = new URL(window.location.href);
      url.searchParams.delete("ppv");
      window.history.replaceState(null, "", url);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once when loaded
  }, [perspectives.data, perspectives.isError, perspectives.isPaused]);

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
          title={t("data.perspectiveLoad")}
          onClick={() => {
            // Choosing a view is asking for *that* view. A sort or a search
            // left in the address would be laid over it, and the reader
            // would be looking at something that is not what they picked.
            setViewEpoch((epoch) => epoch + 1);
            if (addressed) {
              window.history.replaceState(
                window.history.state,
                "",
                window.location.pathname +
                  clearListAddress(window.location.search) +
                  window.location.hash,
              );
            }
            applyPerspective(perspective.id);
          }}
        >
          {perspective.name}
        </button>
      )}
      {/* Action buttons stopPropagation so the menu stays open for more edits;
          only loading (above) closes it. */}
      <button
        type="button"
        className="px-1 text-gray-500 dark:text-gray-400 hover:text-amber-500"
        title={
          perspective.isDefault ? t("data.perspectiveDefault") : t("data.perspectiveMakeDefault")
        }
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
            className="px-1 text-gray-500 dark:text-gray-400 hover:text-emerald-600"
            title={t("data.perspectiveSaveInto")}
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
            className={`px-1 ${perspective.isShared ? "text-emerald-600" : "text-gray-500 dark:text-gray-400 hover:text-emerald-600"}`}
            title={
              perspective.isShared
                ? t("data.perspectiveSharedClickPrivate")
                : t("data.perspectiveShare")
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
            className="px-1 text-gray-500 dark:text-gray-400 hover:text-blue-500"
            title={t("data.perspectivePublicLink")}
            onClick={(event) => {
              event.stopPropagation();
              share.mutate(perspective.id);
            }}
          >
            🔗
          </button>
          <button
            type="button"
            className="px-1 text-gray-500 dark:text-gray-400 hover:text-red-600 dark:text-red-400"
            title={t("data.perspectiveDelete")}
            onClick={(event) => {
              event.stopPropagation();
              if (window.confirm(t("data.perspectiveDeleteConfirm", { name: perspective.name })))
                deletePerspective.mutate(perspective.id);
            }}
          >
            🗑
          </button>
        </>
      )}
    </div>
  );

  // The pivot view's query. The live filter bar rides along, so a report
  // over "this quarter, region = EU" means exactly what the table shows.
  //
  // A stable function, made again only when the table, the filter or the zone
  // changes (#410): its identity is the host's half of the pivot's question,
  // and the pivot asks again exactly when it changes. Built inline, it was a
  // new function on every render, and the pivot sent a GROUP BY over the
  // whole table for every presence update or toolbar click.
  const aggregate = useCallback(
    (params: {
      groupBy: { fieldId: string; bucket?: "day" | "month" | "year" }[];
      measures: { fieldId: string; fn: "sum" | "avg" | "min" | "max" }[];
    }) =>
      // Day buckets are read in the zone the view is read in (B35 P3).
      inZone(displayZone, () =>
        api.aggregateEntries(
          workspaceId,
          appId,
          table.id,
          params.groupBy,
          params.measures,
          filterTree,
        ),
      ),
    [workspaceId, appId, table.id, filterTree, displayZone],
  );

  // B169 — a map's dots, stable for the reason `aggregate` is. The filter is
  // about this table's fields, so another table's layer is not narrowed by it.
  const places = useCallback(
    (query: { typeId: string; fieldId: string; colorFieldId?: string }) =>
      inZone(displayZone, () =>
        api.places(workspaceId, appId, query, query.typeId === table.id ? filterTree : undefined),
      ),
    [workspaceId, appId, table.id, filterTree, displayZone],
  );
  const matrix = useCallback(
    (query: MatrixParams) =>
      inZone(displayZone, () => api.matrix(workspaceId, appId, table.id, query, filterTree)),
    [workspaceId, appId, table.id, filterTree, displayZone],
  );
  const compare = useCallback(
    (query: CompareParams) =>
      inZone(displayZone, () => api.compare(workspaceId, appId, table.id, query, filterTree)),
    [workspaceId, appId, table.id, filterTree, displayZone],
  );
  const tree = useQuery({
    queryKey: ["types", workspaceId, appId],
    queryFn: () => api.types(workspaceId, appId),
  });
  const viewTables = useMemo(
    () =>
      (tree.data ?? [])
        .filter((node) => node.kind === "object")
        .map((node) => ({
          id: node.id,
          name: node.name,
          fields: (tree.data ?? []).filter(
            (field) => field.parentId === node.id && field.kind !== "object",
          ),
        })),
    [tree.data],
  );
  const mapServices = useQuery({
    queryKey: ["map-services"],
    queryFn: api.mapServices,
    staleTime: Number.POSITIVE_INFINITY,
    enabled: viewKind === "map",
  });

  const rereadTable = () =>
    queryClient.invalidateQueries({ queryKey: ["entries", workspaceId, appId, table.id] });

  const viewContext = {
    typeId: table.id,
    typeName: table.name,
    tables: viewTables,
    places,
    changed: resolved.dataUpdatedAt,
    matrix,
    compare,
    // Not `createEntry`, whose success closes the form somebody may have open.
    create: async (data: Record<string, unknown>) => {
      const { id } = await api.createEntry(workspaceId, appId, { typeId: table.id, data });
      await rereadTable();
      return { id };
    },
    patch: async (entryId: string, data: Record<string, unknown>, typeId = table.id) => {
      if (typeId === table.id) {
        await patchEntry.mutateAsync({ entryId, data });
        return;
      }
      await api.updateEntry(workspaceId, appId, typeId, entryId, data);
      void queryClient.invalidateQueries({ queryKey: ["entries", workspaceId, appId, typeId] });
    },
    patchMany: async (entryIds: string[], data: Record<string, unknown>) => {
      let refused: string | undefined;
      // The route takes a selection at a time.
      for (let at = 0; at < entryIds.length; at += BULK_SIZE) {
        const batch = entryIds.slice(at, at + BULK_SIZE);
        const { failed, errors } = await api.bulkUpdate(workspaceId, appId, table.id, batch, data);
        if (failed > 0) refused ??= errors[0]?.messages.join("; ") ?? "some were refused";
      }
      await rereadTable();
      if (refused) throw new Error(refused);
    },
    road: mapServices.data?.roads
      ? (from: { lat: number; lng: number }, to: { lat: number; lng: number }) =>
          api.road(workspaceId, appId, from, to)
      : undefined,
    entryLink: (typeId: string, entryId: string) =>
      `/w/${workspaceId}/a/${appId}/t/${typeId}/e/${entryId}`,
    // B15 `displc`: the TABLE's config, distinct from the perspective's, which
    // arrives separately as `config`. A view needs both — what is true of these
    // records, and how this saved view draws them.
    typeConfig: (table.config ?? {}) as Record<string, unknown>,
    subTables: subTables.map((subTable) => ({ id: subTable.id, name: subTable.name })),
    listChildren: (typeId: string, parentEntryId: string) =>
      inZone(displayZone, () =>
        api.entries(workspaceId, appId, typeId, undefined, undefined, parentEntryId),
      ),
    members: (members.data ?? []).map((member) => ({
      id: member.userId,
      label: member.name || member.email,
    })),
    aggregate,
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
    <DisplayZoneProvider zone={displayZone} workspaceZone={workspaceZone}>
      <div>
        {/* Unified toolbar (legacy searchedData bar): one icon-led row — display
          type · perspective · filters · utilities · new-entry. The data is the
          star; controls stay compact icons with tooltips. */}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {/* #12 P2 — who else is on this table, before anybody starts
            typing. Leads the toolbar because it is about the people, not
            about the controls. */}
          <PresenceStack workspaceId={workspaceId} userIds={presence.others} />
          {/* Display type — icon picker (legacy per-view glyphs). B15's
            noViewSwitch just hides the picker; the view itself doesn't reset. */}
          {!noViewSwitch && (
            <Dropdown
              label={
                <span className="inline-flex items-center gap-1.5" title={t("data.displayAs")}>
                  <span className="text-base leading-none">{viewIcon(viewKind)}</span>
                  {/* Below `sm` the three buttons of this row say what they
                      are with their icon alone while they are at their
                      default — "Table", "Perspective", "Filter" spelled out
                      is what pushed the row onto a second line of a phone.
                      Still read out (`sr-only`), and shown in full the moment
                      one of them holds a choice worth naming. */}
                  <span className={viewKind === "table" ? PHONE_ICON_ONLY : undefined}>
                    {viewKind === "table"
                      ? t("data.viewTable")
                      : (activeView?.name ?? activeExternalView?.name ?? viewKind)}
                  </span>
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
                  <span className="w-5 text-center text-base">{viewIcon("table")}</span>{" "}
                  {t("data.viewTable")}
                </button>
                {eligibleViews.map((view) => (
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
                {externalViews.map((view) => (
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
                    <span className="w-5 text-center text-base">🧩</span> {view.name}
                  </button>
                ))}
              </div>
            </Dropdown>
          )}

          {/* Perspectives — saved filter/sort/view combos (legacy telescope). */}
          <Dropdown
            label={
              <span className="inline-flex items-center gap-1.5" title={t("data.perspectiveMenu")}>
                🔭
                <span className={activePerspectiveId ? undefined : PHONE_ICON_ONLY}>
                  {activePerspectiveId
                    ? (allPerspectives.find((candidate) => candidate.id === activePerspectiveId)
                        ?.name ?? t("data.perspectiveLabel"))
                    : t("data.perspectiveLabel")}
                </span>
              </span>
            }
          >
            <div className="min-w-64">
              <div className="px-2 py-1 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {t("data.perspectivesYours")}
              </div>
              {myPerspectives.length === 0 && (
                <div className="px-2 py-1 text-sm text-gray-500 dark:text-gray-400">
                  {t("data.perspectivesNoneYet")}
                </div>
              )}
              {myPerspectives.map(perspectiveRow)}
              {sharedPerspectives.length > 0 && (
                <>
                  <hr className="my-1 border-gray-100 dark:border-gray-800" />
                  <div className="px-2 py-1 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    {t("data.perspectivesShared")}
                  </div>
                  {sharedPerspectives.map(perspectiveRow)}
                </>
              )}
              <hr className="my-1 border-gray-100 dark:border-gray-800" />
              <button
                type="button"
                className={dropdownItem}
                onClick={() => {
                  const name = window.prompt(
                    t("data.perspectiveNamePrompt"),
                    `${table.name} ${viewKind}`,
                  );
                  if (name?.trim()) savePerspective.mutate(name.trim());
                }}
              >
                💾 {t("data.perspectiveSaveCurrent")}
              </button>
              <button
                type="button"
                className={dropdownItem}
                onClick={() => {
                  setFilterTree(EMPTY_TREE);
                  setActivePerspectiveId(null);
                }}
              >
                ↺ {t("data.clearFilters")}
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
            title={t("data.filterMenu")}
            onClick={() => setFilterOpen((previous) => !previous)}
          >
            🔎 <span className={PHONE_ICON_ONLY}>{t("data.filter")}</span>
            {filterCount > 0 ? ` · ${filterCount}` : ""}
          </button>
          {filterCount > 0 && (
            <button
              type="button"
              className="text-sm text-gray-500 dark:text-gray-400 hover:text-red-600 dark:text-red-400"
              title={t("data.filterClear")}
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
                  title={t("data.issuesTitle")}
                >
                  ⚠ {issues.data?.records}
                  {issues.data?.exact === false ? "+" : ""}
                </span>
              }
            >
              <div className="min-w-72 max-w-96">
                <div className="px-2 py-1 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  {t("data.issuesHeading")}
                </div>
                {issues.data?.fields.map((field) => (
                  <div key={field.fieldId} className="px-2 py-1">
                    <div className="text-sm font-medium">
                      {field.name}{" "}
                      <span className="text-xs font-normal text-gray-500 dark:text-gray-400">
                        · {t("data.issuesRecordCount", { count: String(field.count) })}
                      </span>
                    </div>
                    {field.rules.map((rule) => (
                      <button
                        key={rule.error}
                        type="button"
                        className={`${dropdownItem} text-left`}
                        title={t("data.issuesOnly")}
                        onClick={() =>
                          setIssueFilter({
                            label: `${field.name}: ${rule.error}`,
                            ids: rule.entryIds,
                          })
                        }
                      >
                        <span className="text-gray-500 dark:text-gray-400">{rule.count}×</span>{" "}
                        {rule.error}
                      </button>
                    ))}
                  </div>
                ))}
                {issues.data?.exact === false && (
                  <div className="border-t border-gray-100 px-2 py-1 text-xs text-gray-500 dark:text-gray-400 dark:border-gray-800">
                    {t("data.issuesPartial", { scanned: issues.data.scanned.toLocaleString() })}
                  </div>
                )}
              </div>
            </Dropdown>
          )}
          {issueFilter && (
            <button
              type="button"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
              title={t("data.issuesStopOnly")}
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
              <ViewConfigEditor
                config={viewConfig}
                onChange={setViewConfig}
                fields={fields}
                tables={viewTables}
              />
            )}
            {onEditSchema && (
              <button
                className="inline-flex h-8 items-center rounded-lg border px-2.5 text-base text-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800"
                type="button"
                title={t("data.fieldsSettings")}
                onClick={onEditSchema}
              >
                🛠
              </button>
            )}
            <button
              className={`inline-flex h-8 items-center rounded-lg border px-2.5 text-base ${statsOpen ? "bg-gray-800 text-white" : "text-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800"}`}
              type="button"
              title={t("data.statsPanels")}
              onClick={() => setStatsOpen((previous) => !previous)}
            >
              Σ
            </button>
            <Dropdown label={<span title={t("data.importExport")}>⇅</span>} align="right">
              {!noExportBtn &&
                (exporters.data ?? [{ kind: "csv", label: "CSV", app: false }]).map((exporter) => (
                  <a
                    key={exporter.kind}
                    className={dropdownItem}
                    href={api.exportUrl(workspaceId, appId, table.id, exporter.kind)}
                    // B57: a whole table in one file goes through the gate.
                    onClick={(event) =>
                      stepUp.guard(
                        event,
                        api.exportUrl(workspaceId, appId, table.id, exporter.kind),
                      )
                    }
                    data-testid={`export-${exporter.kind}`}
                    download
                  >
                    ⬇ {t("data.exportAs", { label: exporter.label })}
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
                    ⬆ {t("data.importFrom", { label: importer.label })}
                  </button>
                ))}
              {fields.some((field) => field.kind === "calculation") && (
                <button
                  className={dropdownItem}
                  type="button"
                  disabled={recalculate.isPending}
                  title={t("data.recalculate")}
                  onClick={() => recalculate.mutate()}
                >
                  {recalculate.isPending
                    ? `↻ ${t("data.recalculating")}`
                    : recalculate.data
                      ? `↻ ${t("data.recalculateProgress", {
                          updated: String(recalculate.data.updated),
                          scanned: String(recalculate.data.scanned),
                        })}`
                      : `↻ ${t("data.recalculateAction")}`}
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
              {t("data.newEntry")}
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
            {t("data.publicLink")}{" "}
            <a className="text-blue-600 underline" href={shareUrl} target="_blank" rel="noreferrer">
              {shareUrl}
            </a>
            <button
              className="text-gray-500 hover:underline"
              type="button"
              onClick={() => void navigator.clipboard?.writeText(shareUrl)}
            >
              {t("data.copy")}
            </button>
            <EmbedSnippet url={shareUrl} title={t("data.sharedView")} />
            <button
              className="text-red-600 dark:text-red-400 hover:underline"
              type="button"
              onClick={() => {
                void api.revokePerspectiveShare(workspaceId, appId, activePerspectiveId!);
                setShareUrl(null);
              }}
            >
              {t("data.revoke")}
            </button>
          </p>
        )}

        {statsOpen && (
          <div className="mb-3 rounded-lg border bg-gray-50/50 p-3">
            {statsRows.scoped && (
              <p className="mb-2 flex items-center gap-2 text-xs text-gray-500">
                <span>
                  {/* The selection can name records this page never loaded
                      (select-all-matching), and those cannot be counted from
                      here. Say so rather than present a smaller number as the
                      whole answer. Three whole sentences rather than one built
                      from fragments: the count sits in a different place in
                      several of the twelve locales, and a concatenation can
                      only ever be right in English. */}
                  {statsRows.rows.length < selected.length
                    ? t("data.statsDescribingPartial", {
                        count: String(statsRows.rows.length),
                        total: String(selected.length),
                      })
                    : statsRows.rows.length === 1
                      ? t("data.statsDescribingOne")
                      : t("data.statsDescribingMany", { count: String(statsRows.rows.length) })}
                </span>
                <button
                  type="button"
                  className="text-blue-600 hover:underline"
                  onClick={() => setSelected([])}
                >
                  {t("data.statsDescribeAll")}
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
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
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
                <p className="text-sm text-gray-500 dark:text-gray-400">{t("data.statsNone")}</p>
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

        {captures && (
          <CapturesPanel
            captures={captures.captures}
            queued={captures.queued}
            held={captures.held}
            onRetry={(id) => void captures.retry(id)}
            onDiscard={(id) => void captures.discard(id)}
          />
        )}

        {!viewChosen ? (
          <p className="text-sm text-gray-500 dark:text-gray-400">{t("shell.loading")}</p>
        ) : viewKind === "table" ? (
          <EntriesTable
            // Re-mount when a perspective is applied so the saved view state
            // (sort / columns / group / page size) re-seeds the table. The
            // epoch covers picking the perspective that is *already* active,
            // which is how somebody says "back to this view as it was saved".
            key={`${activePerspectiveId ?? "none"}:${viewEpoch}`}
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
            addressed={addressed}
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
                inputContext={buildInputContext(workspaceId, appId, table.id)}
              />
            )}
            {adding && (
              <NewEntryForm
                userId={session.data?.user?.id ?? null}
                context={buildInputContext(workspaceId, appId, table.id)}
                fields={fields}
                pending={createEntry.isPending}
                paused={createEntry.isPaused}
                error={createEntry.error}
                notice={captureNotice}
                /**
                 * B77 — with no connection this is a *capture*, not a save.
                 * Nothing is validated here and nothing is promised: the form
                 * closes, the record joins the queue above, and the server
                 * decides when it can be reached.
                 *
                 * Only creation. Editing an existing record offline would have
                 * to send a whole object, and the per-field merge that lets two
                 * people edit different fields of one record (B44) is exactly
                 * what a whole-object write undoes — so an edit still needs a
                 * connection, and says so through B68's held-write message.
                 */
                onSave={(data) => {
                  if (online) {
                    createEntry.mutate(data);
                    return;
                  }
                  if (!captures?.available) {
                    setCaptureNotice(t("capture.unavailable"));
                    return;
                  }
                  void captures
                    .capture({ workspaceId, appId, typeId: table.id, data })
                    .then(() => {
                      setCaptureNotice(t("capture.taken"));
                      setAdding(false);
                    })
                    .catch(() => setCaptureNotice(t("capture.unavailable")));
                }}
                onCancel={() => setAdding(false)}
              />
            )}
            {editingEntry && (
              <EntryFormPanel
                context={buildInputContext(workspaceId, appId, table.id)}
                key={editingEntry.id}
                fields={fields}
                initial={editingEntry.data}
                pending={updateEntry.isPending}
                paused={updateEntry.isPaused}
                error={updateEntry.error}
                onSave={(data) => updateEntry.mutate({ entryId: editingEntry.id, data })}
                // B82 P2 — the same record edited from a card, a kanban column
                // or a calendar day behaves as it does on its own page: it
                // saves as it is edited, sends only the fields touched, and
                // claims the field somebody is in. Until this, the form here
                // sent the *whole* record on Save — the one edit path left
                // where a colleague's change to another field was silently
                // put back to what this form had opened with (B44), because
                // it was the one caller that never passed a `lockScope`.
                onAutosave={async (data) => {
                  await api.updateEntry(workspaceId, appId, table.id, editingEntry.id, data);
                  // With the server's announcement of it, not before it.
                  invalidateSoon(queryClient, ["entries", workspaceId, appId, table.id]);
                }}
                lockScope={{ workspaceId, appId, typeId: table.id, entryId: editingEntry.id }}
                onCancel={() => setEditingId(null)}
              />
            )}
            {ViewComponent && (
              <ViewComponent
                entries={entries.data ?? []}
                // B108 — not the helper fields, unless this view was pointed
                // at one (shownFields.ts). The view's own editor above still
                // gets every field, so a maker can point it at one.
                fields={fieldsForView(fields, viewConfig)}
                config={viewConfig}
                context={viewContext}
                renderCell={(field, value, names) => (
                  <FieldCellRenderer
                    field={field as TypeNode}
                    value={value}
                    context={names ? buildCellContext(names.refs, names.users) : cellContext}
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
            {!ViewComponent && activeExternalView && (
              <ExternalViewFrame
                url={activeExternalView.url}
                name={activeExternalView.name}
                entries={entries.data ?? []}
                fields={fieldsForView(fields, viewConfig)}
                config={viewConfig}
                canWrite={activeExternalView.write}
                // The same call the built-in views' own gestures make, so a
                // plugin's write is indistinguishable from a kanban drag by
                // the time it reaches the guards. `mutateAsync` because the
                // frame is waiting on an answer: a refusal has to travel
                // back across the port, not just paint a toast here.
                onPatch={async (entryId, data) => {
                  await patchEntry.mutateAsync({ entryId, data });
                }}
                onCreate={async (data) => {
                  const created = await createEntry.mutateAsync(data);
                  return { id: created.id };
                }}
              />
            )}
            {!ViewComponent && !activeExternalView && isExternalViewKind(viewKind) && (
              <p
                className="text-sm text-gray-500 dark:text-gray-400"
                data-testid="external-view-missing"
              >
                {t("plugins.viewMissing")}
              </p>
            )}
          </>
        )}
      </div>
      {stepUp.dialog}
    </DisplayZoneProvider>
  );
}
