import {
  rememberApplications,
  type PublicApp,
  rememberDashboards,
  movedPublicAddress,
  publicRefs,
  rememberPublicApp,
  rememberTables,
  rememberWorkspaces,
} from "./addresses";
import { isValidZone } from "@simitless/plugin-sdk";
import type {
  CompareAnswer,
  CompareParams,
  MapPlace,
  MapRoad,
  MatrixAnswer,
  MatrixParams,
} from "@simitless/plugin-sdk/client";
import type { AppLook, AppTheme } from "@simitless/plugin-sdk/theme";
import type { DisplayPrefs, DisplayPrefsUpdate } from "./displayPrefs";
import { uploadFile as uploadOne, type UploadOptions } from "./upload";

export type { UploadOptions } from "./upload";

/** What a v1 import could not bring across, counted rather than hidden. */
export interface LegacyImportReport {
  tables: number;
  fields: number;
  records: number;
  skipped: { kind: string; detail: string; count: number }[];
}

export interface Workspace {
  id: string;
  slug: string;
  /**
   * B156 — where this workspace's public pages are served, when the
   * deployment has a domain for public apps.
   */
  appsOrigin?: string | null;
  /** Slugs this one used to have; an address written with one still finds it. */
  pastSlugs?: string[];
  name: string;
  settings?: {
    icon?: string;
    iconUrl?: string | null;
    postalAddress?: string;
    website?: string;
    supportContact?: string;
    defaultLanguage?: string;
    /** B107: the IANA zone "today" is read in when nobody is there. Absent reads as UTC. */
    defaultZone?: string;
    /** M37 phase 0: absent reads as no, which is why it is never written false-by-default. */
    schemaTelemetry?: boolean;
  };
  createdAt: string;
  role?: string;
}

/** `GET /workspaces/:id/access` — what the caller may do there (access.ts). */
export interface WorkspaceAccess {
  role: string;
  /** Held across the whole workspace. */
  capabilities: string[];
  /** Held inside one app or table only: `{"app:<id>": […], "type:<id>": […]}`. */
  scoped: Record<string, string[]>;
}

export interface Application {
  id: string;
  workspaceId: string;
  slug: string;
  /** Slugs this one used to have; an address written with one still finds it. */
  pastSlugs?: string[];
  name: string;
  icon?: string | null;
  /** Category labels for grouping/filtering the workspace app list. */
  labels?: string[];
  open?: boolean;
  openSubmit?: boolean;
  hasOpenPassphrase?: boolean;
  restrictedTo?: string[] | null;
  customCss?: string | null;
  /** M44 app main view: {kind, config}; null = default "lists". */
  mainView?: { kind: string; config: Record<string, unknown> } | null;
  /** M52 app-edition options bag (description, branding, landing). */
  config?: AppConfig | null;
  createdAt: string;
}

/** M52: legacy App Edition options, all optional. */
export type CollectField = "off" | "optional" | "required";
export interface AppConfig {
  description?: string | null;
  brandColor?: string | null;
  /** B180: read it with `themeOf`, which also refuses one it cannot draw. */
  theme?: AppTheme | null;
  /** Uploaded custom app-icon image URL (overrides the emoji/placeholder). */
  iconUrl?: string | null;
  hideBreadcrumbs?: boolean;
  hideFooter?: boolean;
  /** B32 (legacy `greyhead`): app header without the brand tint. */
  greyHeader?: boolean;
  /** B32 (legacy `wl`): no platform attribution on this app's public surfaces. */
  whiteLabel?: boolean;
  useAppIcon?: boolean;
  termsUrl?: string | null;
  welcomeMessage?: string | null;
  collectUserData?: { name?: CollectField; email?: CollectField; phone?: CollectField };
  /** B15 guest capture: a captured signed-in visitor also joins as viewer. */
  addToWorkspace?: boolean;
  /** M53: default data-licence id (see src/licences.ts). */
  licence?: string | null;
  /** M48: allow external end-users to sign up for a portal to this app. */
  portalSignup?: boolean;
  /** M58: content languages records can carry translations for. */
  contentLangs?: string[];
  /**
   * B27 P2 — the notebook page shown at the app's own public URL. One page
   * per app: "which page is the front door" is a property of the app, so
   * nominating a second one replaces the first.
   */
  landingPageId?: string | null;
  /**
   * M60 — the notebook pages this app's portal shows its end-users, in the
   * order the maker chose. A list rather than a flag on each page: which pages
   * the portal shows is a property of the portal.
   */
  portalPageIds?: string[] | null;
}

/** One workspace backup snapshot (or failed attempt) in the catalog. */
export interface WorkspaceBackup {
  id: string;
  workspaceId: string;
  status: "ok" | "error";
  trigger: "scheduled" | "manual";
  location: string | null;
  bytes: number;
  appCount: number;
  entryCount: number;
  error: string | null;
  takenAt: string;
}

export interface TypeNode {
  id: string;
  workspaceId: string;
  appId: string;
  parentId: string | null;
  kind: string;
  name: string;
  config: Record<string, unknown>;
  sortOrder: number;
}

/**
 * Whether a field's indexes exist, mirroring the server's `IndexState`.
 *
 * `building` is a real state and not a guess: it comes from
 * `pg_stat_progress_create_index`, so it means a backend is working on the
 * index this instant. There is deliberately no "failed" — an index Postgres
 * marked invalid is equally a build that died and a `DROP INDEX CONCURRENTLY`
 * still waiting on readers, and both mean the same thing here: `absent`.
 */
export type FieldIndexState = "ready" | "building" | "absent";

export interface Entry {
  id: string;
  workspaceId: string;
  appId: string;
  typeId: string;
  parentId: string | null;
  data: Record<string, unknown>;
  /** M58: translations of translatable fields, lang → fieldId → value. */
  i18n?: Record<string, Record<string, unknown>>;
  createdAt: string;
  updatedAt: string;
}

/** One rule broken by one field's values, and the records that break it. */
export interface IssueRule {
  error: string;
  count: number;
  /** Capped server-side — enough to filter to, not the whole table. */
  entryIds: string[];
}

export interface FieldIssues {
  fieldId: string;
  name: string;
  kind: string;
  count: number;
  rules: IssueRule[];
}

/** What a proposed config edit would do to the values already stored. */
export interface ConfigImpact {
  scanned: number;
  exact: boolean;
  withValue: number;
  /** Records whose value the proposed config would refuse. */
  stranded: number;
  samples: { entryId: string; value: unknown; error: string }[];
}

/** M62 P2 data-quality report for one table. */
export interface IssueReport {
  scanned: number;
  /** False when the scan cap was hit: every count is then a lower bound. */
  exact: boolean;
  records: number;
  fields: FieldIssues[];
}

/** Enriched list shape: entries + display labels for referenced ids. */
export interface ResolvedEntries {
  entries: Entry[];
  refs: Record<string, string>;
  users: Record<string, string>;
  /** Count of matching records (respects filters/search) for the paginator. */
  total?: number;
  /** False when the server stopped counting at its cap: the real total is higher. */
  totalIsExact?: boolean;
}

export interface BacklinkGroup {
  fieldId: string;
  fieldName: string;
  tableId: string;
  tableName: string;
  entries: { id: string; label: string }[];
}

/** Portable app definition (import/export + AI generation preview). */
/**
 * What every AI response carries about which model produced it.
 *
 * `tier` is the steady state (`platform-free` means the free model answered);
 * `degraded` means *this* call fell back because the budget was spent, which
 * is a different sentence and the one worth an upgrade prompt. See
 * `AiTierNote`.
 */
export interface AiTier {
  tier?: string;
  degraded?: boolean;
}

export interface AppDefinition {
  version: 1;
  name: string;
  icon?: string | null;
  types: {
    id: string;
    parentId: string | null;
    kind: string;
    name: string;
    config: Record<string, unknown>;
    sortOrder: number;
  }[];
  perspectives?: Record<string, unknown>[];
  dashboards?: Record<string, unknown>[];
  workflows?: Record<string, unknown>[];
}

export interface AiStatus {
  configured: boolean;
  /**
   * Whose key pays. `"platform"` means this deployment provides AI and the
   * workspace configured nothing — the settings form must not treat the
   * provider and model below as its own, or saving would adopt the operator's
   * choice as a workspace config with no key behind it.
   */
  source?: "workspace" | "platform" | null;
  provider?: string;
  model?: string;
  baseUrl?: string;
  hasKey?: boolean;
}

export interface FieldTypeMeta {
  kind: string;
  name: string;
  operators: string[];
}

export interface FieldError {
  fieldId?: string;
  message: string;
}

/** Extended user profile (legacy `profile.*`). */
export interface UserProfile {
  phone?: string;
  bio?: string;
  employer?: string;
  position?: string;
}

export interface EntryFilter {
  fieldId: string;
  op: string;
  value?: unknown;
}

/** A nested filter node: either a leaf condition or an AND/OR group. */
export type FilterNode = EntryFilter | FilterGroup;
export interface FilterGroup {
  match: "all" | "any";
  conditions: FilterNode[];
}
export type FilterTree = FilterGroup;
/** True when a node is a group rather than a leaf condition. */
export const isFilterGroup = (node: FilterNode): node is FilterGroup => "conditions" in node;

/**
 * A table's cross-field rule (valFilt), stored in `type.config.constraints`:
 * if a record matches `when`, it must also match `must`. An absent or empty
 * `when` applies the rule to every record.
 */
export interface DataConstraint {
  id: string;
  name?: string;
  when?: FilterTree;
  must: FilterTree;
  message?: string;
}

/**
 * An aggregate rule on a sub-table: what one parent's children must sum to,
 * optionally only while the parent matches `when`. Mirrors core's
 * `childAggregateSchema`.
 */
export interface ChildAggregate {
  id: string;
  name?: string;
  sumFieldId: string;
  op: "eq" | "lte" | "gte";
  against:
    | { kind: "sum"; fieldId: string }
    | { kind: "const"; value: number }
    | { kind: "parentField"; fieldId: string };
  when?: FilterTree;
  message?: string;
}

export interface Perspective {
  id: string;
  typeId: string;
  name: string;
  viewKind: string;
  isDefault?: boolean;
  /** Shared to every workspace member (legacy `public`). */
  isShared?: boolean;
  /** Owned by the current user (or legacy owner-less) → may edit/share/delete. */
  isMine?: boolean;
  createdBy?: string | null;
  config: Record<string, unknown> & { filters?: EntryFilter[] };
}

/**
 * `kind` selects a registered `WidgetPlugin` (M44 Phase 2) — a client-only
 * extension point, so `config`'s shape is the plugin's own rather than fixed
 * here; `typeId` is optional because not every kind is scoped to a table.
 */
export interface DashboardWidget {
  id: string;
  kind: string;
  title: string;
  typeId?: string;
  config: Record<string, unknown>;
}

export interface Dashboard {
  id: string;
  name: string;
  widgets: DashboardWidget[];
}

/**
 * A control an action's or trigger's config editor should render (M44/M45).
 * `kind` picks the widget: `type` a table, `field` one of its columns,
 * `template` a {{fieldId}} string, `record` a fieldId → template map (the
 * shape createEntry/updateEntry's `data` takes), `cron` a schedule string.
 */
export interface WorkflowConfigField {
  key: string;
  label: string;
  kind: "text" | "template" | "url" | "type" | "field" | "record" | "cron";
  required?: boolean;
  help?: string;
  multiline?: boolean;
}

export interface WorkflowActionMeta {
  kind: string;
  label: string;
  configFields: WorkflowConfigField[];
}

export interface WorkflowTriggerMeta {
  kind: string;
  label: string;
  configFields: WorkflowConfigField[];
  /** Host events this trigger fires on; empty means it never fires on one. */
  events: string[];
  /** Whether the once-a-minute scan asks this trigger if it's due. */
  scheduled: boolean;
}

/**
 * A control a connector's "add connector" config form should render (M39
 * P3). `secret` hints the value should be a `{secret:NAME}` reference into
 * the workspace credential store, never a raw key — connector config is
 * stored as plain, unencrypted JSON.
 */
export interface ConnectorConfigField {
  key: string;
  label: string;
  kind: "text" | "url" | "secret";
  required?: boolean;
  help?: string;
}

export interface ConnectorMeta {
  kind: string;
  label: string;
  configFields: ConnectorConfigField[];
  /** The service can be written to as well (B173). */
  twoWay: boolean;
}

export type SyncDirection = "both" | "in" | "out";

/** A connector's `config.twoWay`: which fields go which way, and who wins. */
export interface TwoWayConfig {
  fields: { fieldId: string; column: string; direction: SyncDirection }[];
  prefer: "here" | "there";
}

export interface SyncResult {
  fetched: number;
  inserted: number;
  updated: number;
  failed: number;
  errors: string[];
  /** The rest only from a connector that writes both ways. */
  sentNew?: number;
  sentChanged?: number;
  conflicts?: number;
  gone?: number;
  unclear?: number;
  waiting?: number;
}

export interface Workflow {
  id: string;
  name: string;
  enabled: boolean;
  /**
   * `kind` selects a registered trigger plugin; the deployment's set is
   * discovered via `workflowTriggerKinds()` rather than fixed here (M44 P1
   * made both the engine and the API accept any registered kind).
   */
  trigger: {
    kind: string;
    typeId?: string;
    cron?: string;
    /** B164 — run once per record of `typeId` that matches. */
    each?: FilterTree;
    [key: string]: unknown;
  };
  actions: {
    kind: string;
    /**
     * Run this step only for records matching this filter — the conditional
     * step. An ordinary filter tree, the same object a view's filter is, and
     * a sibling of `config` because it belongs to the engine rather than to
     * the step's plugin.
     */
    when?: FilterTree;
    config: Record<string, unknown>;
  }[];
}

/** M57 guided wizards (the legacy human-guided "workflows"). */
export type WizardPrefill =
  | { src: "def"; value: unknown }
  | { src: "prev"; stepId: string; fieldId: string };

export interface WizardStep {
  id: string;
  kind: "create" | "edit" | "notify";
  title?: string;
  /** create/edit only. */
  typeId?: string;
  fields: string[];
  silent?: boolean;
  targetStepId?: string;
  prefill: Record<string, WizardPrefill>;
  /** notify only — {{fieldId}} resolved server-side against the run's produced records. */
  notifyTo?: string;
  notifySubject?: string;
  notifyBody?: string;
}

export interface Wizard {
  id: string;
  name: string;
  enabled: boolean;
  welcomeText?: string | null;
  exitText?: string | null;
  steps: WizardStep[];
  /** M57 P2: NULL = every member with wizard.start/wizard.cancel; else only these user ids (+ admins). */
  restrictedTo?: string[] | null;
}

export interface WizardRun {
  id: string;
  wizardId: string;
  status: "active" | "done" | "cancelled";
  currentStep: number;
  execOrder: { stepId: string; entryId?: string; doneBy: string; doneAt: string }[];
  startedBy: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface ImportResult {
  imported: number;
  failed: number;
  errors: { row: number; messages: string[] }[];
}

export interface DocTemplate {
  id: string;
  typeId: string;
  name: string;
  body: string;
}

/** M60 P2 — one comment on a record, as the thread endpoint returns it. */
export interface Comment {
  id: string;
  parentId: string | null;
  body: string;
  authorId: string | null;
  authorName: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

/** B168: one thing that happened around a record. */
export type TimelineItem = { id: string; at: string } & (
  | {
      kind: "change";
      action: string;
      by: TimelineAuthor;
      /** Without `from` and `to`, a change that is named and not shown. */
      changes: { field: string; from?: string; to?: string }[];
    }
  | { kind: "comment"; by: TimelineAuthor; body: string }
  | {
      kind: "email";
      by: TimelineAuthor;
      status: string;
      /** Null when it may quote a field the reader cannot see. */
      message: {
        to: string;
        subject: string;
        body: string;
        files: string[];
        error: string | null;
      } | null;
    }
  | { kind: "related"; typeId: string; tableName: string; label: string; dayOnly: boolean }
);
export interface TimelineAuthor {
  kind: string;
  label: string;
}

/**
 * M60 P2 — one record whose *prose* points at the record being looked at.
 *
 * Not `BacklinkGroup`, which is the other sense of the same word: a relation
 * field's value, i.e. data. This is something somebody wrote — an embed in a
 * body or a mention in a comment — and it is shown as "Linked from" rather than
 * "Referenced by" so the two are never mistaken for each other.
 */
export interface LinkedFrom {
  entryId: string;
  typeId: string;
  label: string;
  isPage: boolean;
  /** Written in a comment *on* that record rather than in its body. */
  viaComment: boolean;
}

export interface Member {
  userId: string;
  role: string;
  customRoleId?: string | null;
  name: string;
  email: string;
  image?: string | null;
}

/**
 * B42 — a runtime-installed plugin's manifest (mirrors @simitless/core's
 * `externalPluginManifestSchema`; the server is the validator, this is the
 * shape the client renders from).
 */
export interface ExternalPluginManifest {
  name: string;
  version: string;
  displayName: string;
  description?: string;
  /** `write` (P2) is the view's request to edit records, granted at install. */
  views: { kind: string; name: string; url: string; write?: boolean }[];
  /** P2 — third-party editors for built-in field kinds. Older rows lack it. */
  widgets?: { kind: string; name: string; url: string; for: string[] }[];
}

export interface InstalledPlugin {
  id: string;
  name: string;
  url: string;
  manifest: ExternalPluginManifest;
  createdAt: string;
}

/** The perspective viewKind an external view is stored under (mirrors core). */
export const externalViewKind = (manifestName: string, viewKind: string): string =>
  `ext:${manifestName}:${viewKind}`;

export const isExternalViewKind = (kind: string): boolean => kind.startsWith("ext:");

/**
 * Split `ext:<manifest>:<name>` back into its parts (mirrors core). Widgets
 * use the identical grammar, so this parses both — one reader, one rule.
 */
export function parseExternalKind(kind: string): { manifestName: string; name: string } | null {
  if (!kind.startsWith("ext:")) return null;
  const rest = kind.slice(4);
  const separator = rest.lastIndexOf(":");
  if (separator <= 0 || separator === rest.length - 1) return null;
  return { manifestName: rest.slice(0, separator), name: rest.slice(separator + 1) };
}

/** A field's config names its third-party editor with this (mirrors core). */
export const externalWidgetKind = externalViewKind;

/** Secondary email address (B22). */
export interface MeEmail {
  id: string;
  email: string;
  verifiedAt: string | null;
  createdAt: string;
}

export interface CustomRole {
  id: string;
  workspaceId: string;
  name: string;
  baseRole: string;
  capabilities: string[];
  /**
   * M56 P2 — grants narrowed to one app or one table, keyed `app:<id>` /
   * `type:<id>`. Additive like `capabilities`; a scope limits where a grant
   * applies, never what the base role already allows.
   */
  scopedCapabilities: Record<string, string[]>;
}

/** A place a grant can be narrowed to, for the scope picker. */
export interface CapabilityScopeTarget {
  key: string;
  label: string;
  /** Tables are listed under their app. */
  appName?: string;
}

export interface CapabilityDef {
  key: string;
  scope: "workspace" | "app" | "data" | "self";
  label: string;
  description: string;
}

export interface TemplateSummary {
  slug: string;
  name: string;
  description: string;
  icon: string;
  /** True when a branded icon image exists at /api/templates/:slug/icon. */
  image: boolean;
  tables: number;
  fields: number;
  view: string;
  english: boolean;
  /** Example records it comes with, where it has any. */
  records?: number;
}

/** M32: a template's structure, for the public demo page. */
export interface TemplatePreview {
  slug: string;
  name: string;
  icon: string | null;
  description: string | null;
  tables: {
    name: string;
    fields: { name: string; kind: string; required: boolean }[];
    subTables: { name: string; fieldCount: number }[];
  }[];
  views: string[];
  counts: {
    tables: number;
    fields: number;
    perspectives: number;
    dashboards: number;
    workflows: number;
    records: number;
  };
}

/** B15 guest capture: one captured visitor (a lead), owner side. */
export interface Prospect {
  id: string;
  name: string;
  email: string;
  phone: string;
  origin: string;
  userId: string | null;
  createdAt: string;
}

/** B29 marketplace: what the gallery list shows. */
export interface MarketplaceListingSummary {
  id: string;
  title: string;
  description: string;
  category: string;
  installCount: number;
  publishedAt: string;
}

/** B29 P2: pricing a commercial module attaches to a listing (open build: null). */
export interface MarketplaceCommerce {
  /** Smallest currency unit (Stripe convention). */
  amount: number;
  currency: string;
}

/** B29 marketplace: a listing's structure preview (same shape as templates', no slug/icon). */
export interface MarketplaceListingDetail extends MarketplaceListingSummary {
  commerce?: MarketplaceCommerce | null;
  preview: {
    name: string;
    icon: string | null;
    description: string | null;
    tables: {
      name: string;
      fields: { name: string; kind: string; required: boolean }[];
      subTables: { name: string; fieldCount: number }[];
    }[];
    views: string[];
    counts: {
      tables: number;
      fields: number;
      perspectives: number;
      dashboards: number;
      workflows: number;
    };
  };
}

/** B29 marketplace: whether — and how — an app is currently published. */
export type MarketplaceListingStatus =
  | { published: false }
  | {
      published: true;
      id: string;
      title: string;
      description: string;
      category: string;
      installCount: number;
      publishedAt: string;
      updatedAt: string;
    };

/** One recorded state of an app's configuration. */
export interface ConfigVersion {
  id: string;
  action: string;
  digest: string;
  changedBy: string | null;
  chainHash: string | null;
  changedAt: string;
}

export interface CustomDomain {
  id: string;
  workspaceId: string;
  /** The app this name opens; null (B109) is the workspace itself. */
  appId: string | null;
  domain: string;
  verificationToken: string;
  verifiedAt: string | null;
  /** M49 P2 re-verification: set while the daily challenge is failing. */
  verificationFailedAt: string | null;
  lastCheckedAt: string | null;
  lastCheckError: string | null;
  /** Days until a failing domain loses its verified state (null = not failing). */
  expiresInDays: number | null;
  /** B119: the host name to point this domain at, as the operator set it. */
  pointAt: string | null;
  /** B128: when the name itself was last asked whether it comes here; null is never. */
  reachCheckedAt: string | null;
  /** B128: why it did not, the last time it was asked; null when it did. */
  reachError: string | null;
}

/**
 * B109 — what the host this page is served on was pointed at, if it is a
 * verified custom domain. `publicPage` is where somebody who is not in the
 * workspace lands: the app's open page, its portal, or neither.
 */
export interface HostTarget {
  workspaceId: string;
  appId: string | null;
  publicPage: "open" | "portal" | null;
}

export interface DomainInstructions {
  http: { url: string; body: string; hint: string };
  dns: { record: string; type: string; value: string; hint: string };
}

export interface Invitation {
  id: string;
  email: string;
  role: string;
  createdAt: string;
  expiresAt: string;
}

/**
 * B32: an invitation this account can act on, as listed by `/api/invitations`.
 * Keyed by token rather than id — the token is what accept and decline take,
 * and it is the only handle the invitee is ever given.
 */
export interface PendingInvitation {
  token: string;
  role: string;
  /** Which of my addresses it was sent to — I may have several. */
  email: string;
  createdAt: string;
  expiresAt: string;
  workspaceId: string;
  workspaceName: string;
  invitedByName: string | null;
  invitedByEmail: string | null;
}

/** B32: one row of the account-activity panel. */
export interface AccountActivity {
  id: string;
  kind: string;
  detail: Record<string, unknown>;
  at: string;
  /** B142: the custom domain the acting session was made on, if any. */
  viaDomain: string | null;
  workspaceId: string | null;
  /** Null when the workspace has since been deleted — the action still stands. */
  workspaceName: string | null;
}

export interface Notification {
  id: string;
  kind: string;
  title: string;
  body: string;
  link: string | null;
  /** B24 (legacy statuses): "info" | "success" | "critical". */
  severity?: string;
  readAt: string | null;
  createdAt: string;
  /**
   * B32: who sent it, when a person did. Null for the system's own messages,
   * and that is exactly what decides whether a reply box is offered.
   */
  fromUserId?: string | null;
  fromName?: string | null;
  fromEmail?: string | null;
  /** B32: set when this notification is itself an answer to another. */
  replyToId?: string | null;
}

export class ApiError extends Error {
  status: number;
  fieldErrors: FieldError[];
  /** The parsed error body, for responses that carry more than a message
   *  (e.g. the marketplace 402's `needsPurchase` + `checkoutPath`). */
  detail?: Record<string, unknown>;

  constructor(
    status: number,
    message: string,
    fieldErrors: FieldError[] = [],
    detail?: Record<string, unknown>,
  ) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
    this.detail = detail;
  }
}

/**
 * B35 P2 — the zone a request is asked in, sent on every request.
 *
 * A stored `datetime` is an instant, so "entries on the 4th" has no answer
 * until the server knows whose 4th. Two zones answer it, and they are kept
 * apart on purpose (#398):
 *
 * - **The reader's own**, for everything: their remembered zone (☆) if they
 *   set one, else the browser's. Set once, at the root, from the display
 *   preferences (`router.tsx`), and by nothing else.
 * - **A view's**, for the requests a switched view makes for itself: rows, the
 *   ids behind "select all", a pivot's aggregate, an import. The 🌐 switcher
 *   moves the question as well as the rendering, so a column read in Tokyo is
 *   filtered on Tokyo's days. Those calls go through {@link inZone}.
 *
 * Until #398 the switcher wrote the one module-level zone, and nothing put it
 * back. Switch a table to Tokyo, leave it, and the tab went on asking in
 * Tokyo: a dashboard bucketed Tokyo's days with nothing on screen saying so,
 * and a workspace made next was stored as Tokyo's (B107).
 *
 * Module-level rather than threaded through every call because the reader's
 * zone is a property of the session: the alternative is a zone argument on
 * ~200 call sites, where the one that forgot would answer in UTC.
 */
function browserZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

let readerZone: string = browserZone();

/** The reader's remembered zone, or `null` to follow this device. */
export function setReaderZone(zone: string | null | undefined): void {
  readerZone = zone && isValidZone(zone) ? zone : browserZone();
}

/** The zone of the {@link inZone} call in progress, if any. */
let scopedZone: string | null = null;

/**
 * Make `call`'s requests in `zone` instead of the reader's.
 *
 * It holds for exactly as long as `call` runs synchronously, which is enough:
 * every function in `api` builds its request, headers included, before its
 * first `await` (`request` reads the zone on its first line). So
 * `inZone(zone, () => api.entries(…))` sends `zone`, and the next request
 * anywhere sends the reader's again. A call that awaited something *before*
 * reaching `request` would escape it; none does, and a new one must not.
 *
 * Rejected: a zone argument on each function a view calls. Some already take
 * eleven positional arguments, and the next one added would be the one that
 * forgot it.
 */
export function inZone<T>(zone: string, call: () => Promise<T>): Promise<T> {
  const outer = scopedZone;
  scopedZone = zone;
  try {
    return call();
  } finally {
    scopedZone = outer;
  }
}

/**
 * The request never reached a server.
 *
 * `fetch` rejects for everything that happens before a response — offline, DNS,
 * a dropped connection mid-flight, a proxy in the way — and the message it
 * rejects with is browser-specific and useless to a person: Chrome says
 * "Failed to fetch", Firefox "NetworkError when attempting to fetch resource",
 * Safari "Load failed". Every save surface in this app renders `error.message`,
 * so that string is what somebody who just pressed Save was being told.
 *
 * The distinction that matters is not the browser's wording, it is **whether
 * the write happened**. A refused write is answered by the server and shows a
 * reason; this one may not have arrived at all, and the person's change is
 * still only in the form in front of them. Naming the case lets the surfaces
 * say so — and say it in the reader's language, which a browser string could
 * never do.
 *
 * The server-side mirror of this is B66: a failure that is not ours should not
 * claim to be.
 */
export class OfflineError extends Error {
  constructor(cause?: unknown) {
    // A plain-English fallback for any surface that has not been taught the
    // translated wording yet, so the worst case is still a true sentence.
    super("Your change was not saved — the server could not be reached.");
    this.name = "OfflineError";
    this.cause = cause;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  // First, before any await: `inZone` is only in force synchronously.
  const zone = scopedZone ?? readerZone;
  // Only send a JSON content-type when there's a body — otherwise Fastify's
  // body parser rejects a bodyless DELETE/GET with 400 "Body cannot be empty".
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers: {
        ...(init?.body != null ? { "Content-Type": "application/json" } : {}),
        "X-Time-Zone": zone,
        ...init?.headers,
      },
    });
  } catch (error) {
    throw new OfflineError(error);
  }
  if (!response.ok) {
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      body = undefined;
    }
    const parsed = body as { error?: string; errors?: FieldError[] } | undefined;
    const fieldErrors = parsed?.errors ?? [];
    const message =
      parsed?.error ??
      (fieldErrors.length > 0
        ? fieldErrors.map((fieldError) => fieldError.message).join("; ")
        : `${response.status} ${response.statusText}`);
    throw new ApiError(
      response.status,
      message,
      fieldErrors,
      body && typeof body === "object" ? (body as Record<string, unknown>) : undefined,
    );
  }
  if (response.status === 204) return undefined as T;
  return unwrapCells(await response.json()) as T;
}

/**
 * Turn every `Cell` in a response back into its bare value.
 *
 * A record's `data` carries `{ kind, value }` per field since the M62 sweep
 * (DESIGN-FIELD-TYPES.md §10 Q2). The web app has one job with that today —
 * render the value — and it reads `data` in a dozen components, passes it
 * whole to forms, and sends it straight back on save. Unwrapping once here
 * keeps all of that working and correct, exactly as `toWire` wraps once on the
 * server; the write schema accepts either spelling, so the round trip is safe.
 *
 * An invalid cell unwraps to its `raw`, so a record edited and saved writes
 * back the value that would not parse rather than blanking it.
 *
 * **Surfacing `invalid` in the UI is M62 P2**, not this. That is the whole of
 * "data quality, surfaced in the table": an issue count beside the table, a
 * filter in the header, per-field-and-rule reporting. Doing it here would be a
 * worse version of a feature that has a design.
 */
function unwrapCells(body: unknown): unknown {
  if (Array.isArray(body)) return body.map(unwrapCells);
  if (body === null || typeof body !== "object") return body;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(body as Record<string, unknown>)) {
    out[key] = key === "data" || key === "i18n" ? stripCells(value) : unwrapCells(value);
  }
  return out;
}

/** A cell map (or a map of them, for `i18n`) → bare values. */
function stripCells(value: unknown): unknown {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    out[key] = isCell(item) ? cellValue(item) : stripCells(item);
  }
  return out;
}

function isCell(value: unknown): value is { kind: string; value: unknown; raw?: unknown } {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    typeof (value as { kind?: unknown }).kind === "string" &&
    "value" in value
  );
}

function cellValue(item: { kind: string; value: unknown; raw?: unknown }): unknown {
  return (item as { invalid?: boolean }).invalid ? item.raw : item.value;
}

const json = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });

function domainsBase(workspaceId: string, scope: string): string {
  return scope === "workspace"
    ? `/api/workspaces/${workspaceId}/domains`
    : `/api/workspaces/${workspaceId}/applications/${scope}/domains`;
}

/** B147 — an address let into a portal ahead of its owner signing in. */
export interface PortalInvitation {
  id: string;
  email: string;
  orgId: string | null;
  role: string;
  createdAt: string;
  /** When this deployment last wrote to them; null if it never has. */
  lastSentAt: string | null;
}

/** B147 — what became of each address a maker named. */
export interface PortalInviteResult {
  invited: string[];
  already: string[];
  hasAccess: string[];
  /** What was written that is not an address, as it was written. */
  invalid: string[];
  /** Whether this deployment is writing to the new ones itself. */
  mailed: boolean;
  address: string;
}

export const api = {
  health: () =>
    request<{
      ok: boolean;
      version?: string;
      /** #525 — the deployment's own name for this build, if it set one. */
      release?: string | null;
      sha?: string | null;
      /** #525 — when it was built, or else when the server started. */
      builtAt?: string;
    }>("/api/health"),
  fieldTypes: () => request<FieldTypeMeta[]>("/api/meta/field-types"),

  // The four lists below also teach `addresses.ts` what things are called,
  // which is what lets the address bar show `/w/acme/a/crm` — see that file.
  // Here rather than in the pages that call them so that no caller can
  // forget, and so that a list fetched for any reason keeps the names fresh.
  workspaces: () =>
    request<Workspace[]>("/api/workspaces").then((list) => {
      rememberWorkspaces(list);
      return list;
    }),
  /** `slug` is optional: the server derives the address from the name. */
  workspaceAccess: (workspaceId: string) =>
    request<WorkspaceAccess>(`/api/workspaces/${workspaceId}/access`),
  createWorkspace: (input: { name: string; slug?: string }) =>
    request<Workspace>("/api/workspaces", json(input)),
  clearWebhookLogs: () =>
    request<{ deleted: number }>("/api/admin/webhook-logs", { method: "DELETE" }),
  updateWorkspace: (
    workspaceId: string,
    input: {
      name?: string;
      slug?: string;
      icon?: string | null;
      iconUrl?: string | null;
      postalAddress?: string | null;
      website?: string | null;
      supportContact?: string | null;
      defaultLanguage?: string | null;
      defaultZone?: string | null;
      /** Turning this off also deletes what this workspace already contributed. */
      schemaTelemetry?: boolean;
    },
  ) =>
    request<Workspace>(`/api/workspaces/${workspaceId}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  deleteWorkspace: (workspaceId: string) =>
    request<void>(`/api/workspaces/${workspaceId}`, { method: "DELETE" }),

  applications: (workspaceId: string) =>
    request<Application[]>(`/api/workspaces/${workspaceId}/applications`).then((list) => {
      rememberApplications(workspaceId, list);
      return list;
    }),
  /** App count vs. the quota in force (quota 0 = unlimited). */
  // Configuration history (config counterpart of entry history).
  configHistory: (workspaceId: string, appId: string) =>
    request<ConfigVersion[]>(`/api/workspaces/${workspaceId}/applications/${appId}/config-history`),
  configVersion: (workspaceId: string, appId: string, versionId: string) =>
    request<ConfigVersion & { definition: Record<string, unknown> }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/config-history/${versionId}`,
    ),
  restoreConfigVersion: (workspaceId: string, appId: string, versionId: string, force = false) =>
    request<{ restored: boolean; digest: string }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/config-history/${versionId}/restore${force ? "?force=true" : ""}`,
      { method: "POST" },
    ),
  appUsage: (workspaceId: string) =>
    request<{ total: number; quota: number }>(`/api/workspaces/${workspaceId}/app-usage`),
  createApplication: (workspaceId: string, input: { name: string; slug?: string }) =>
    request<Application>(`/api/workspaces/${workspaceId}/applications`, json(input)),
  geocode: (query: string) =>
    request<{ lat: number; lng: number; label: string }[]>(
      `/api/geocode?q=${encodeURIComponent(query)}`,
    ),
  /**
   * The ids behind a public address written in names (`/open/acme/crm`) —
   * and, asked with ids, the names to show instead. Answers only for an app
   * that is already public; everything else is a 404. Fills the address
   * registry like the lists above do, one app at a time.
   */
  publicAddress: async (workspaceRef: string, appRef: string) => {
    const found = await request<PublicApp>(
      `/api/public-address/${encodeURIComponent(workspaceRef)}/${encodeURIComponent(appRef)}`,
    );
    rememberPublicApp(found, { workspaceRef, appRef });
    // B156 — the page has moved to the domain for public apps. Replaced, not
    // pushed: the old address is not somewhere to come back to.
    const refs = publicRefs(window.location.pathname);
    if (refs?.workspaceRef === workspaceRef && refs.appRef === appRef) {
      const moved = movedPublicAddress(window.location.pathname, found, window.location.origin);
      if (moved)
        window.location.replace(`${moved}${window.location.search}${window.location.hash}`);
    }
    return found;
  },
  openApp: (workspaceId: string, appId: string, passphrase?: string) =>
    request<{
      name: string;
      icon?: string | null;
      openSubmit: boolean;
      /** M58: languages visitors can switch the content to. */
      contentLangs?: string[];
      tables: { id: string; name: string; fields: TypeNode[] }[];
    }>(
      `/api/open/${workspaceId}/${appId}${passphrase ? `?passphrase=${encodeURIComponent(passphrase)}` : ""}`,
    ),
  /** B25 auto T&C facts for an open app. */
  openLegal: (workspaceId: string, appId: string, passphrase?: string) =>
    request<{
      appName: string;
      description: string | null;
      workspaceName: string | null;
      operatorName: string | null;
      licence: string | null;
      termsUrl: string | null;
      openSubmit: boolean;
    }>(
      `/api/open/${workspaceId}/${appId}/legal${passphrase ? `?passphrase=${encodeURIComponent(passphrase)}` : ""}`,
    ),
  openEntries: (
    workspaceId: string,
    appId: string,
    typeId: string,
    passphrase?: string,
    lang?: string | null,
    captureToken?: string | null,
  ) =>
    request<{
      entries: { id: string; data: Record<string, unknown> }[];
      refs: Record<string, string>;
    }>(
      `/api/open/${workspaceId}/${appId}/entries?typeId=${typeId}${passphrase ? `&passphrase=${encodeURIComponent(passphrase)}` : ""}${lang ? `&lang=${encodeURIComponent(lang)}` : ""}${captureToken ? `&captureToken=${encodeURIComponent(captureToken)}` : ""}`,
    ),
  openSubmit: (
    workspaceId: string,
    appId: string,
    input: {
      typeId: string;
      data: Record<string, unknown>;
      passphrase?: string;
      captureToken?: string;
    },
  ) =>
    request<{ id: string; ok: boolean }>(`/api/open/${workspaceId}/${appId}/entries`, json(input)),
  /** B15 guest capture: the interstitial's submit — returns the access token. */
  openAccess: (
    workspaceId: string,
    appId: string,
    input: { passphrase?: string; name?: string; email?: string; phone?: string },
  ) => request<{ token: string }>(`/api/open/${workspaceId}/${appId}/access`, json(input)),
  /** B15 guest capture, owner side: the captured-visitor (lead) list. */
  prospects: (workspaceId: string, appId: string) =>
    request<Prospect[]>(`/api/workspaces/${workspaceId}/applications/${appId}/prospects`),
  /** B33 consent: what the signup form needs, before any session exists. */
  /** B6 — how this deployment signs makers in beyond email/password. */
  authMeta: () =>
    request<{
      sso: { name: string } | null;
      samlSso: { name: string } | null;
      /** B56 — whether this deployment mounted the passkey routes at all. */
      passkeys: boolean;
      /** B130 — the platform's own address, where an account is managed. */
      platformUrl: string;
    }>("/api/meta/auth"),

  termsMeta: () =>
    request<{
      version: string;
      termsUrl: string | null;
      privacyUrl: string | null;
      /**
       * M37 phase 0: whether this deployment collects the learning corpus at
       * all. False hides the research-consent checkbox entirely — a consent
       * question nobody can act on teaches people to ignore consent questions.
       */
      schemaTelemetry: boolean;
    }>("/api/meta/terms"),
  /** B33: where the signed-in user stands against the current terms. */
  myTerms: () =>
    request<{
      currentVersion: string;
      accepted: boolean;
      required: boolean;
      termsUrl: string | null;
      privacyUrl: string | null;
    }>("/api/me/terms"),
  acceptTerms: (version: string) =>
    request<{ accepted: boolean }>("/api/me/terms/accept", json({ version })),
  /**
   * B38 — what a hand-over link would give you. Public: the token IS the
   * grant, so requiring a session to *read* it would mean signing up before
   * knowing whether the link is even live.
   */
  claimOffer: (token: string) =>
    request<{ workspaces: { id: string; name: string }[] }>(`/api/claim/${token}`),
  /** Take it — moves the guest's workspaces onto the signed-in account. */
  redeemClaim: (token: string) =>
    request<{ workspaces: { id: string; name: string }[] }>(`/api/claim/${token}`, json({})),
  /** Mint a hand-over link for the caller's own guest account. */
  claimLink: () => request<{ url: string; expiresInHours: number }>("/api/me/claim-link", json({})),
  requestJoin: (workspaceId: string, message?: string) =>
    request<{ id: string; status: string }>(
      `/api/workspaces/${workspaceId}/join-requests`,
      json({ message: message ?? "" }),
    ),
  joinRequests: (workspaceId: string) =>
    request<
      {
        id: string;
        userId: string;
        message: string;
        createdAt: string;
        name: string;
        email: string;
      }[]
    >(`/api/workspaces/${workspaceId}/join-requests`),
  decideJoinRequest: (
    workspaceId: string,
    requestId: string,
    decision: "approve" | "reject",
    role?: string,
  ) =>
    request<{ ok: boolean }>(
      `/api/workspaces/${workspaceId}/join-requests/${requestId}/${decision}`,
      json(role ? { role } : {}),
    ),
  mePrefs: () =>
    request<{
      /** null = the user never chose a language (distinct from "en"). */
      locale: string | null;
      emailPrefs: { notifications?: boolean; product?: boolean };
      profile: UserProfile;
      /**
       * B35 P2 / B34: how this person reads the app — zone, date format,
       * contrast, text size. An absent key means "follow my browser/device".
       */
      displayPrefs: DisplayPrefs;
      /**
       * M37 phase 0 research consent. `null` means never answered, which is
       * not the same fact as `false` (declined) and shows differently.
       */
      schemaTelemetry: boolean | null;
    }>("/api/me/prefs"),
  setMePrefs: (input: {
    locale?: string;
    emailPrefs?: { notifications?: boolean; product?: boolean };
    profile?: UserProfile;
    /** A `null` on any key clears it and goes back to following the device. */
    displayPrefs?: DisplayPrefsUpdate;
    /** Seeds every workspace created afterwards; never changes existing ones. */
    schemaTelemetry?: boolean;
  }) => request<{ ok: boolean }>("/api/me/prefs", json(input)),
  convertFieldKind: (
    workspaceId: string,
    appId: string,
    typeId: string,
    input: {
      kind: string;
      dryRun?: boolean;
      /** M59 P2 per-conversion args (legacy format/joint/radix). */
      args?: { decimalComma?: boolean; separator?: string; radix?: number };
    },
  ) =>
    request<{
      dryRun: boolean;
      from: string;
      to: string;
      withValue: number;
      converted: number;
      dropped: number;
      samples: { before: unknown; after: unknown }[];
      /** Select-family targets: the options list seeded from the data. */
      options?: string[];
    }>(`/api/workspaces/${workspaceId}/applications/${appId}/types/${typeId}/convert`, json(input)),
  mintCreateLink: (workspaceId: string, appId: string, typeId: string) =>
    request<{ secret: string; url: string }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/types/${typeId}/create-link`,
      json({}),
    ),
  revokeCreateLink: (workspaceId: string, appId: string, typeId: string) =>
    request<void>(
      `/api/workspaces/${workspaceId}/applications/${appId}/types/${typeId}/create-link`,
      { method: "DELETE" },
    ),
  createLinkMeta: (workspaceId: string, secret: string) =>
    request<{ tableName: string; fields: TypeNode[]; look: AppLook }>(
      `/api/create-link/${workspaceId}/${secret}`,
    ),
  createLinkSubmit: (workspaceId: string, secret: string, data: Record<string, unknown>) =>
    request<{ ok: boolean }>(`/api/create-link/${workspaceId}/${secret}`, json({ data })),
  // M45 n8n bridge: mint/revoke the inverse of a create link — a URL an
  // external system (n8n, Zapier, Stripe) POSTs JSON to instead of a person
  // filling a form. Minting always resends the whole mapping; there is no
  // partial update.
  mintInboundHook: (
    workspaceId: string,
    appId: string,
    typeId: string,
    input: { map: Record<string, string>; matchFieldId?: string },
  ) =>
    request<{ secret: string; url: string }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/types/${typeId}/inbound-hook`,
      json(input),
    ),
  revokeInboundHook: (workspaceId: string, appId: string, typeId: string) =>
    request<void>(
      `/api/workspaces/${workspaceId}/applications/${appId}/types/${typeId}/inbound-hook`,
      { method: "DELETE" },
    ),
  docTemplates: (workspaceId: string, appId: string, typeId?: string) =>
    request<DocTemplate[]>(
      `/api/workspaces/${workspaceId}/applications/${appId}/doc-templates${typeId ? `?typeId=${typeId}` : ""}`,
    ),
  createDocTemplate: (
    workspaceId: string,
    appId: string,
    input: { typeId: string; name: string; body: string },
  ) =>
    request<DocTemplate>(
      `/api/workspaces/${workspaceId}/applications/${appId}/doc-templates`,
      json(input),
    ),
  updateDocTemplate: (
    workspaceId: string,
    appId: string,
    templateId: string,
    input: { name?: string; body?: string },
  ) =>
    request<DocTemplate>(
      `/api/workspaces/${workspaceId}/applications/${appId}/doc-templates/${templateId}`,
      { method: "PATCH", body: JSON.stringify(input) },
    ),
  deleteDocTemplate: (workspaceId: string, appId: string, templateId: string) =>
    request<void>(
      `/api/workspaces/${workspaceId}/applications/${appId}/doc-templates/${templateId}`,
      { method: "DELETE" },
    ),
  docTemplateContainers: (workspaceId: string, appId: string, typeId: string) =>
    request<{ id: string; name: string; kind: string }[]>(
      `/api/workspaces/${workspaceId}/applications/${appId}/doc-templates/containers?typeId=${typeId}`,
    ),
  documentUrl: (workspaceId: string, appId: string, entryId: string, templateId: string) =>
    `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}/document/${templateId}`,
  updateApplication: (
    workspaceId: string,
    appId: string,
    input: {
      name?: string;
      slug?: string;
      icon?: string | null;
      labels?: string[];
      open?: boolean;
      openPassphrase?: string | null;
      openSubmit?: boolean;
      restrictedTo?: string[] | null;
      customCss?: string | null;
      mainView?: { kind: string; config: Record<string, unknown> } | null;
      config?: Partial<AppConfig>;
    },
  ) =>
    request<Application>(`/api/workspaces/${workspaceId}/applications/${appId}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  deleteApplication: (workspaceId: string, appId: string) =>
    request<void>(`/api/workspaces/${workspaceId}/applications/${appId}`, { method: "DELETE" }),
  importApplication: (workspaceId: string, definition: unknown) =>
    request<Application>(`/api/workspaces/${workspaceId}/applications/import`, json(definition)),
  /**
   * Import a Simitless v1 export (COMMERCIAL.md §2bis win-back).
   *
   * Posted as multipart rather than through `request`, which sets a JSON
   * content-type on any body — a `FormData` needs the browser to write the
   * boundary, and a hand-set content-type silently breaks the upload.
   */
  importLegacyApplication: async (workspaceId: string, file: File) => {
    const body = new FormData();
    body.append("file", file);
    const response = await fetch(
      `/api/workspaces/${workspaceId}/applications/import/simitless-v1`,
      { method: "POST", body },
    );
    if (!response.ok) {
      const parsed = (await response.json().catch(() => undefined)) as
        | { error?: string }
        | undefined;
      throw new ApiError(response.status, parsed?.error ?? `${response.status}`);
    }
    return (await response.json()) as Application & { report: LegacyImportReport };
  },
  // Workspace backups & one-click restore (admin+).
  backups: (workspaceId: string) =>
    request<WorkspaceBackup[]>(`/api/workspaces/${workspaceId}/backups`),
  takeBackup: (workspaceId: string) =>
    request<WorkspaceBackup>(`/api/workspaces/${workspaceId}/backups`, json({})),
  backupManifest: (workspaceId: string, backupId: string) =>
    request<{
      takenAt: string;
      apps: { id: string; name: string; slug: string; entryCount: number }[];
      files: string[];
    }>(`/api/workspaces/${workspaceId}/backups/${backupId}/manifest`),
  restoreBackup: (workspaceId: string, backupId: string, appId: string) =>
    request<Application & { restoredEntries: number }>(
      `/api/workspaces/${workspaceId}/backups/${backupId}/restore`,
      json({ appId }),
    ),
  // M21 template catalog.
  templates: () => request<TemplateSummary[]>("/api/templates"),
  templateDefinition: (slug: string) => request<unknown>(`/api/templates/${slug}`),
  /** M32 public demo: what the template contains (tables, fields, extras). */
  templatePreview: (slug: string) => request<TemplatePreview>(`/api/templates/${slug}/preview`),
  // B29 marketplace: publish/discover/install, no payments — public browse,
  // authenticated publish (source app) and install (target workspace).
  marketplaceListings: (params: { q?: string; category?: string } = {}) => {
    const query = new URLSearchParams();
    if (params.q) query.set("q", params.q);
    if (params.category) query.set("category", params.category);
    const qs = query.toString();
    return request<{ listings: MarketplaceListingSummary[]; total: number }>(
      `/api/marketplace/listings${qs ? `?${qs}` : ""}`,
    );
  },
  marketplaceListing: (id: string) =>
    request<MarketplaceListingDetail>(`/api/marketplace/listings/${id}`),
  marketplaceListingStatus: (workspaceId: string, appId: string) =>
    request<MarketplaceListingStatus>(
      `/api/workspaces/${workspaceId}/applications/${appId}/marketplace/listing`,
    ),
  publishToMarketplace: (
    workspaceId: string,
    appId: string,
    input: { title: string; description?: string; category?: string },
  ) =>
    request<{ published: true }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/marketplace/publish`,
      json(input),
    ),
  unpublishFromMarketplace: (workspaceId: string, appId: string) =>
    request<void>(`/api/workspaces/${workspaceId}/applications/${appId}/marketplace/listing`, {
      method: "DELETE",
    }),
  installMarketplaceListing: (workspaceId: string, listingId: string) =>
    request<Application>(
      `/api/workspaces/${workspaceId}/marketplace/listings/${listingId}/install`,
      json({}),
    ),
  setDefaultPerspective: (workspaceId: string, appId: string, perspectiveId: string) =>
    request<{ id: string; isDefault: boolean }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/perspectives/${perspectiveId}/default`,
      json({}),
    ),
  recalculateType: (workspaceId: string, appId: string, typeId: string) =>
    request<{ scanned: number; updated: number }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/types/${typeId}/recalculate`,
      json({}),
    ),
  listCredentials: (workspaceId: string) =>
    request<
      {
        id: string;
        name: string;
        hint: string;
        extraHints: string[];
        keyCount: number;
        rateLimit: { max: number; windowSeconds: number; strategy?: string } | null;
        createdAt: string;
        updatedAt: string;
      }[]
    >(`/api/workspaces/${workspaceId}/credentials`),
  createCredential: (
    workspaceId: string,
    body: {
      name: string;
      secret: string;
      extraSecrets?: string[];
      rateLimit?: { max: number; windowSeconds: number; strategy?: string } | null;
    },
  ) =>
    request<{ id: string; name: string; hint: string }>(
      `/api/workspaces/${workspaceId}/credentials`,
      json(body),
    ),
  updateCredential: (
    workspaceId: string,
    credentialId: string,
    body: {
      secret?: string;
      extraSecrets?: string[];
      rateLimit?: { max: number; windowSeconds: number; strategy?: string } | null;
    },
  ) =>
    request<{ id: string; name: string; hint: string }>(
      `/api/workspaces/${workspaceId}/credentials/${credentialId}`,
      { ...json(body), method: "PUT" },
    ),
  deleteCredential: (workspaceId: string, credentialId: string) =>
    request<void>(`/api/workspaces/${workspaceId}/credentials/${credentialId}`, {
      method: "DELETE",
    }),
  formulaTrace: (
    workspaceId: string,
    appId: string,
    typeId: string,
    body: { formula?: string; tree?: unknown; entryId?: string },
  ) =>
    request<{
      value: unknown;
      steps: Record<string, unknown>;
      sample: { entryId: string | null; dummy: boolean };
    }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/types/${typeId}/formula-trace`,
      json(body),
    ),
  appSmtp: (workspaceId: string, appId: string) =>
    request<{
      configured: boolean;
      host?: string;
      port?: number;
      user?: string;
      hasPassword?: boolean;
    }>(`/api/workspaces/${workspaceId}/applications/${appId}/smtp`),
  setAppSmtp: (
    workspaceId: string,
    appId: string,
    input: { host: string; port: number; user: string; pass: string },
  ) =>
    request<{ configured: boolean }>(`/api/workspaces/${workspaceId}/applications/${appId}/smtp`, {
      method: "PUT",
      body: JSON.stringify(input),
    }),
  testAppSmtp: (workspaceId: string, appId: string) =>
    request<{ ok: boolean }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/smtp/test`,
      json({}),
    ),
  aiStatus: (workspaceId: string) => request<AiStatus>(`/api/workspaces/${workspaceId}/ai`),
  setAiConfig: (
    workspaceId: string,
    input: { provider: string; model: string; baseUrl?: string; apiKey?: string },
  ) =>
    request<AiStatus>(`/api/workspaces/${workspaceId}/ai`, {
      method: "PUT",
      body: JSON.stringify(input),
    }),
  clearAiConfig: (workspaceId: string) =>
    request<void>(`/api/workspaces/${workspaceId}/ai`, { method: "DELETE" }),
  aiGenerateApp: (workspaceId: string, prompt: string) =>
    request<{ definition: AppDefinition; model: string } & AiTier>(
      `/api/workspaces/${workspaceId}/ai/generate-app`,
      json({ prompt }),
    ),
  aiAsk: (workspaceId: string, appId: string, typeId: string, question: string) =>
    request<{ answer: string; records: number } & AiTier>(
      `/api/workspaces/${workspaceId}/applications/${appId}/ai/ask`,
      json({ typeId, question }),
    ),
  aiFormula: (workspaceId: string, appId: string, typeId: string, description: string) =>
    request<{ formula: string; preview: unknown } & AiTier>(
      `/api/workspaces/${workspaceId}/applications/${appId}/ai/formula`,
      json({ typeId, description }),
    ),
  aiSuggestFields: (workspaceId: string, appId: string, typeId: string) =>
    request<{ fields: { name: string; kind: string; config: Record<string, unknown> }[] } & AiTier>(
      `/api/workspaces/${workspaceId}/applications/${appId}/ai/suggest-fields`,
      json({ typeId }),
    ),
  /**
   * M37 phase 0 — tell the server what became of a suggestion.
   *
   * Refused server-side unless the deployment collects and this workspace
   * consented, so calling it unconditionally is safe: the server answers 204
   * and records nothing. Fire-and-forget at every call site — research
   * bookkeeping must never fail a real action.
   */
  reportAiOutcome: (
    workspaceId: string,
    event: {
      feature: "suggest-fields" | "generate-app" | "formula" | "csv-mapping";
      outcome: "accepted" | "edited" | "rejected";
      suggestion?: { kind: string; name: string };
      final?: { kind: string; name: string };
    },
  ) => request<void>(`/api/workspaces/${workspaceId}/ai/telemetry`, json(event)).catch(() => {}),
  aiCsvMapping: (
    workspaceId: string,
    appId: string,
    typeId: string,
    header: string[],
    sample: string[][],
  ) =>
    request<{ columns: (string | null)[] } & AiTier>(
      `/api/workspaces/${workspaceId}/applications/${appId}/ai/csv-mapping`,
      json({ typeId, header, sample }),
    ),
  globalSearch: (q: string) =>
    request<{
      hits: {
        kind: "app" | "table" | "entry";
        workspaceId: string;
        workspaceName: string;
        appId: string;
        appName: string;
        typeId?: string;
        tableName?: string;
        entryId?: string;
        label: string;
      }[];
    }>(`/api/search?q=${encodeURIComponent(q)}`),
  appCertification: (workspaceId: string, appId: string) =>
    request<{
      locked: boolean;
      lock: {
        level: "schema" | "full";
        digest: string;
        lockedBy: string;
        lockedAt: string;
        platformVersion: string | null;
      } | null;
      currentDigest: string;
      intact: boolean | null;
    }>(`/api/workspaces/${workspaceId}/applications/${appId}/certification`),
  lockApp: (workspaceId: string, appId: string, level: "schema" | "full") =>
    request<{ level: string; digest: string }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/lock`,
      json({ level }),
    ),
  unlockApp: (workspaceId: string, appId: string) =>
    request<void>(`/api/workspaces/${workspaceId}/applications/${appId}/lock`, {
      method: "DELETE",
    }),
  aiWorkflowDraft: (workspaceId: string, appId: string, description: string) =>
    request<{ workflow: Omit<Workflow, "id" | "enabled"> }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/ai/workflow`,
      json({ description }),
    ),

  types: (workspaceId: string, appId: string) =>
    request<TypeNode[]>(`/api/workspaces/${workspaceId}/applications/${appId}/types`).then(
      (nodes) => {
        rememberTables(
          appId,
          nodes.filter((node) => node.kind === OBJECT_KIND && node.parentId === null),
        );
        return nodes;
      },
    ),
  createType: (
    workspaceId: string,
    appId: string,
    input: {
      parentId?: string | null;
      kind: string;
      name: string;
      config?: Record<string, unknown>;
    },
  ) => request<TypeNode>(`/api/workspaces/${workspaceId}/applications/${appId}/types`, json(input)),
  updateType: (
    workspaceId: string,
    appId: string,
    typeId: string,
    input: { name?: string; config?: Record<string, unknown>; sortOrder?: number },
  ) =>
    request<TypeNode>(`/api/workspaces/${workspaceId}/applications/${appId}/types/${typeId}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  deleteType: (workspaceId: string, appId: string, typeId: string) =>
    request<void>(`/api/workspaces/${workspaceId}/applications/${appId}/types/${typeId}`, {
      method: "DELETE",
    }),
  /**
   * What Postgres says about each field's indexes right now, keyed by field id.
   *
   * Read from the catalog on every call rather than from anything stored, so
   * "indexing…" is the build actually in progress. The field editor polls this
   * while a build is running; see FieldIndexState.
   */
  fieldIndexes: (workspaceId: string, appId: string) =>
    request<Record<string, FieldIndexState>>(
      `/api/workspaces/${workspaceId}/applications/${appId}/field-indexes`,
    ),

  entries: (
    workspaceId: string,
    appId: string,
    typeId: string,
    q?: string,
    filters?: EntryFilter[],
    parentId?: string,
    limit?: number,
  ) => {
    const params = new URLSearchParams({ typeId });
    if (q) params.set("q", q);
    if (filters && filters.length > 0) params.set("filters", JSON.stringify(filters));
    if (parentId) params.set("parentId", parentId);
    if (limit) params.set("limit", String(limit));
    return request<Entry[]>(
      `/api/workspaces/${workspaceId}/applications/${appId}/entries?${params}`,
    );
  },
  /** Grouped aggregation — the pivot view's query. Sums are decimal strings. */
  places: (
    workspaceId: string,
    appId: string,
    query: { typeId: string; fieldId: string; colorFieldId?: string },
    filterTree?: FilterTree,
  ) => {
    const params = new URLSearchParams({ typeId: query.typeId, fieldId: query.fieldId });
    if (query.colorFieldId) params.set("colorFieldId", query.colorFieldId);
    if (filterTree && filterTree.conditions.length > 0)
      params.set("filterTree", JSON.stringify(filterTree));
    return request<{ places: MapPlace[]; truncated: boolean }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/entries/places?${params}`,
    );
  },
  compare: (
    workspaceId: string,
    appId: string,
    typeId: string,
    { all, fieldIds, ...query }: CompareParams,
    filterTree?: FilterTree,
  ) => {
    const params = new URLSearchParams({ typeId, fieldIds: fieldIds.join(",") });
    for (const [key, value] of Object.entries(query)) if (value) params.set(key, value);
    if (all) params.set("all", "1");
    if (filterTree && filterTree.conditions.length > 0)
      params.set("filterTree", JSON.stringify(filterTree));
    return request<CompareAnswer>(
      `/api/workspaces/${workspaceId}/applications/${appId}/entries/compare?${params}`,
    );
  },
  matrix: (
    workspaceId: string,
    appId: string,
    typeId: string,
    query: MatrixParams,
    filterTree?: FilterTree,
  ) => {
    const params = new URLSearchParams({ typeId });
    for (const [key, value] of Object.entries(query)) if (value) params.set(key, value);
    if (filterTree && filterTree.conditions.length > 0)
      params.set("filterTree", JSON.stringify(filterTree));
    return request<MatrixAnswer>(
      `/api/workspaces/${workspaceId}/applications/${appId}/entries/matrix?${params}`,
    );
  },
  mapServices: () => request<{ roads: boolean }>("/api/meta/map-tiles"),
  road: (
    workspaceId: string,
    appId: string,
    from: { lat: number; lng: number },
    to: { lat: number; lng: number },
  ) =>
    request<MapRoad>(
      `/api/workspaces/${workspaceId}/applications/${appId}/road?from=${from.lat},${from.lng}&to=${to.lat},${to.lng}`,
    ),
  aggregateEntries: (
    workspaceId: string,
    appId: string,
    typeId: string,
    groupBy: { fieldId: string; bucket?: "day" | "month" | "year" }[],
    measures: { fieldId: string; fn: "sum" | "avg" | "min" | "max" }[],
    filterTree?: FilterTree,
  ) => {
    const params = new URLSearchParams({
      typeId,
      groupBy: JSON.stringify(groupBy),
      measures: JSON.stringify(measures),
    });
    if (filterTree && filterTree.conditions.length > 0)
      params.set("filterTree", JSON.stringify(filterTree));
    return request<{
      groups: {
        key: Record<string, string | null>;
        count: number;
        measures: Record<string, string | null>;
      }[];
      truncated: boolean;
      refs?: Record<
        string,
        { labels: Record<string, string>; parentOf?: Record<string, string | null> }
      >;
    }>(`/api/workspaces/${workspaceId}/applications/${appId}/entries/aggregate?${params}`);
  },
  entriesResolved: (
    workspaceId: string,
    appId: string,
    typeId: string,
    q?: string,
    filters?: EntryFilter[],
    parentId?: string,
    limit?: number,
    match?: "all" | "any",
    sort?: { fieldId: string; dir: 1 | -1 }[],
    offset?: number,
    filterTree?: FilterTree,
    /**
     * Anything that does not fit the positional list, which is already eleven
     * deep. `ids` restricts to specific records — M62 P2's "show me the ones
     * with this issue", which cannot be a filter because validity is a plugin
     * predicate rather than a SQL one.
     */
    options?: { ids?: string[] },
  ) => {
    const params = new URLSearchParams({ typeId, resolve: "refs" });
    if (options?.ids) params.set("ids", options.ids.join(","));
    if (q) params.set("q", q);
    // A non-empty nested tree supersedes the flat filters + match.
    if (filterTree && filterTree.conditions.length > 0) {
      params.set("filterTree", JSON.stringify(filterTree));
    } else {
      if (filters && filters.length > 0) params.set("filters", JSON.stringify(filters));
      if (match === "any") params.set("match", "any");
    }
    if (sort && sort.length > 0) params.set("sort", JSON.stringify(sort));
    if (offset) params.set("offset", String(offset));
    if (parentId) params.set("parentId", parentId);
    if (limit) params.set("limit", String(limit));
    return request<ResolvedEntries>(
      `/api/workspaces/${workspaceId}/applications/${appId}/entries?${params}`,
    );
  },
  /**
   * M62 P2: which stored values no longer satisfy their field, grouped per
   * field and per rule. Bounded — past the scan cap `exact` is false and every
   * count is a lower bound (see `modules/entries/issues.ts`).
   */
  /**
   * M62 P2: what a not-yet-saved config edit would strand. Read-only — the
   * proposed config is examined, never stored.
   */
  configImpact: (
    workspaceId: string,
    appId: string,
    fieldId: string,
    config: Record<string, unknown>,
  ) =>
    request<ConfigImpact>(
      `/api/workspaces/${workspaceId}/applications/${appId}/types/${fieldId}/config-impact`,
      json({ config }),
    ),

  entryIssues: (workspaceId: string, appId: string, typeId: string) =>
    request<IssueReport>(
      `/api/workspaces/${workspaceId}/applications/${appId}/entries/issues?typeId=${typeId}`,
    ),

  /** B18 P2: ids of EVERY row matching the current query (select-all-matching). */
  entryIds: (
    workspaceId: string,
    appId: string,
    typeId: string,
    q?: string,
    filters?: EntryFilter[],
    parentId?: string,
    match?: "all" | "any",
    filterTree?: FilterTree,
    limit?: number,
  ) => {
    const params = new URLSearchParams({ typeId, idsOnly: "1" });
    if (q) params.set("q", q);
    if (filterTree && filterTree.conditions.length > 0) {
      params.set("filterTree", JSON.stringify(filterTree));
    } else {
      if (filters && filters.length > 0) params.set("filters", JSON.stringify(filters));
      if (match === "any") params.set("match", "any");
    }
    if (parentId) params.set("parentId", parentId);
    if (limit) params.set("limit", String(limit));
    return request<{ ids: string[]; total: number; totalIsExact?: boolean }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/entries?${params}`,
    );
  },
  entriesLookup: (workspaceId: string, appId: string, typeId: string, q: string) => {
    const params = new URLSearchParams({ typeId });
    if (q) params.set("q", q);
    return request<{ id: string; label: string }[]>(
      `/api/workspaces/${workspaceId}/applications/${appId}/entries-lookup?${params}`,
    );
  },
  // A record id alone no longer says which table to read: with one table per
  // type the server needs the type, and the client always has it (it is looking
  // at that table). See docs/DESIGN-STORAGE.md §10 Q3.
  entry: (workspaceId: string, appId: string, typeId: string, entryId: string) =>
    request<{ entry: Entry; refs: Record<string, string>; users: Record<string, string> }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}?typeId=${typeId}`,
    ),
  /** B15 — the record carrying this code, or `null` when nothing matches. */
  lookupByCode: (workspaceId: string, appId: string, typeId: string, code: string) =>
    request<{ entryId: string | null; typeId: string }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/types/${typeId}/lookup?code=${encodeURIComponent(code)}`,
    ),
  backlinks: (workspaceId: string, appId: string, typeId: string, entryId: string) =>
    request<BacklinkGroup[]>(
      `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}/backlinks?typeId=${typeId}`,
    ),
  createEntry: (
    workspaceId: string,
    appId: string,
    input: { typeId: string; parentId?: string; data: Record<string, unknown> },
  ) => request<Entry>(`/api/workspaces/${workspaceId}/applications/${appId}/entries`, json(input)),
  updateEntry: (
    workspaceId: string,
    appId: string,
    typeId: string,
    entryId: string,
    data: Record<string, unknown>,
    i18n?: Record<string, Record<string, unknown>>,
  ) =>
    request<Entry>(
      `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}?typeId=${typeId}`,
      {
        method: "PATCH",
        body: JSON.stringify({ data, ...(i18n ? { i18n } : {}) }),
      },
    ),
  /** B179 — give a record its number and fix it. */
  issueEntry: (workspaceId: string, appId: string, typeId: string, entryId: string) =>
    request<Entry>(
      `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}/issue?typeId=${typeId}`,
      { method: "POST" },
    ),
  /** Omit `typeId` for every perspective in the app (M60 P2's embed picker). */
  perspectives: (workspaceId: string, appId: string, typeId?: string) =>
    request<Perspective[]>(
      `/api/workspaces/${workspaceId}/applications/${appId}/perspectives${
        typeId ? `?typeId=${typeId}` : ""
      }`,
    ),
  createPerspective: (
    workspaceId: string,
    appId: string,
    input: { typeId: string; name: string; viewKind: string; config: Record<string, unknown> },
  ) =>
    request<Perspective>(
      `/api/workspaces/${workspaceId}/applications/${appId}/perspectives`,
      json(input),
    ),
  updatePerspective: (
    workspaceId: string,
    appId: string,
    perspectiveId: string,
    input: { name?: string; viewKind?: string; config?: Record<string, unknown> },
  ) =>
    request<Perspective>(
      `/api/workspaces/${workspaceId}/applications/${appId}/perspectives/${perspectiveId}`,
      { method: "PATCH", body: JSON.stringify(input) },
    ),
  /** Toggle workspace sharing (legacy `public` flag). */
  setPerspectiveShared: (
    workspaceId: string,
    appId: string,
    perspectiveId: string,
    shared: boolean,
  ) =>
    request<{ id: string; isShared: boolean }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/perspectives/${perspectiveId}/shared`,
      json({ shared }),
    ),
  sharePerspective: (workspaceId: string, appId: string, perspectiveId: string) =>
    request<{ token: string }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/perspectives/${perspectiveId}/share`,
      json({}),
    ),
  revokePerspectiveShare: (workspaceId: string, appId: string, perspectiveId: string) =>
    request<void>(
      `/api/workspaces/${workspaceId}/applications/${appId}/perspectives/${perspectiveId}/share`,
      { method: "DELETE" },
    ),
  /**
   * B27 — a published page, as a stranger sees it. `embeds` carries one token
   * per embed the workspace published in its own right; an embed missing from
   * it draws nothing.
   */
  publicPage: (token: string) =>
    request<{ title: string; body: string; embeds: Record<string, string>; look: AppLook }>(
      `/api/public/page/${token}`,
    ),
  /**
   * B27 P2 — the app's landing page, with no token. 404 when the app names
   * none, which is what an app without a front door looks like.
   */
  openAppLanding: (workspaceId: string, appId: string) =>
    request<{
      title: string;
      body: string;
      embeds: Record<string, string>;
      appName: string;
      appIcon: string | null;
      whiteLabel: boolean;
      look: AppLook;
    }>(`/api/open/${workspaceId}/${appId}/landing`),
  pageShare: (workspaceId: string, appId: string, pageId: string) =>
    request<{ token: string | null; createdAt: string | null }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/pages/${pageId}/share`,
    ),
  sharePage: (workspaceId: string, appId: string, pageId: string) =>
    request<{ token: string }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/pages/${pageId}/share`,
      { method: "POST" },
    ),
  revokePageShare: (workspaceId: string, appId: string, pageId: string) =>
    request<void>(`/api/workspaces/${workspaceId}/applications/${appId}/pages/${pageId}/share`, {
      method: "DELETE",
    }),
  publicPerspective: (token: string) =>
    request<{
      name: string;
      tableName: string;
      viewKind: string;
      /** B32 (legacy `wl`): the owning app asked for no platform attribution. */
      whiteLabel?: boolean;
      /** B180: what the owning app looks like. */
      look: AppLook;
      config: Record<string, unknown> & { filters?: EntryFilter[] };
      fields: TypeNode[];
      entries: Entry[];
      refs: Record<string, string>;
      users: Record<string, string>;
    }>(`/api/public/p/${token}`),
  deletePerspective: (workspaceId: string, appId: string, perspectiveId: string) =>
    request<void>(
      `/api/workspaces/${workspaceId}/applications/${appId}/perspectives/${perspectiveId}`,
      { method: "DELETE" },
    ),

  dashboards: (workspaceId: string, appId: string) =>
    request<Dashboard[]>(`/api/workspaces/${workspaceId}/applications/${appId}/dashboards`).then(
      (list) => {
        rememberDashboards(appId, list);
        return list;
      },
    ),
  createDashboard: (workspaceId: string, appId: string, input: { name: string }) =>
    request<Dashboard>(
      `/api/workspaces/${workspaceId}/applications/${appId}/dashboards`,
      json(input),
    ),
  updateDashboard: (
    workspaceId: string,
    appId: string,
    dashboardId: string,
    input: { name?: string; widgets?: DashboardWidget[] },
  ) =>
    request<Dashboard>(
      `/api/workspaces/${workspaceId}/applications/${appId}/dashboards/${dashboardId}`,
      { method: "PATCH", body: JSON.stringify(input) },
    ),
  stats: (
    workspaceId: string,
    appId: string,
    params: {
      typeId: string;
      agg: string;
      fieldId?: string;
      groupBy?: string;
      groupBy2?: string;
      groupUnit?: string;
      groupUnit2?: string;
      filters?: { fieldId: string; op: string; value?: unknown }[];
      sort?: "key" | "value";
      dir?: "asc" | "desc";
      limit?: number;
      binX?: string;
      binY?: string;
      bins?: number;
    },
  ) => {
    const search = new URLSearchParams({ typeId: params.typeId, agg: params.agg });
    if (params.fieldId) search.set("fieldId", params.fieldId);
    if (params.groupBy) search.set("groupBy", params.groupBy);
    if (params.groupBy2) search.set("groupBy2", params.groupBy2);
    if (params.groupUnit) search.set("groupUnit", params.groupUnit);
    if (params.groupUnit2) search.set("groupUnit2", params.groupUnit2);
    // M40 P3: the histogram's two numeric axes. Both or neither — the server
    // answers a lone one with a 400 rather than an ordinary aggregate.
    if (params.binX) search.set("binX", params.binX);
    if (params.binY) search.set("binY", params.binY);
    if (params.bins !== undefined) search.set("bins", String(params.bins));
    if (params.filters && params.filters.length > 0)
      search.set("filters", JSON.stringify(params.filters));
    if (params.sort) search.set("sort", params.sort);
    if (params.dir) search.set("dir", params.dir);
    if (params.limit !== undefined) search.set("limit", String(params.limit));
    return request<{ value: number } | { key: string; key2?: string; value: number }[]>(
      `/api/workspaces/${workspaceId}/applications/${appId}/stats?${search}`,
    );
  },
  /** B31 x/y series: raw multi-series points from the same stats endpoint. */
  statsSeries: (
    workspaceId: string,
    appId: string,
    params: {
      typeId: string;
      xFieldId: string;
      yFieldIds: string[];
      filters?: { fieldId: string; op: string; value?: unknown }[];
      limit?: number;
    },
  ) => {
    const search = new URLSearchParams({ typeId: params.typeId, x: params.xFieldId });
    search.set("y", JSON.stringify(params.yFieldIds));
    if (params.filters && params.filters.length > 0)
      search.set("filters", JSON.stringify(params.filters));
    if (params.limit !== undefined) search.set("limit", String(params.limit));
    return request<{
      xKind: "time" | "number";
      series: { label: string; points: [number | string, number][] }[];
    }>(`/api/workspaces/${workspaceId}/applications/${appId}/stats?${search}`);
  },

  /**
   * Upload one file, as deep in the tree as the caller can say where it
   * belongs: a record's file knows its app and table, an app icon knows only
   * its app, a workspace icon neither. The scope decides the storage path, so
   * passing what you know is what keeps a bucket legible later.
   */
  uploadFile: (
    workspaceId: string,
    file: File,
    scope?: { appId?: string; typeId?: string },
    options?: UploadOptions,
  ) => uploadOne(workspaceId, file, scope ?? {}, options),

  /** B58 — the browsers this account has signed in from, newest first. */
  devices: () =>
    request<
      {
        id: string;
        label: string;
        network: string | null;
        firstSeenAt: string;
        lastSeenAt: string;
      }[]
    >("/api/me/devices"),
  forgetDevice: (deviceId: string) =>
    request<{ ok: true }>(`/api/me/devices/${deviceId}`, { method: "DELETE" }),

  /**
   * B57 — whether this session still counts as recently verified, and what it
   * could verify with. Asked before a bulk-export link is followed, so the
   * refusal becomes a prompt instead of a tab full of JSON.
   */
  stepUpStatus: () =>
    request<{ required: boolean; fresh: boolean; methods: string[]; ttlMinutes: number }>(
      "/api/me/step-up",
    ),
  stepUpVerify: (proof: { password?: string; code?: string }) =>
    request<{ ok: true }>("/api/me/step-up", json(proof)),

  exportUrl: (workspaceId: string, appId: string, typeId: string, format = "csv") =>
    `/api/workspaces/${workspaceId}/applications/${appId}/export?typeId=${typeId}&format=${format}`,
  exportAppUrl: (workspaceId: string, appId: string, format = "csv") =>
    `/api/workspaces/${workspaceId}/applications/${appId}/export-app?format=${format}`,
  exporters: () => request<{ kind: string; label: string; app: boolean }[]>("/api/meta/exporters"),

  // M49 custom domains.
  domains: (workspaceId: string, appId: string) =>
    request<CustomDomain[]>(`/api/workspaces/${workspaceId}/applications/${appId}/domains`),
  claimDomain: (workspaceId: string, appId: string, domain: string) =>
    request<CustomDomain & { instructions: DomainInstructions }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/domains`,
      json({ domain }),
    ),
  verifyDomain: (workspaceId: string, appId: string, domainId: string) =>
    request<{ verified: boolean; method?: string; detail?: string }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/domains/${domainId}/verify`,
      json({}),
    ),
  deleteDomain: (workspaceId: string, appId: string, domainId: string) =>
    request<void>(`/api/workspaces/${workspaceId}/applications/${appId}/domains/${domainId}`, {
      method: "DELETE",
    }),
  // B109 — every domain of a workspace, and one for the workspace itself.
  workspaceDomains: (workspaceId: string) =>
    request<CustomDomain[]>(`/api/workspaces/${workspaceId}/domains`),
  claimWorkspaceDomain: (workspaceId: string, domain: string, appId: string | null) =>
    request<CustomDomain & { instructions: DomainInstructions }>(
      `/api/workspaces/${workspaceId}/domains`,
      json({ domain, appId }),
    ),
  /**
   * Verify or remove through the door the list came from: `scope` is an app's
   * id in app settings (whose editors may not be workspace admins) and
   * `"workspace"` in workspace settings.
   */
  verifyWorkspaceDomain: (workspaceId: string, domainId: string, scope: string) =>
    request<{ verified: boolean; method?: string; detail?: string }>(
      `${domainsBase(workspaceId, scope)}/${domainId}/verify`,
      json({}),
    ),
  deleteWorkspaceDomain: (workspaceId: string, domainId: string, scope: string) =>
    request<void>(`${domainsBase(workspaceId, scope)}/${domainId}`, { method: "DELETE" }),
  /**
   * What this host was pointed at, or null when it is not a custom domain —
   * the platform's own address, a domain not yet proved, one that lapsed.
   * Asked of the host the page is on, never of one a caller names.
   */
  hostTarget: async (): Promise<HostTarget | null> => {
    try {
      const found = await request<HostTarget & { matched: boolean }>(
        `/api/public/domain?host=${encodeURIComponent(window.location.host)}`,
      );
      return found.matched
        ? { workspaceId: found.workspaceId, appId: found.appId, publicPage: found.publicPage }
        : null;
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  },

  // M39 external data connectors.
  connectorKinds: () => request<ConnectorMeta[]>("/api/meta/connectors"),
  connectors: (workspaceId: string, appId: string, typeId: string) =>
    request<
      { id: string; kind: string; config: Record<string, unknown>; lastSyncAt: string | null }[]
    >(`/api/workspaces/${workspaceId}/applications/${appId}/connectors?typeId=${typeId}`),
  createConnector: (
    workspaceId: string,
    appId: string,
    input: { typeId: string; kind: string; config: Record<string, unknown> },
  ) => request(`/api/workspaces/${workspaceId}/applications/${appId}/connectors`, json(input)),
  // M39 P2: config.matchFieldId turns a repeat sync of the same value into an
  // update; config.schedule (a cron expression) syncs automatically. Merges
  // into the stored config, so this can set just one without re-sending both.
  updateConnector: (
    workspaceId: string,
    appId: string,
    connectorId: string,
    config: Record<string, unknown>,
  ) =>
    request(`/api/workspaces/${workspaceId}/applications/${appId}/connectors/${connectorId}`, {
      method: "PATCH",
      body: JSON.stringify({ config }),
    }),
  deleteConnector: (workspaceId: string, appId: string, connectorId: string) =>
    request<void>(
      `/api/workspaces/${workspaceId}/applications/${appId}/connectors/${connectorId}`,
      { method: "DELETE" },
    ),
  connectorColumns: (workspaceId: string, appId: string, connectorId: string) =>
    request<{ name: string; label?: string; writable: boolean }[]>(
      `/api/workspaces/${workspaceId}/applications/${appId}/connectors/${connectorId}/columns`,
    ),
  syncDirections: () => request<Record<string, SyncDirection[]>>("/api/meta/sync-directions"),
  syncConnector: (workspaceId: string, appId: string, connectorId: string, preview = false) =>
    request<SyncResult>(
      `/api/workspaces/${workspaceId}/applications/${appId}/connectors/${connectorId}/sync`,
      json(preview ? { preview } : {}),
    ),
  importRows: (
    workspaceId: string,
    appId: string,
    input: {
      typeId: string;
      columns: (string | null)[];
      rows: string[][];
      /** B19: per-column converter settings, aligned with columns. */
      columnOptions?: ({
        decimalComma?: boolean;
        dateFormat?: "dmy" | "mdy";
        split?: string;
      } | null)[];
      parentId?: string;
      parentColumn?: number;
    },
  ) =>
    request<ImportResult>(
      `/api/workspaces/${workspaceId}/applications/${appId}/import`,
      json(input),
    ),

  /**
   * What this deployment can trigger on and do (M44 P1 → M45): the editor
   * renders its pickers and per-step forms from these rather than a
   * hard-coded list, so an installed third-party action or trigger appears
   * with no UI change.
   */
  workflowActionKinds: () => request<WorkflowActionMeta[]>("/api/meta/workflow-actions"),
  workflowTriggerKinds: () => request<WorkflowTriggerMeta[]>("/api/meta/workflow-triggers"),

  workflows: (workspaceId: string, appId: string) =>
    request<Workflow[]>(`/api/workspaces/${workspaceId}/applications/${appId}/workflows`),
  createWorkflow: (
    workspaceId: string,
    appId: string,
    input: Omit<Workflow, "id" | "enabled"> & { enabled?: boolean },
  ) =>
    request<Workflow>(
      `/api/workspaces/${workspaceId}/applications/${appId}/workflows`,
      json(input),
    ),
  updateWorkflow: (
    workspaceId: string,
    appId: string,
    workflowId: string,
    input: Partial<Workflow>,
  ) =>
    request<Workflow>(
      `/api/workspaces/${workspaceId}/applications/${appId}/workflows/${workflowId}`,
      { method: "PATCH", body: JSON.stringify(input) },
    ),
  deleteWorkflow: (workspaceId: string, appId: string, workflowId: string) =>
    request<void>(`/api/workspaces/${workspaceId}/applications/${appId}/workflows/${workflowId}`, {
      method: "DELETE",
    }),
  /** `entry` pairs the record with its table — the server needs both to read it. */
  runWorkflow: (
    workspaceId: string,
    appId: string,
    workflowId: string,
    entry?: { typeId: string; entryId: string },
  ) =>
    request<{ ran: boolean; records?: number; truncated?: boolean }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/workflows/${workflowId}/run`,
      json(entry ?? {}),
    ),

  wizards: (workspaceId: string, appId: string) =>
    request<Wizard[]>(`/api/workspaces/${workspaceId}/applications/${appId}/wizards`),
  createWizard: (workspaceId: string, appId: string, input: Partial<Wizard> & { name: string }) =>
    request<Wizard>(`/api/workspaces/${workspaceId}/applications/${appId}/wizards`, json(input)),
  updateWizard: (workspaceId: string, appId: string, wizardId: string, input: Partial<Wizard>) =>
    request<Wizard>(`/api/workspaces/${workspaceId}/applications/${appId}/wizards/${wizardId}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  deleteWizard: (workspaceId: string, appId: string, wizardId: string) =>
    request<void>(`/api/workspaces/${workspaceId}/applications/${appId}/wizards/${wizardId}`, {
      method: "DELETE",
    }),
  wizardRuns: (workspaceId: string, appId: string, wizardId: string) =>
    request<WizardRun[]>(
      `/api/workspaces/${workspaceId}/applications/${appId}/wizards/${wizardId}/runs`,
    ),
  startWizardRun: (workspaceId: string, appId: string, wizardId: string) =>
    request<WizardRun>(
      `/api/workspaces/${workspaceId}/applications/${appId}/wizards/${wizardId}/runs`,
      json({}),
    ),
  resumeWizardRun: (workspaceId: string, appId: string, wizardId: string, runId: string) =>
    request<WizardRun>(
      `/api/workspaces/${workspaceId}/applications/${appId}/wizards/${wizardId}/runs/${runId}/resume`,
      json({}),
    ),
  advanceWizardRun: (
    workspaceId: string,
    appId: string,
    wizardId: string,
    runId: string,
    input: { stepId: string; entryId?: string },
  ) =>
    request<WizardRun>(
      `/api/workspaces/${workspaceId}/applications/${appId}/wizards/${wizardId}/runs/${runId}/advance`,
      json(input),
    ),
  cancelWizardRun: (workspaceId: string, appId: string, wizardId: string, runId: string) =>
    request<WizardRun>(
      `/api/workspaces/${workspaceId}/applications/${appId}/wizards/${wizardId}/runs/${runId}/cancel`,
      json({}),
    ),

  // B22 secondary emails.
  meEmails: () => request<MeEmail[]>("/api/me/emails"),
  addMeEmail: (email: string) => request<MeEmail>("/api/me/emails", json({ email })),
  removeMeEmail: (emailId: string) =>
    request<void>(`/api/me/emails/${emailId}`, { method: "DELETE" }),
  resendMeEmail: (emailId: string) =>
    request<{ ok: boolean }>(`/api/me/emails/${emailId}/resend`, json({})),
  makePrimaryEmail: (emailId: string) =>
    request<{ ok: boolean; primary: string }>(`/api/me/emails/${emailId}/primary`, json({})),

  members: (workspaceId: string) => request<Member[]>(`/api/workspaces/${workspaceId}/members`),

  /**
   * B42 — runtime-installed third-party plugins. The browser (not the server)
   * fetches the manifest URL on install; see `installPluginFromUrl` below.
   */
  workspacePlugins: (workspaceId: string) =>
    request<{ plugins: InstalledPlugin[] }>(`/api/workspaces/${workspaceId}/plugins`),
  /**
   * B6 P2 — SCIM directory connections. The token comes back exactly once,
   * from `createScimConnection`; nothing can read it again, because only its
   * hash is stored.
   */
  scimConnections: (workspaceId: string) =>
    request<{
      connections: {
        id: string;
        name: string;
        defaultRole: string;
        createdAt: string;
        lastUsedAt: string | null;
      }[];
    }>(`/api/workspaces/${workspaceId}/scim`).then((result) => result.connections),
  createScimConnection: (workspaceId: string, input: { name: string; defaultRole: string }) =>
    request<{ id: string; name: string; token: string }>(
      `/api/workspaces/${workspaceId}/scim`,
      json(input),
    ),
  revokeScimConnection: (workspaceId: string, connectionId: string) =>
    request<void>(`/api/workspaces/${workspaceId}/scim/${connectionId}`, { method: "DELETE" }),
  /**
   * B42 P2 — where this deployment points admins for installable plugins.
   * Only the URL: the browser fetches the catalogue itself, so the server
   * never makes an outbound request on an admin's behalf.
   */
  pluginCatalogueUrl: () =>
    request<{ url: string | null }>("/api/meta/plugin-catalogue").then((result) => result.url),
  installPlugin: (workspaceId: string, url: string, manifest: unknown) =>
    request<InstalledPlugin>(`/api/workspaces/${workspaceId}/plugins`, json({ url, manifest })),
  uninstallPlugin: (workspaceId: string, pluginId: string) =>
    request<{ ok: true }>(`/api/workspaces/${workspaceId}/plugins/${pluginId}`, {
      method: "DELETE",
    }),

  /**
   * M60 P2 — a record's comment thread. A page is a record, so the notebook
   * and the CRM use the same four calls.
   */
  comments: (workspaceId: string, appId: string, entryId: string, typeId: string) =>
    request<{ comments: Comment[] }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}/comments?typeId=${typeId}`,
    ).then((result) => result.comments),
  addComment: (
    workspaceId: string,
    appId: string,
    entryId: string,
    body: { typeId: string; body: string; parentId?: string },
  ) =>
    request<Comment>(
      `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}/comments`,
      { method: "POST", body: JSON.stringify(body) },
    ),
  resolveComment: (workspaceId: string, appId: string, commentId: string, resolved: boolean) =>
    request<Comment>(`/api/workspaces/${workspaceId}/applications/${appId}/comments/${commentId}`, {
      method: "PATCH",
      body: JSON.stringify({ resolved }),
    }),
  deleteComment: (workspaceId: string, appId: string, commentId: string) =>
    request<void>(`/api/workspaces/${workspaceId}/applications/${appId}/comments/${commentId}`, {
      method: "DELETE",
    }),
  timeline: (
    workspaceId: string,
    appId: string,
    entryId: string,
    query: { typeId: string; kinds?: string; before?: string },
  ) =>
    request<{ items: TimelineItem[]; next: string | null }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}/timeline?${new URLSearchParams(query)}`,
    ),
  linkedFrom: (workspaceId: string, appId: string, entryId: string, typeId: string) =>
    request<{ links: LinkedFrom[] }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}/linked-from?typeId=${typeId}`,
    ).then((result) => result.links),
  invitations: (workspaceId: string) =>
    request<Invitation[]>(`/api/workspaces/${workspaceId}/invitations`),
  invite: (workspaceId: string, input: { email: string; role?: string }) =>
    request<Invitation>(`/api/workspaces/${workspaceId}/invitations`, json(input)),
  setMemberRole: (workspaceId: string, userId: string, role: string) =>
    request<{ userId: string; role: string }>(`/api/workspaces/${workspaceId}/members/${userId}`, {
      method: "PATCH",
      body: JSON.stringify({ role }),
    }),
  removeMember: (workspaceId: string, userId: string) =>
    request<void>(`/api/workspaces/${workspaceId}/members/${userId}`, { method: "DELETE" }),

  // M56 custom roles + capabilities.
  capabilities: () => request<CapabilityDef[]>("/api/meta/capabilities"),
  customRoles: (workspaceId: string) =>
    request<CustomRole[]>(`/api/workspaces/${workspaceId}/roles`),
  capabilityScopes: (workspaceId: string) =>
    request<CapabilityScopeTarget[]>(`/api/workspaces/${workspaceId}/capability-scopes`),
  createCustomRole: (
    workspaceId: string,
    input: {
      name: string;
      baseRole: string;
      capabilities: string[];
      scopedCapabilities?: Record<string, string[]>;
    },
  ) => request<CustomRole>(`/api/workspaces/${workspaceId}/roles`, json(input)),
  updateCustomRole: (
    workspaceId: string,
    roleId: string,
    input: Partial<{
      name: string;
      baseRole: string;
      capabilities: string[];
      scopedCapabilities: Record<string, string[]>;
    }>,
  ) =>
    request<CustomRole>(`/api/workspaces/${workspaceId}/roles/${roleId}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  deleteCustomRole: (workspaceId: string, roleId: string) =>
    request<void>(`/api/workspaces/${workspaceId}/roles/${roleId}`, { method: "DELETE" }),
  setMemberCustomRole: (workspaceId: string, userId: string, customRoleId: string | null) =>
    request<void>(`/api/workspaces/${workspaceId}/members/${userId}/custom-role`, {
      method: "PATCH",
      body: JSON.stringify({ customRoleId }),
    }),
  revokeInvitation: (workspaceId: string, invitationId: string) =>
    request<void>(`/api/workspaces/${workspaceId}/invitations/${invitationId}`, {
      method: "DELETE",
    }),
  /**
   * What an invitation link says, readable WITHOUT a session — which is the
   * state most people who click one are in. The token arrived in an email
   * addressed to them and is the grant; accepting still needs an account.
   */
  invitationInfo: (token: string) =>
    request<{ workspaceName: string; role: string }>(`/api/public/invitation/${token}`),
  acceptInvitation: (token: string) =>
    request<{ workspaceId: string }>(`/api/invitations/${token}/accept`, json({})),
  /** B32: every invitation waiting on this account, across workspaces. */
  myInvitations: () => request<PendingInvitation[]>("/api/invitations"),
  declineInvitation: (token: string) =>
    request<void>(`/api/invitations/${token}/decline`, { method: "POST" }),

  /** B32: this account's own recent actions, newest first. */
  myActivity: (limit?: number) =>
    request<AccountActivity[]>(`/api/me/activity${limit ? `?limit=${limit}` : ""}`),

  /** B32: free text to the operators — the in-app widget and the exit prompt. */
  /**
   * B134 — asked by the platform's `/handover` page: may this browser be
   * sent back to that custom domain as me? `go` is where to send it; `ask`
   * is a question to put first, to somebody the domain does not know.
   */
  handover: (input: {
    domain: string;
    state: string;
    to: string;
    agreed?: boolean;
    /** B136 — hand a fresh proof over too; refused unless this session has one. */
    proof?: boolean;
  }) =>
    request<{ go: string } | { ask: { domain: string; email: string } }>(
      "/api/handover",
      json(input),
    ),

  sendFeedback: (input: { message: string; kind?: "general" | "exit"; context?: string }) =>
    request<{ ok: boolean }>("/api/feedback", json(input)),

  notifications: (options: { unread?: boolean; limit?: number } = {}) => {
    const query = new URLSearchParams();
    if (options.unread) query.set("unread", "1");
    if (options.limit) query.set("limit", String(options.limit));
    const suffix = query.toString();
    return request<Notification[]>(`/api/notifications${suffix ? `?${suffix}` : ""}`);
  },
  /** B32: answer a notification that came from a person. */
  replyToNotification: (notificationId: string, body: string) =>
    request<{ ok: boolean }>(`/api/notifications/${notificationId}/reply`, json({ body })),
  markNotificationRead: (notificationId: string) =>
    request<{ ok: boolean }>(`/api/notifications/${notificationId}/read`, json({})),
  markAllNotificationsRead: () => request<{ ok: boolean }>("/api/notifications/read-all", json({})),

  entryHistory: (workspaceId: string, appId: string, entryId: string) =>
    request<
      {
        id: string;
        action: string;
        changedAt: string;
        changedByLabel: string;
        /** B153, B154: who made it, when not a person: the label is then its name, if it has one. */
        changedByKind: "person" | "automation" | "connector" | "webhook" | "form" | "system";
        /** B142: the custom domain the change was made through, if any. */
        viaDomain: string | null;
        data: Record<string, unknown>;
      }[]
    >(`/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}/history`),
  restoreEntry: (workspaceId: string, appId: string, entryId: string, historyId: string) =>
    request<Entry>(
      `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}/restore/${historyId}`,
      json({}),
    ),
  /**
   * #12 P2 — who is on one screen (a table, or one record of it). The place
   * is derived server-side from these ids; the client never names it.
   */
  placePresence: (workspaceId: string, appId: string, typeId: string, entryId?: string | null) =>
    request<{ viewers: string[] }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/presence?typeId=${typeId}${
        entryId ? `&entryId=${entryId}` : ""
      }`,
    ),
  enterPlace: (workspaceId: string, appId: string, typeId: string, entryId?: string | null) =>
    request<{ viewers: string[] }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/presence?typeId=${typeId}${
        entryId ? `&entryId=${entryId}` : ""
      }`,
      json({}),
    ),
  leavePlace: (workspaceId: string, appId: string, typeId: string, entryId?: string | null) =>
    request<void>(
      `/api/workspaces/${workspaceId}/applications/${appId}/presence?typeId=${typeId}${
        entryId ? `&entryId=${entryId}` : ""
      }`,
      { method: "DELETE" },
    ),

  presence: (workspaceId: string) =>
    request<{ online: string[] }>(`/api/workspaces/${workspaceId}/presence`),
  acquireLock: (workspaceId: string, appId: string, typeId: string, entryId: string) =>
    request<{ holderId: string; acquired: boolean }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}/lock?typeId=${typeId}`,
      json({}),
    ),
  releaseLock: (workspaceId: string, appId: string, typeId: string, entryId: string) =>
    request<void>(
      `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}/lock?typeId=${typeId}`,
      { method: "DELETE" },
    ),
  // M48 external end-user portals.
  portalSignup: (
    workspaceId: string,
    appId: string,
    input: { name: string; email: string; password: string },
  ) =>
    // `pending: true` = the out-of-band flow ran: no session was created and a
    // verification link was emailed instead (see portalMeta).
    request<{ ok: boolean; name: string; pending?: boolean }>(
      `/api/portal/${workspaceId}/${appId}/signup`,
      json(input),
    ),
  /**
   * What the portal's front door needs before there is a session: how sign-up
   * behaves on this deployment ("verify-email" is the secure flow), and which
   * app this is. `portal: false` means there is nothing here to sign in to,
   * and then the app's own details are withheld.
   */
  portalMeta: (workspaceId: string, appId: string) =>
    request<{
      mode: "verify-email" | "instant";
      magicLink: boolean;
      /** B28: the OAuth providers this deployment offers portal end-users. */
      social: string[];
      portal: boolean;
      /** Whether this app accepts sign-ups — false means log-in only. */
      signup: boolean;
      name?: string;
      look?: AppLook;
    }>(`/api/portal/${workspaceId}/${appId}/meta`),
  /** Passwordless sign-in: always a neutral 202 ("check your inbox"). */
  portalMagicLink: (workspaceId: string, appId: string, input: { email: string; name?: string }) =>
    request<{ ok: boolean; pending: boolean }>(
      `/api/portal/${workspaceId}/${appId}/magic-link`,
      json(input),
    ),
  /** Claim portal access after a magic-link sign-in (signup-enabled apps). */
  portalClaim: (workspaceId: string, appId: string) =>
    request<{ ok: boolean }>(`/api/portal/${workspaceId}/${appId}/claim`, json({})),
  /** M60 — the pages this portal offers, in the maker's order. */
  portalPages: (workspaceId: string, appId: string) =>
    request<{ pages: { id: string; title: string }[] }>(
      `/api/portal/${workspaceId}/${appId}/pages`,
    ).then((result) => result.pages),
  portalPage: (workspaceId: string, appId: string, pageId: string) =>
    request<{ title: string; body: string; embeds: Record<string, string> }>(
      `/api/portal/${workspaceId}/${appId}/pages/${pageId}`,
    ),
  portalMe: (workspaceId: string, appId: string) =>
    request<{
      appName: string;
      appConfig: AppConfig;
      verified: boolean;
      /** M58 P2: the app's declared content languages, and my stored choice. */
      contentLangs: string[];
      lang: string | null;
      tables: {
        id: string;
        name: string;
        access: "own" | "filter" | "all";
        submit: boolean;
        fields: TypeNode[];
      }[];
    }>(`/api/portal/${workspaceId}/${appId}/me`),
  /** M58 P2: remember my content language for this portal (null = default). */
  setPortalLang: (workspaceId: string, appId: string, lang: string | null) =>
    request<{ lang: string | null }>(`/api/portal/${workspaceId}/${appId}/lang`, {
      method: "PUT",
      body: JSON.stringify({ lang }),
    }),
  /** M48 — everything this app holds about me (GDPR art. 15/20). */
  portalExport: (workspaceId: string, appId: string) =>
    request<Record<string, unknown>>(`/api/portal/${workspaceId}/${appId}/export`),
  /** M48 — end my relationship with this app (GDPR art. 17). */
  erasePortalMe: (workspaceId: string, appId: string) =>
    request<{ mode: "detach" | "delete"; records: number; app: string; note: string }>(
      `/api/portal/${workspaceId}/${appId}/me`,
      { method: "DELETE" },
    ),
  // Maker side (admin+): who holds portal access, and revoking it.
  portalUsers: (workspaceId: string, appId: string) =>
    request<
      {
        userId: string;
        name: string;
        email: string;
        emailVerified: boolean;
        grantedAt: string;
        /** M48: the organisation this end-user is in, and their role in it. */
        orgId: string | null;
        role: string;
      }[]
    >(`/api/workspaces/${workspaceId}/applications/${appId}/portal-users`),
  /** M48 — the organisations this app's portal knows (maker side). */
  portalOrgs: (workspaceId: string, appId: string) =>
    request<{ id: string; name: string; createdAt: string }[]>(
      `/api/workspaces/${workspaceId}/applications/${appId}/portal-orgs`,
    ),
  createPortalOrg: (workspaceId: string, appId: string, name: string) =>
    request<{ id: string; name: string }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/portal-orgs`,
      json({ name }),
    ),
  deletePortalOrg: (workspaceId: string, appId: string, orgId: string) =>
    request<void>(`/api/workspaces/${workspaceId}/applications/${appId}/portal-orgs/${orgId}`, {
      method: "DELETE",
    }),
  /** M48 — put an end-user in an organisation, and set their role in it. */
  setPortalGrant: (
    workspaceId: string,
    appId: string,
    userId: string,
    patch: { orgId?: string | null; role?: "admin" | "member" },
  ) =>
    request<{ orgId: string | null; role: string }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/portal-users/${userId}`,
      { method: "PATCH", body: JSON.stringify(patch) },
    ),
  /**
   * B147 — who has been invited to this app's portal and has not arrived,
   * where the portal is, and whether this deployment can write to them.
   */
  portalInvitations: (workspaceId: string, appId: string) =>
    request<{
      /** False when the app shows nothing in a portal: there is nowhere to invite to. */
      portal: boolean;
      /** The portal as its customers reach it, on the workspace's domain if it has one. */
      address: string | null;
      mail: boolean;
      max: number;
      invitations: PortalInvitation[];
    }>(`/api/workspaces/${workspaceId}/applications/${appId}/portal-invitations`),
  /** B147 — invite the addresses in a typed or pasted list. */
  invitePortalUsers: (
    workspaceId: string,
    appId: string,
    input: { addresses: string; orgId?: string | null; role?: "admin" | "member" },
  ) =>
    request<PortalInviteResult>(
      `/api/workspaces/${workspaceId}/applications/${appId}/portal-invitations`,
      json(input),
    ),
  revokePortalInvitation: (workspaceId: string, appId: string, invitationId: string) =>
    request<void>(
      `/api/workspaces/${workspaceId}/applications/${appId}/portal-invitations/${invitationId}`,
      { method: "DELETE" },
    ),
  resendPortalInvitation: (workspaceId: string, appId: string, invitationId: string) =>
    request<{ ok: boolean }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/portal-invitations/${invitationId}/send`,
      json({}),
    ),
  /** M48 — my organisation's people (portal side, org admins only). */
  portalOrgMembers: (workspaceId: string, appId: string) =>
    request<{
      org: { id: string; name: string };
      members: { userId: string; name: string; email: string; role: string }[];
    }>(`/api/portal/${workspaceId}/${appId}/org`),
  revokePortalUser: (workspaceId: string, appId: string, userId: string) =>
    request<void>(`/api/workspaces/${workspaceId}/applications/${appId}/portal-users/${userId}`, {
      method: "DELETE",
    }),
  portalEntries: (workspaceId: string, appId: string, typeId: string) =>
    request<Entry[]>(`/api/portal/${workspaceId}/${appId}/entries?typeId=${typeId}`),
  portalCreateEntry: (
    workspaceId: string,
    appId: string,
    input: { typeId: string; data: Record<string, unknown> },
  ) => request<Entry>(`/api/portal/${workspaceId}/${appId}/entries`, json(input)),
  portalUpdateEntry: (
    workspaceId: string,
    appId: string,
    typeId: string,
    entryId: string,
    data: Record<string, unknown>,
  ) =>
    request<Entry>(`/api/portal/${workspaceId}/${appId}/entries/${entryId}?typeId=${typeId}`, {
      method: "PATCH",
      body: JSON.stringify({ data }),
    }),

  // Field-level edit locks (legacy fieldLocker).
  entryFieldLocks: (workspaceId: string, appId: string, typeId: string, entryId: string) =>
    request<{ locks: Record<string, string> }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}/field-locks?typeId=${typeId}`,
    ),
  acquireFieldLock: (
    workspaceId: string,
    appId: string,
    typeId: string,
    entryId: string,
    fieldId: string,
  ) =>
    request<{ holderId: string; acquired: boolean }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}/fields/${fieldId}/lock?typeId=${typeId}`,
      json({}),
    ),
  releaseFieldLock: (
    workspaceId: string,
    appId: string,
    typeId: string,
    entryId: string,
    fieldId: string,
  ) =>
    request<void>(
      `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}/fields/${fieldId}/lock?typeId=${typeId}`,
      { method: "DELETE" },
    ),
  /**
   * B47 — who is in this app and what they hold (admin+). The server scopes
   * it to the app's own tables, so this never shows a neighbouring app's
   * editors even though both stores are keyed by workspace.
   */
  appActivity: (workspaceId: string, appId: string) =>
    request<{
      locks: {
        typeId: string;
        typeName: string;
        entryId: string;
        fieldId: string;
        holderId: string;
        expiresInMs: number;
      }[];
      viewers: { typeId: string; typeName: string; entryId: string | null; userId: string }[];
    }>(`/api/workspaces/${workspaceId}/applications/${appId}/activity`),
  forceReleaseFieldLock: (
    workspaceId: string,
    appId: string,
    typeId: string,
    entryId: string,
    fieldId: string,
  ) =>
    request<{ released: boolean; holderId: string | null }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}/fields/${fieldId}/lock/force?typeId=${typeId}`,
      { method: "DELETE" },
    ),
  castVote: (
    workspaceId: string,
    appId: string,
    typeId: string,
    entryId: string,
    fieldId: string,
    value: number,
  ) =>
    request<{ total: number; myVote: number }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}/votes/${fieldId}?typeId=${typeId}`,
      { method: "PUT", body: JSON.stringify({ value }) },
    ),
  /** What I have voted on this record, by field. Never anybody else's (B105). */
  myVotes: (workspaceId: string, appId: string, typeId: string, entryId: string) =>
    request<Record<string, number>>(
      `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}/votes?typeId=${typeId}`,
    ),
  bulkUpdate: (
    workspaceId: string,
    appId: string,
    typeId: string,
    ids: string[],
    data: Record<string, unknown>,
  ) =>
    request<{ updated: number; failed: number; errors: { id: string; messages: string[] }[] }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/entries/bulk-update`,
      json({ typeId, ids, data }),
    ),
  bulkDelete: (workspaceId: string, appId: string, typeId: string, ids: string[]) =>
    request<{ deleted: number }>(
      `/api/workspaces/${workspaceId}/applications/${appId}/entries/bulk-delete`,
      json({ typeId, ids }),
    ),
  emailEntries: (
    workspaceId: string,
    appId: string,
    input: {
      typeId: string;
      ids: string[];
      emailFieldId: string;
      subject: string;
      body: string;
      html?: boolean;
      grouped?: boolean;
      files?: { url: string; name: string; mime?: string }[];
      fileFieldIds?: string[];
    },
  ) =>
    request<{
      sent: number;
      skipped: number;
      failed?: number;
      errors?: { to: string; message: string }[];
      via?: "app-smtp" | "platform";
    }>(`/api/workspaces/${workspaceId}/applications/${appId}/entries/email`, json(input)),

  deleteEntry: (workspaceId: string, appId: string, typeId: string, entryId: string) =>
    request<void>(
      `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}?typeId=${typeId}`,
      { method: "DELETE" },
    ),
  /** B32: renumber a manual-order field over the given ids, atomically. */
  reorderEntries: (
    workspaceId: string,
    appId: string,
    typeId: string,
    fieldId: string,
    orderedIds: string[],
  ) =>
    request<void>(
      `/api/workspaces/${workspaceId}/applications/${appId}/types/${typeId}/reorder`,
      json({ fieldId, orderedIds }),
    ),
};

/** Container kind in the types tree (mirrors @simitless/core). */
export const OBJECT_KIND = "object";

/** M60 notebook page container kind in the types tree (mirrors @simitless/core). */
export const PAGE_KIND = "page";

export function slugify(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
