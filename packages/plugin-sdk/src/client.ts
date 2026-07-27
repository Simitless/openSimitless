/**
 * Client-side plugin contract (React). Kept in a separate entry point so the
 * server can depend on `@simitless/plugin-sdk` without ever importing React.
 *
 * A field-type addon ships two halves with the same `kind`:
 *  - server half (src/index.ts): validate/deserialize/toText/operators
 *  - client half (src/client.tsx): Input + Cell React components
 */
import type { ComponentType, ReactNode } from "react";
import type { FieldConfig, FieldValue } from "./index";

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
  /** Workspace members for user fields. */
  listMembers?: () => Promise<EntryRef[]>;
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
  };
}

/** Host-app resolvers available to Cell components (label lookups). */
export interface FieldCellContext {
  /** Resolve a referenced entry id to its display label. */
  resolveRef?: (id: string) => string | undefined;
  /** Resolve a user id to a display name. */
  resolveUser?: (id: string) => string | undefined;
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
}

export interface ViewProps {
  entries: EntryLike[];
  fields: FieldLike[];
  /** Perspective config: visibleFieldIds, groupByFieldId, dateFieldId, … */
  config: Record<string, unknown>;
  /** Render a value with the field's registered Cell component. */
  renderCell: (field: FieldLike, value: unknown) => ReactNode;
  onEdit: (entryId: string) => void;
  onDelete: (entryId: string) => void;
  /** Provided by the host app; absent in isolated previews. */
  context?: ViewContext;
}

export interface ViewConfigEditorProps {
  config: Record<string, unknown>;
  onChange: (config: Record<string, unknown>) => void;
  fields: FieldLike[];
}

export interface ViewPlugin {
  /** Unique view kind, e.g. "cards", "kanban", "calendar". */
  kind: string;
  name: string;
  View: ComponentType<ViewProps>;
  /** Optional editor for view-specific config (group-by field, date field…). */
  ConfigEditor?: ComponentType<ViewConfigEditorProps>;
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

export interface ClientPluginManifest {
  name: string;
  fieldTypes?: FieldTypeClientPlugin[];
  views?: ViewPlugin[];
  appViews?: AppViewPlugin[];
  // Future: dashboard widgets, workflow step editors.
}

/** A {start, end} value with an optional recurrence rule (startend fields). */
export interface DateSpanLike {
  start?: string;
  end?: string;
  recurrence?: { freq: string; interval?: number; until?: string };
}

/**
 * Expand a (possibly recurring) date span into occurrences overlapping
 * [rangeStart, rangeEnd]. Shared by time-based views (calendar, agenda,
 * gantt) so recurrence semantics stay consistent. Capped at `max`.
 */
export function expandSpanOccurrences(
  value: unknown,
  rangeStart: Date,
  rangeEnd: Date,
  max = 100,
): { start: Date; end: Date }[] {
  const span = (value ?? null) as DateSpanLike | null;
  if (!span || typeof span !== "object" || typeof span.start !== "string") return [];
  const start = new Date(span.start);
  const end = new Date(typeof span.end === "string" && span.end !== "" ? span.end : span.start);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return [];
  const duration = end.getTime() - start.getTime();
  const rule = span.recurrence;
  if (!rule || !["daily", "weekly", "monthly", "yearly"].includes(rule.freq)) {
    return start <= rangeEnd && end >= rangeStart ? [{ start, end }] : [];
  }
  const interval = Math.max(1, Math.floor(rule.interval ?? 1));
  const until = rule.until ? new Date(`${rule.until}T23:59`) : null;
  const occurrences: { start: Date; end: Date }[] = [];
  const cursor = new Date(start);
  for (let count = 0; count < 1000 && occurrences.length < max; count++) {
    if (cursor > rangeEnd) break;
    if (until && cursor > until) break;
    const occurrenceEnd = new Date(cursor.getTime() + duration);
    if (occurrenceEnd >= rangeStart)
      occurrences.push({ start: new Date(cursor), end: occurrenceEnd });
    switch (rule.freq) {
      case "daily":
        cursor.setDate(cursor.getDate() + interval);
        break;
      case "weekly":
        cursor.setDate(cursor.getDate() + 7 * interval);
        break;
      case "monthly":
        cursor.setMonth(cursor.getMonth() + interval);
        break;
      default:
        cursor.setFullYear(cursor.getFullYear() + interval);
        break;
    }
  }
  return occurrences;
}

export function defineClientPlugin(manifest: ClientPluginManifest): ClientPluginManifest {
  return manifest;
}

export class ClientPluginRegistry {
  private fieldTypes = new Map<string, FieldTypeClientPlugin>();
  private views = new Map<string, ViewPlugin>();
  private appViews = new Map<string, AppViewPlugin>();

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
}
