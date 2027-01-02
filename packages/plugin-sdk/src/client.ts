/**
 * Client-side plugin contract (React). Kept in a separate entry point so the
 * server can depend on `@simitless/plugin-sdk` without ever importing React.
 *
 * A field-type addon ships two halves with the same `kind`:
 *  - server half (src/index.ts): validate/deserialize/toText/operators
 *  - client half (src/client.tsx): Input + Cell React components
 */

import type { ComponentType, MouseEvent, ReactNode } from "react";
import { useEffect, useRef } from "react";
import type { FieldConfig, FieldValue } from "./index.js";

/**
 * Ref-based substitute for the `autoFocus` JSX attribute (flagged by
 * lint/a11y/noAutofocus — an unconditional focus jump is disorienting for
 * assistive-tech users when it happens on page load). Every field Input's
 * `autoFocus` here only ever fires on a control that just appeared *because*
 * the user asked for it — clicked a cell into edit mode, opened an "add"
 * row — never on initial page load, which is the one case autofocus is the
 * right call: the input is exactly where focus should land next. A ref +
 * mount-only effect does the same thing (React only ever honoured
 * `autoFocus` on mount too) without tripping the lint rule that can't tell
 * the two situations apart.
 *
 * `enabled` defaults to FALSE, matching native `autoFocus`: an input that was
 * not asked to take focus must not take it. It defaulted to true until
 * 2026-08-13, and since every caller passes the prop straight through, that
 * meant every field Input rendered WITHOUT the prop — the record form, the
 * record detail, the public portal form — focused itself on mount. The last
 * one to mount won, so opening a record put the cursor in its *last* field,
 * which is precisely the page-load focus jump the paragraph above says never
 * happens. It also claimed that field's edit lock: a record merely opened to
 * read showed colleagues a 🔒 on a field nobody was typing in, for the full
 * 30-second TTL, and left `realtime-fanout.spec.ts` intermittently unable to
 * take the lock it was there to fan out.
 */
export function useAutofocusRef<T extends HTMLElement>(enabled = false) {
  const ref = useRef<T>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: mount-only by design (matches native autoFocus, which also never reacts to a later prop change), see above
  useEffect(() => {
    if (enabled) ref.current?.focus();
  }, []);
  return ref;
}

/**
 * B32 — the ❔ that explains a setting. Lives in the SDK rather than in the
 * app because a plugin's field-config editor renders *inside* the schema
 * panel, right beside the app's own settings: help that stopped at the
 * package boundary would leave one half of the same form explaining itself
 * and the other half silent.
 */
export { default as HelpTip } from "./HelpTip.js";
export { default as DayOperandInput } from "./DayOperandInput.js";
export { default as ValueInput } from "./ValueInput.js";
export { type InlineEditor, inlineEditorOf, optionsOf, typedValue } from "./inlineValue.js";
/**
 * B161 — a day a filter names by its distance from today. On both entry
 * points: the server resolves it, the browser offers it.
 */
export { relativeDay, relativeDayOffset, resolveRelativeDay } from "./relativeDay.js";

/**
 * B73 — the deployment's tile server, and the projection a geo cell needs to
 * show one tile without a map library. Re-exported here because a map is drawn
 * by plugins, and this is the surface they have.
 */
export {
  type MapTiles,
  OPENSTREETMAP,
  resetMapTiles,
  setMapTiles,
  tileFor,
  tileUrl,
  useMapTiles,
} from "./mapTiles.js";

/**
 * B35 — the view's display zone, and the precedence that resolves it against
 * a field's pinned zone. See DisplayZone.tsx for why this is a context.
 */
export {
  DisplayZoneProvider,
  TIME_ZONES,
  useDisplayZone,
  useFieldZone,
  useWorkspaceZone,
  ZoneSwitcher,
} from "./DisplayZone.js";
/**
 * B34 — how the reader wants dates written. Travels by context for the same
 * reason the zone does: every surface showing a date renders a field `Cell`,
 * and threading a format through each one separately is how half a table ends
 * up in a different format from the other half.
 */
export {
  DateFormatProvider,
  useDateFormat,
  useFormatDate,
} from "./DateFormatContext.js";
export {
  type DateFormatPreference,
  type DateMonthStyle,
  type DateOrder,
  formatDate,
  isDefaultDateFormat,
} from "./dateFormat.js";
/**
 * M60 P2 — live tables, perspectives and dashboards inside a page's prose.
 * The host renders them; the field plugin only holds the reference, because a
 * field type that imported the app's data screens would invert the dependency
 * the plugin boundary exists to keep. See EmbedContext.tsx — `resolve` is
 * where a stored id stops being trusted.
 */
export {
  EMBED_ID_ATTR,
  EMBED_KIND_ATTR,
  EMBED_TYPE_ATTR,
  EMBED_KINDS,
  type EmbedKind,
  type EmbedTarget,
  embedAttrs,
  isEmbedKind,
  parseEmbedAttrs,
} from "./embed.js";
export {
  type EmbedHost,
  EmbedHostProvider,
  type EmbedOption,
  useEmbedHost,
} from "./EmbedContext.js";
/**
 * B35 — zone conversion, re-exported here so a view or a field's Input can
 * render an instant in the viewer's zone without importing the server entry.
 */
export {
  INSTANT_PATTERN,
  instantToWall,
  isValidZone,
  localZone,
  NAIVE_PATTERN,
  parseStoredInstant,
  sameClock,
  wallToInstant,
  zoneAbbrev,
  zoneOffsetMinutes,
} from "./zone.js";
/**
 * B89 — a default worked out when the record is made ("today", "whoever is
 * creating this"). On both entry points for the reason the zone helpers are:
 * the browser resolves it when a form opens, the server when a create left
 * the field out.
 */
export {
  type DefaultContext,
  dynamicDefaultsOf,
  isDynamicDefault,
  resolveDefault,
} from "./dynamicDefaults.js";
/** Minor-unit money, for a price the commercial seam hands the web. */
export { currencyExponent, formatMoney, fromMinorUnits } from "./money.js";

/** Stored representation of an uploaded file. */
export interface UploadedFile {
  url: string;
  name: string;
  size: number;
  mime: string;
  /** B13: small thumbnail uploaded alongside images — or a captured poster
   * frame for videos (no dimensions known then). Legacy `tn`. */
  thumb?: { url: string; width?: number; height?: number };
  width?: number;
  height?: number;
}

/** A referencable record, as returned by host-app lookups. */
export interface EntryRef {
  id: string;
  label: string;
}

/** Host-app services available to Input components (uploads, lookups, scoping). */
export interface FieldInputContext {
  workspaceId?: string;
  appId?: string;
  uploadFile?: (file: File) => Promise<UploadedFile>;
  /** Search entries of a target table for relation fields. */
  searchEntries?: (targetTypeId: string, query: string) => Promise<EntryRef[]>;
  /** The name of a record already linked, which nobody searched for (B178). */
  resolveRef?: (id: string) => string | undefined;
  /** Workspace members for user fields. */
  listMembers?: () => Promise<EntryRef[]>;
  /** B172 — the app's tables, for a field that reads from another of them. */
  listTables?: () => Promise<ViewTable[]>;
  /** B172 — a table grouped and summed, under the reader's own access. */
  aggregate?: (typeId: string, params: AggregateParams) => Promise<AggregateResult>;
  /** Address → coordinate candidates for geo fields (M26). */
  geocode?: (query: string) => Promise<{ lat: number; lng: number; label: string }[]>;
  /**
   * Real-time collaboration descriptor for this specific field (Mβ). Present
   * only when editing an existing record; rich-text inputs use it to run a
   * shared Yjs document with live multi-user cursors. `room` is opaque to the
   * plugin (the host scopes it per entry × field).
   */
  collab?: {
    room: string;
    /** Base WS URL for the Yjs sync server, e.g. "wss://host/ws/collab". */
    wsUrl: string;
    user: { name: string; color: string };
    /**
     * Connection query params identifying the field being edited
     * (workspaceId/appId/entryId/fieldId). The server authorises the join
     * against these (field write-ACL, type & row access) and derives the doc
     * room from them, so the room string above is never trusted for identity.
     */
    params?: Record<string, string>;
    /**
     * The shared document changed because **somebody else** typed, and this
     * is the field's value now.
     *
     * Distinct from `onChange`, which means "the person at this screen
     * edited the field". A host that treats the two alike saves every
     * participant's copy of one person's sentence (B98). Optional: an input
     * with no `onSynced` to call reports through `onChange`, as before.
     */
    onSynced?: (value: FieldValue | null) => void;
  };
}

/** Host-app resolvers available to Cell components (label lookups). */
export interface FieldCellContext {
  /** Resolve a referenced entry id to its display label. */
  resolveRef?: (id: string) => string | undefined;
  /** Resolve a user id to a display name. */
  resolveUser?: (id: string) => string | undefined;
  /**
   * The value is on its record's own page and not in a row of a list: one that
   * is a table in itself can be drawn whole.
   */
  roomy?: boolean;
}

export interface FieldInputProps {
  value: FieldValue | undefined;
  /** Pass null to clear the field. */
  onChange: (value: FieldValue | null) => void;
  config: FieldConfig;
  autoFocus?: boolean;
  /** Provided by the host app; absent in isolated previews. */
  context?: FieldInputContext;
}

export interface FieldCellProps {
  value: FieldValue | undefined;
  config: FieldConfig;
  /** Provided by the host app; absent in isolated previews. */
  context?: FieldCellContext;
}

export interface FieldConfigEditorProps {
  config: FieldConfig;
  onChange: (config: FieldConfig) => void;
}

/** Statistics panel input: the field's non-null values over the current result set. */
export interface FieldStatsProps {
  values: FieldValue[];
  /** Total entries in the result set (for fill-rate style stats). */
  total: number;
  config: FieldConfig;
}

export interface FieldTypeClientPlugin {
  /** Must match the server half's kind. */
  kind: string;
  /** Editing widget used in entry forms and inline edit. */
  Input: ComponentType<FieldInputProps>;
  /** Read-only renderer used in table cells and detail views. */
  Cell: ComponentType<FieldCellProps>;
  /**
   * Optional editor for the field's config (options list, min/max, currency…)
   * shown in the schema designer when creating a field of this kind.
   * The `required` flag is handled by the designer itself.
   */
  ConfigEditor?: ComponentType<FieldConfigEditorProps>;
  /**
   * Optional statistics panel (legacy statsAble) rendered over the values
   * of the current result set when the user opens the stats strip.
   */
  Stats?: ComponentType<FieldStatsProps>;
}

// ---------------------------------------------------------------------------
// Views — pluggable renderings of a set of entries (legacy display variants:
// cards, kanban, calendar, gallery, …). Structural types keep the SDK free
// of platform dependencies.
// ---------------------------------------------------------------------------

export interface EntryLike {
  id: string;
  data: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  createdBy?: string | null;
  parentId?: string | null;
}

export interface FieldLike {
  id: string;
  kind: string;
  name: string;
  config: FieldConfig;
}

/** Host-app services available to views that need data beyond the page. */
export interface ViewContext {
  /** Nested sub-tables of the current table. */
  subTables?: { id: string; name: string }[];
  /** Fetch child records of an entry for a given sub-table. */
  listChildren?: (typeId: string, parentEntryId: string) => Promise<EntryLike[]>;
  /** Workspace members (id → label), for attribution. */
  members?: EntryRef[];
  /**
   * B32 — renumber a manual-order field across records, atomically and in
   * one request. A view that lets people drag rows into a new order calls
   * this with the ids in their new order; the host assigns 1…N. Doing it
   * per-record from the client would be N requests and a visibly
   * half-applied list if one failed.
   */
  reorder?: (fieldId: string, orderedIds: string[]) => Promise<void>;
  /**
   * B15 — the **table's** own config, distinct from `ViewProps.config`, which
   * is the perspective's. A view needs both: the perspective says how to draw
   * this particular saved view, the type says what is true of the records
   * whichever view is drawing them (`displayColorField`, `displayFields`).
   */
  typeConfig?: Record<string, unknown>;
  /**
   * Grouped aggregation over the WHOLE table — the query a pivot or a report
   * view asks, answered the size of the groups rather than the rows. The
   * host injects its live filter state, so a view built on this respects the
   * filter bar exactly as the record views do. Sums arrive as decimal
   * strings: they were computed in exact decimal and must not pick up float
   * dust on the way to the screen.
   */
  aggregate?: (params: AggregateParams) => Promise<AggregateResult>;
  /** B169 — the table this view draws. */
  typeId?: string;
  typeName?: string;
  /** B169 — the app's tables this person can see, for a view that draws several. */
  tables?: ViewTable[];
  /**
   * B169 — a table's records as points. All of them (to a cap the answer
   * reports) and not the page a view is handed; for the view's own table, the
   * live filter applies.
   */
  places?: (params: {
    typeId: string;
    fieldId: string;
    colorFieldId?: string;
  }) => Promise<{ places: MapPlace[]; truncated: boolean }>;
  /** B169 — the way by road; absent when this deployment has no router. */
  road?: (from: { lat: number; lng: number }, to: { lat: number; lng: number }) => Promise<MapRoad>;
  /** B169 — the address of a record's own page. */
  entryLink?: (typeId: string, entryId: string) => string;
  /**
   * B170 — a number that moves each time the host reads the table again. A view
   * with a question of its own asks it again then. `entries` does not say so:
   * it is one page, and it is the same page when the record that changed is on
   * another.
   */
  changed?: number;
  /** B170 — the table as a grid of two of its fields; the live filter applies. */
  matrix?: (params: MatrixParams) => Promise<MatrixAnswer>;
  /** B171 — records side by side under the one they answer; the filter applies. */
  compare?: (params: CompareParams) => Promise<CompareAnswer>;
  /** B170 — writes that can be waited for, and that reject with the refusal. */
  create?: (data: Record<string, unknown>) => Promise<{ id: string }>;
  /** The view's own table, or the one named. */
  patch?: (entryId: string, data: Record<string, unknown>, typeId?: string) => Promise<void>;
  patchMany?: (entryIds: string[], data: Record<string, unknown>) => Promise<void>;
}

export interface MatrixParams {
  rowFieldId: string;
  columnFieldId: string;
  valueFieldId: string;
  /** A field of the row's own table, and the value of it to keep. */
  rowsBy?: string;
  rowsIn?: string;
}

/** What the ids of linked records and of people are called. */
export interface ValueNames {
  refs: Record<string, string>;
  users: Record<string, string>;
}

export interface MatrixAnswer {
  names: ValueNames;
  rows: { key: string; label: string }[];
  columns: { key: string; label: string }[];
  cells: {
    id: string;
    row: string;
    column: string;
    value?: unknown;
    /** There, and left out by the filter. */
    hidden?: boolean;
  }[];
  /** What `rowsIn` can be; null without `rowsBy`. */
  groups: { key: string; label: string }[] | null;
  truncated: { rows: boolean; columns: boolean; cells: boolean };
}

export interface CompareParams {
  groupFieldId: string;
  /** The values to return for each record. */
  fieldIds: string[];
  whoFieldId?: string;
  deadlineFieldId?: string;
  choiceFieldId?: string;
  expectedFieldId?: string;
  /** Closed ones as well. */
  all?: boolean;
}

export interface CompareAnswer {
  groups: {
    id: string;
    label: string;
    /** The moment its deadline passes; null for none. */
    closesAt: string | null;
    chosen: unknown;
    expected: unknown[];
  }[];
  records: { id: string; group: string; data: Record<string, unknown>; hidden?: boolean }[];
  names: ValueNames;
  truncated: boolean;
}

export interface ViewTable {
  id: string;
  name: string;
  fields: FieldLike[];
}

export interface MapPlace {
  id: string;
  label: string;
  lat: number;
  lng: number;
  /** The value of the field asked for as `colorFieldId`. */
  color: unknown;
}

export interface MapRoad {
  km: number;
  minutes: number;
  /** `[lat, lng]`, in order. */
  line: [number, number][];
}

export interface AggregateParams {
  groupBy: { fieldId: string; bucket?: "day" | "month" | "year" }[];
  measures: { fieldId: string; fn: "sum" | "avg" | "min" | "max" }[];
}

export interface AggregateResult {
  groups: {
    /** One value per groupBy fieldId; null for records with none. */
    key: Record<string, string | null>;
    count: number;
    /** Keyed `<fieldId>:<fn>`, decimal strings; null when the group had no values. */
    measures: Record<string, string | null>;
  }[];
  /** True when more groups exist than the server returns (cap: 1000). */
  truncated: boolean;
  /**
   * For relation-kind dimensions: target record id → display label, and —
   * when the target table has exactly one self-referential relation (the
   * chart-of-accounts shape) — id → its parent record, ancestors included,
   * which is what a tree rollup climbs.
   */
  refs?: Record<
    string,
    { labels: Record<string, string>; parentOf?: Record<string, string | null> }
  >;
}

export interface ViewProps {
  entries: EntryLike[];
  fields: FieldLike[];
  /** Perspective config: visibleFieldIds, groupByFieldId, dateFieldId, … */
  config: Record<string, unknown>;
  /**
   * Render a value with the field's registered Cell component. Links and people
   * are named from the page of records in `entries`; a view that asked for
   * others passes the names that came with them.
   */
  renderCell: (field: FieldLike, value: unknown, names?: ValueNames) => ReactNode;
  onEdit: (entryId: string) => void;
  onDelete: (entryId: string) => void;
  /**
   * B32 — write specific field values without opening the editor: what
   * direct manipulation needs (dragging a card into a kanban column). Unlike
   * `onEdit`, which hands the record to a form, this IS the edit.
   */
  onPatch?: (entryId: string, data: Record<string, unknown>) => void;
  /**
   * B18 — the records ticked in this table, shared with the table view and the
   * Stats panel rather than owned by whichever view is drawing right now. A
   * view that renders a tick should read this, not keep its own: switching
   * from the table to a gallery and back must not lose the selection, and a
   * bulk action fires against one set, not two.
   *
   * May name records outside `entries` (select-all-matching holds every id in
   * the result set while a view holds a page) — so test membership, never
   * length, to decide whether a rendered record is ticked.
   */
  selected?: string[];
  /**
   * Tick or untick one record. Absent in isolated previews, and absent when
   * the host has bulk actions switched off — a view offering a tick with
   * nothing to do with it is worse than not offering one, so check before
   * rendering the affordance.
   */
  onToggleSelect?: (entryId: string, on: boolean) => void;
  /** Provided by the host app; absent in isolated previews. */
  context?: ViewContext;
}

export interface ViewConfigEditorProps {
  config: Record<string, unknown>;
  onChange: (config: Record<string, unknown>) => void;
  fields: FieldLike[];
  /** B169 — the app's other tables, for a view that can draw them too. */
  tables?: ViewTable[];
}

export interface ViewPlugin {
  /** Unique view kind, e.g. "cards", "kanban", "calendar". */
  kind: string;
  name: string;
  View: ComponentType<ViewProps>;
  /** Optional editor for view-specific config (group-by field, date field…). */
  ConfigEditor?: ComponentType<ViewConfigEditorProps>;
  /**
   * M43 item 8 (legacy `autofields.req`) — what this view needs from the
   * table to be worth offering. Each entry is one required role, fillable
   * by ANY child of the listed kinds: a calendar without a date field is an
   * empty grid, and legacy's switcher simply did not offer it. `"object"`
   * names a sub-table (the tree view renders those). Absent = always
   * eligible, which is most views and the safe default for a third-party
   * package built before this field existed.
   */
  requires?: { kinds: string[] }[];
}

/**
 * Whether a table can feed this view — every required role has at least one
 * child of an accepted kind. `children` is everything under the table:
 * fields AND sub-tables (kind "object"), because a requirement may name
 * either. Pure, so the dropdown, the schema panel's default-view picker and
 * the tests all give the same answer.
 */
export function isViewEligible(
  view: Pick<ViewPlugin, "requires">,
  children: { kind: string }[],
): boolean {
  return (view.requires ?? []).every((role) =>
    children.some((child) => role.kinds.includes(child.kind)),
  );
}

// ---------------------------------------------------------------------------
// App main views — pluggable renderings of an APP's landing screen (legacy
// AppViewsConfig: lists, sun, mobile, data, type, dash, puzzle, tab,
// accordion, buttons). Distinct from ViewPlugin, which renders the records
// of a single table; an AppViewPlugin arranges the whole app (its tables,
// dashboards and navigation) into a home page.
// ---------------------------------------------------------------------------

export interface AppTableSummary {
  id: string;
  name: string;
  icon?: string | null;
}

export interface AppDashboardSummary {
  id: string;
  name: string;
}

/** Host-app services available to an app main view. */
/**
 * What makes a control that goes somewhere a link: spread it onto an `<a>`.
 *
 * `href` is the address a person can read, copy and open in another tab.
 * `onClick` takes a plain click and goes there without loading the page
 * again; a click with a modifier, or any other button, it leaves to the
 * browser, which is what opens the new tab.
 */
export interface PlaceLink {
  href: string;
  onClick: (event: MouseEvent<HTMLAnchorElement>) => void;
}

export interface AppViewContext {
  workspaceId: string;
  appId: string;
  appName: string;
  appIcon?: string | null;
  /** Top-level tables of the app. */
  tables: AppTableSummary[];
  /** Dashboards of the app. */
  dashboards: AppDashboardSummary[];
  /** Navigate to a table's data screen. */
  openTable: (typeId: string) => void;
  openDashboards: () => void;
  openWorkflows: () => void;
  /**
   * B103 — the same three places as links. A front page is navigation, and
   * navigation made of buttons cannot be opened in a new tab, copied or
   * bookmarked; on a phone, where the app's sidebar is folded away, a front
   * page's controls are all the navigation there is.
   *
   * Optional, because a view may be running in a host that predates them: a
   * view that wants links draws an `<a>` when it is given one and falls back
   * to a button calling the function above when it is not.
   */
  tableLink?: (typeId: string) => PlaceLink;
  dashboardsLink?: PlaceLink;
  workflowsLink?: PlaceLink;
  /**
   * How many records of a table this person can see — the number the table's
   * own paginator would show, with the same cap: past it, `exact` is false and
   * `count` is where counting stopped. Rejects when the host cannot say.
   *
   * A function rather than a number on each table, so a view pays only for
   * the tables it draws: the sun view shows three at a time. Optional, like
   * the links above, for a host that predates it (#523).
   */
  countRecords?: (typeId: string) => Promise<{ count: number; exact: boolean }>;
  /**
   * A link that opens the table with its new-record form already open.
   * Absent for a table this person may not add records to, so a view draws
   * the control only when it would work.
   */
  newRecordLink?: (typeId: string) => PlaceLink | undefined;
  /** Render a table's data area inline (data / composite views). */
  renderTable: (typeId: string) => ReactNode;
  /** Render a dashboard inline (dash view). */
  renderDashboard: (dashboardId: string) => ReactNode;
}

export interface AppViewProps {
  /** app.mainView.config: {typeId?: string, dashboardId?: string, panels?: string[] (type ids)} etc. */
  config: Record<string, unknown>;
  context: AppViewContext;
}

export interface AppViewConfigEditorProps {
  config: Record<string, unknown>;
  onChange: (config: Record<string, unknown>) => void;
  tables: AppTableSummary[];
  dashboards: AppDashboardSummary[];
}

export interface AppViewPlugin {
  /** Unique app-view kind, e.g. "lists", "sun", "puzzle". */
  kind: string;
  name: string;
  /** Emoji/glyph shown in the main-view picker. */
  icon?: string;
  View: ComponentType<AppViewProps>;
  /** Optional editor for choosing the embedded type/dashboard/panels. */
  ConfigEditor?: ComponentType<AppViewConfigEditorProps>;
}

// ---------------------------------------------------------------------------
// Dashboard widgets (M44 Phase 2) — a widget renders one tile of a dashboard
// grid. `stat`/`graph` are built-ins; a markdown, iframe or pivot widget is a
// third-party package on the same contract.
//
// Unlike ViewPlugin/AppViewPlugin, a widget fetches its own data rather than
// receiving it as a prop: the host cannot know in advance what a third-party
// kind needs (an aggregation, a URL fetch, nothing at all), so `stats` is a
// capability the widget calls when it wants it, the same shape
// `FieldInputContext.searchEntries` already uses — not a react-query hook,
// so the SDK stays free of that dependency.
// ---------------------------------------------------------------------------

export type WidgetAggregate = "count" | "sum" | "avg" | "min" | "max";

/** One per-widget filter — the entries list's flat {fieldId, op, value} shape. */
export interface WidgetFilter {
  fieldId: string;
  op: string;
  value?: unknown;
}

export interface WidgetStatsRequest {
  typeId: string;
  agg: WidgetAggregate;
  fieldId?: string;
  groupBy?: string;
  /**
   * M40 P2: a second grouping dimension. Rows come back as cells — `{key,
   * key2, value}` — key-ordered on both axes (`sort`/`dir` are ignored: a
   * grid's axes have exactly one honest order), capped at 200 cells by
   * default with a 400 ceiling.
   */
  groupBy2?: string;
  /**
   * B35 P3: how far to round a `date` or `datetime` group down — "day"
   * (default), "month" or "year". Ignored for every other kind, which has no
   * granularity to choose.
   */
  groupUnit?: "day" | "month" | "year";
  /** The same, for the second dimension. */
  groupUnit2?: "day" | "month" | "year";
  /** B31: scope the aggregation without a saved perspective. */
  filters?: WidgetFilter[];
  /** B31: order grouped buckets by their key or their value (default value desc). */
  sort?: "key" | "value";
  dir?: "asc" | "desc";
  /** B31: bucket cap (server default 50, ceiling 200). */
  limit?: number;
  /**
   * M40 P3: the 2-D histogram. Two NUMERIC fields, binned into equal-width
   * cells over the data's own range; rows come back in the same `{key, key2,
   * value}` shape as `groupBy2`, with the bin's range as its key and the
   * **complete** grid emitted so the axes stay in bin order. Cells count
   * records — `agg`/`fieldId` are not read in this mode, because a bin with
   * no rows has an honest count and no honest average.
   */
  binX?: string;
  binY?: string;
  /** Bins per axis: 2..20, default 10 (20×20 is the same 400-cell ceiling). */
  bins?: number;
}

/**
 * A scalar (stat cards) or grouped rows (graphs), from the same endpoint.
 * With `groupBy2` each row also carries `key2` (M40 P2).
 */
export type WidgetStatsResult = { value: number } | { key: string; key2?: string; value: number }[];

/**
 * B31 — an x/y series request (legacy graph mechanics): raw points of up to
 * ten y fields plotted against one x field, no aggregation. `x` is a numeric
 * or date/datetime field; every y is numeric. Rows where either side is
 * empty are dropped, points come back sorted by x ascending.
 */
export interface WidgetSeriesRequest {
  typeId: string;
  xFieldId: string;
  /** Up to 10 series, each a numeric field (the label defaults to its name). */
  yFieldIds: string[];
  filters?: WidgetFilter[];
  /** Point cap per series (server default 1000, ceiling 5000). */
  limit?: number;
}

export interface WidgetSeriesResult {
  /** Whether the x axis carries time (date/datetime field) or numbers. */
  xKind: "time" | "number";
  series: { label: string; points: [number | string, number][] }[];
}

/** Host-app services available to a dashboard widget. */
export interface WidgetContext {
  workspaceId: string;
  appId: string;
  /** The host's aggregation endpoint (M40) — count/sum/avg/min/max, optionally grouped. */
  stats: (request: WidgetStatsRequest) => Promise<WidgetStatsResult>;
  /** The host's x/y series endpoint (B31) — raw multi-series points. */
  series: (request: WidgetSeriesRequest) => Promise<WidgetSeriesResult>;
}

/**
 * The host renders the dashboard grid's shared chrome (border, padding,
 * title) — the same layering the editor already uses for its delete-button
 * overlay — so a widget's `Widget` component renders only its own content:
 * the number, the chart, the markdown, whatever the kind is.
 */
export interface WidgetProps {
  id: string;
  /** The table this widget is scoped to — absent for a kind that `needsType: false`. */
  typeId?: string;
  config: Record<string, unknown>;
  /** Fields of that table, once the host has them. */
  fields?: FieldLike[];
  context: WidgetContext;
}

export interface WidgetConfigEditorProps {
  config: Record<string, unknown>;
  onChange: (config: Record<string, unknown>) => void;
  /** Fields of the widget's own `typeId` — empty for a kind that needs no table. */
  fields: FieldLike[];
}

export interface WidgetPlugin {
  /** Unique widget kind, e.g. "stat", "graph". */
  kind: string;
  name: string;
  /** Emoji/glyph shown in the widget-kind picker. */
  icon?: string;
  /**
   * Whether this widget is scoped to one table. The host's shared table
   * picker only appears for these — a markdown or iframe widget needs none.
   */
  needsType?: boolean;
  Widget: ComponentType<WidgetProps>;
  /** Optional editor for kind-specific config (aggregate, group-by, chart type…). */
  ConfigEditor?: ComponentType<WidgetConfigEditorProps>;
}

/**
 * A tabular file parsed into columns + rows — the format-agnostic shape
 * every downstream step of CSV import (fuzzy column-mapping, per-column
 * converter options, nested-parent resolution, the AI mapping suggestion,
 * the final `/import` call) already works with today.
 */
export interface ImportedTable {
  header: string[];
  rows: string[][];
}

/**
 * A source of tabular data a maker can import from (M44 Phase 3). CSV is
 * the only one that ships today; Excel is the obvious next one — both are
 * a local file the browser can parse with no server round trip, which is
 * why this is a client-only contract like `ViewPlugin`, not a server one.
 * A source that needs a server-side credential (Airtable, Notion) does not
 * fit this shape at all — that is `ConnectorPlugin`'s job (M39), which
 * already returns rows from a remote, credentialed source.
 */
export interface ImporterPlugin {
  /** Unique importer kind, e.g. "csv". */
  kind: string;
  /** Human-readable label for the picker. */
  label: string;
  /** `accept` for the file input, e.g. ".csv,text/csv". */
  accept: string;
  parse(file: File): Promise<ImportedTable>;
}

export interface ClientPluginManifest {
  name: string;
  fieldTypes?: FieldTypeClientPlugin[];
  views?: ViewPlugin[];
  appViews?: AppViewPlugin[];
  widgets?: WidgetPlugin[];
  importers?: ImporterPlugin[];
  // Future: workflow step editors.
}

/**
 * Recurrence (B35, #394, #395) lives in `recurrence.ts`, which is pure and
 * exported from both entry points: the views expand an event in the browser,
 * and the field plugin reads the same rule on the server.
 */
export {
  type DateSpanLike,
  expandSpanOccurrences,
  occurrenceWall,
  recurrenceZone,
} from "./recurrence.js";

/** A `#rgb` or `#rrggbb` colour, which is what `field-color` stores. */
const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/**
 * Is this colour light enough to want dark text on it?
 *
 * Legacy `tools/contrastColor.js`: YIQ brightness against a 175 threshold.
 * Lives in the SDK because a plugin drawing a coloured chip needs the same
 * answer the app's brand palette gives — two contrast rules in one product
 * means the same swatch gets white text in one place and black in another.
 * An unparseable colour reads as dark, which is the safe default: white text
 * on an unknown background beats black text on it.
 */
export function isLightColor(color: string): boolean {
  const hex = color.trim().replace("#", "");
  const full =
    hex.length === 3
      ? hex
          .split("")
          .map((digit) => digit + digit)
          .join("")
      : hex;
  if (!/^[0-9a-f]{6}$/i.test(full)) return false;
  const [r, g, b] = [0, 2, 4].map((at) => Number.parseInt(full.slice(at, at + 2), 16)) as [
    number,
    number,
    number,
  ];
  return (r * 299 + g * 587 + b * 114) / 1000 >= 175;
}

/** Text colour readable on the given background (legacy `getContrastYIQ`). */
export function contrastOf(color: string): string {
  return isLightColor(color) ? "black" : "white";
}

/**
 * B15 — the record's display **colour** (legacy `displc`), for views that tint
 * a card, a tile border or a calendar event by one of the record's own fields.
 *
 * The type's `config.displayColorField` names a field; this reads that field's
 * value off the record. One helper rather than each view inventing its own
 * lookup, so "the colour of a record" means the same thing in a folder, a
 * kanban card and a calendar.
 *
 * **Resolved at read time, not stored.** Legacy denormalised the colour onto
 * every record and recomputed it on write, which left it with a propagation
 * problem it never solved — the commented-out block in `updateDisplayColor`
 * is the author trying to cascade the recompute to parents and linked types
 * and giving up. Deriving it on read has no such problem: nothing can go
 * stale because nothing is stored.
 *
 * Returns null when unset, when the field is gone, or when the value is not a
 * colour — a view must be able to render a record that simply has no colour,
 * and an unparseable value is "no colour", never a broken style attribute.
 */
export function displayColorOf(
  entry: Pick<EntryLike, "data">,
  fields: FieldLike[],
  typeConfig: Record<string, unknown> | undefined,
): string | null {
  const fieldId = typeConfig?.displayColorField;
  if (typeof fieldId !== "string" || fieldId === "") return null;
  // A field deleted after the config was saved must not colour anything.
  const field = fields.find((candidate) => candidate.id === fieldId);
  if (!field) return null;
  return fieldValueColor(field, entry.data[fieldId]);
}

/**
 * B15 — a field somebody could scan or type to find one record.
 *
 * The same rule the server's lookup applies, and it has to be: the toolbar
 * offers the box only when the table has something to match on, and offering
 * it where the server would always answer "no match" is worse than not
 * offering it. Kept beside the other field-shape questions rather than in the
 * app, so a view that wants a scan affordance asks the same question.
 */
export function isCodeField(field: Pick<FieldLike, "kind" | "config">): boolean {
  if (["barcode", "identitext", "identicode"].includes(field.kind)) return true;
  return field.config?.unique === true;
}

/**
 * B15 — a **helper field**: one that holds a value without appearing on the
 * form or in the table (legacy's hidden field).
 *
 * What it is for: the working parts of a calculation. A subtotal a formula
 * needs, a code an import carries, a flag a workflow sets — data the app
 * depends on and nobody should have to scroll past. Marking one hidden takes
 * it off the form and out of the column list; every formula, export, API read
 * and workflow that used it goes on working, because none of those are the
 * screen.
 *
 * **This is not a permission, and the distinction matters more than the
 * feature.** The value is still in every response, still in an export, still
 * visible to anyone who opens the API — hiding it is tidying, not secrecy.
 * The thing that withholds a value from a reader is `config.acl.read`, which
 * is enforced on the server by `scrubEntryData`. A maker who ticks this box
 * expecting the other one has hidden nothing, so the schema editor's help says
 * so in as many words.
 *
 * Lives in the SDK because a view renders fields too: if this stopped at the
 * app boundary, a helper field would be absent from the form and present in
 * somebody's kanban card.
 */
export function isHelperField(config: FieldConfig | undefined): boolean {
  return config?.hidden === true;
}

/** The palette an option field carries: stored value → `#rgb` / `#rrggbb`. */
export function optionColorsOf(config: FieldConfig | undefined): Record<string, string> {
  const palette = config?.optionColors;
  if (!palette || typeof palette !== "object" || Array.isArray(palette)) return {};
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(palette as Record<string, unknown>)) {
    if (typeof value === "string" && HEX_COLOR.test(value.trim()))
      out[key] = value.trim().toLowerCase();
  }
  return out;
}

/**
 * The colour a field's own value stands for — the two shapes a value can
 * express one, and nothing else.
 *
 * 1. **The value is the colour**: what `field-color` stores.
 * 2. **The value keys into a palette the field's config carries**
 *    (`optionColors`): what a select stores. "Status: blocked" being red is
 *    the far commoner way people actually colour records, and legacy did
 *    exactly this — a colour picker beside each option.
 *
 * Dispatch is on the **shape of the config**, not on the field's kind, so a
 * field type that maps values to colours gets this by declaring
 * `optionColors` rather than by the SDK holding a list of which kinds those
 * are. A multi-value field (several options ticked) resolves to the first of
 * its values that has a colour: a record has one display colour, and picking
 * the first ticked one is at least the order the person ticked them in.
 *
 * Returns null for anything else, so an unrecognised value is "no colour",
 * never a broken style attribute.
 */
export function fieldValueColor(field: Pick<FieldLike, "config">, value: unknown): string | null {
  if (typeof value === "string" && HEX_COLOR.test(value.trim())) return value.trim().toLowerCase();
  const palette = optionColorsOf(field.config);
  const keys = Array.isArray(value) ? value : [value];
  for (const key of keys) {
    // Numbers are keys too: `indexselect` stores the option's position.
    if (typeof key !== "string" && typeof key !== "number") continue;
    const colour = palette[String(key)];
    if (colour) return colour;
  }
  return null;
}

export function defineClientPlugin(manifest: ClientPluginManifest): ClientPluginManifest {
  return manifest;
}

export class ClientPluginRegistry {
  private fieldTypes = new Map<string, FieldTypeClientPlugin>();
  private views = new Map<string, ViewPlugin>();
  private appViews = new Map<string, AppViewPlugin>();
  private widgets = new Map<string, WidgetPlugin>();
  private importers = new Map<string, ImporterPlugin>();

  register(manifest: ClientPluginManifest): void {
    for (const fieldType of manifest.fieldTypes ?? []) {
      if (this.fieldTypes.has(fieldType.kind)) {
        throw new Error(
          `Client field type kind "${fieldType.kind}" is already registered (while loading ${manifest.name})`,
        );
      }
      this.fieldTypes.set(fieldType.kind, fieldType);
    }
    for (const view of manifest.views ?? []) {
      if (this.views.has(view.kind)) {
        throw new Error(
          `View kind "${view.kind}" is already registered (while loading ${manifest.name})`,
        );
      }
      this.views.set(view.kind, view);
    }
    for (const appView of manifest.appViews ?? []) {
      if (this.appViews.has(appView.kind)) {
        throw new Error(
          `App view kind "${appView.kind}" is already registered (while loading ${manifest.name})`,
        );
      }
      this.appViews.set(appView.kind, appView);
    }
    for (const widget of manifest.widgets ?? []) {
      if (this.widgets.has(widget.kind)) {
        throw new Error(
          `Widget kind "${widget.kind}" is already registered (while loading ${manifest.name})`,
        );
      }
      this.widgets.set(widget.kind, widget);
    }
    for (const importer of manifest.importers ?? []) {
      if (this.importers.has(importer.kind)) {
        throw new Error(
          `Importer kind "${importer.kind}" is already registered (while loading ${manifest.name})`,
        );
      }
      this.importers.set(importer.kind, importer);
    }
  }

  getFieldType(kind: string): FieldTypeClientPlugin | undefined {
    return this.fieldTypes.get(kind);
  }

  listFieldTypes(): FieldTypeClientPlugin[] {
    return [...this.fieldTypes.values()];
  }

  getView(kind: string): ViewPlugin | undefined {
    return this.views.get(kind);
  }

  listViews(): ViewPlugin[] {
    return [...this.views.values()];
  }

  getAppView(kind: string): AppViewPlugin | undefined {
    return this.appViews.get(kind);
  }

  listAppViews(): AppViewPlugin[] {
    return [...this.appViews.values()];
  }

  getWidget(kind: string): WidgetPlugin | undefined {
    return this.widgets.get(kind);
  }

  listWidgets(): WidgetPlugin[] {
    return [...this.widgets.values()];
  }

  getImporter(kind: string): ImporterPlugin | undefined {
    return this.importers.get(kind);
  }

  listImporters(): ImporterPlugin[] {
    return [...this.importers.values()];
  }
}
