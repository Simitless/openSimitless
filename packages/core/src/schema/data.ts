/**
 * Data-plane schema: everything that lives in a workspace's (possibly
 * dedicated) data database — applications, user-defined schemas ("types"),
 * and the entries themselves.
 *
 * The authoritative DDL lives in apps/server/src/db/migrations/data/.
 * Partitioning of `entries` and its generated `search` tsvector column are
 * expressed there in raw SQL; these definitions are for query building.
 */
import { boolean, integer, jsonb, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
import { newId } from "../ids";

export const applications = pgTable("applications", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("application")),
  workspaceId: text("workspace_id").notNull(),
  slug: text("slug").notNull(),
  /** Prior slugs kept for redirects when the slug is changed (legacy `pastid`). */
  pastSlugs: jsonb("past_slugs").notNull().default([]),
  name: text("name").notNull(),
  icon: jsonb("icon"),
  /** Per-app SMTP {host, port, user, pass} — emails from records sent as the user (M22). */
  smtp: jsonb("smtp"),
  /** Publicly reachable at /open/:ws/:appId (legacy open apps). */
  open: boolean("open").notNull().default(false),
  openPassphrase: text("open_passphrase"),
  /** Guests may submit new records through the public page. */
  openSubmit: boolean("open_submit").notNull().default(false),
  /** NULL = all members; array of user ids = only they (+ admins). */
  restrictedTo: jsonb("restricted_to"),
  /** Per-app stylesheet injected into the app + public pages (M27). */
  customCss: text("custom_css"),
  /** M41 lock attestation: {level, digest, lockedBy, lockedAt, platformVersion, sha}. */
  lockState: jsonb("lock_state"),
  /** M44 app main view: {kind, config} — the landing arrangement; NULL = "lists". */
  mainView: jsonb("main_view"),
  /** M52 app-edition options bag: description, brandColor, hide* toggles,
   * termsUrl, welcomeMessage, collectUserData. NULL = defaults. */
  config: jsonb("config"),
  /** Category labels for grouping/filtering a workspace's app list (array of strings). */
  labels: jsonb("labels").notNull().default([]),
  /** Who created the app (audit + the per-user app cap). NULL for pre-M-labels rows. */
  createdBy: text("created_by"),
  /** Who last modified the app (legacy `modby`). */
  updatedBy: text("updated_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * A node in a user-defined schema tree (the "Types" system from
 * simitless-pro). kind = "object" is a container; every other kind must be
 * a field type registered in the plugin registry ("text", "number", …).
 */
export const types = pgTable("types", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("type")),
  workspaceId: text("workspace_id").notNull(),
  appId: text("app_id").notNull(),
  parentId: text("parent_id"),
  kind: text("kind").notNull(),
  name: text("name").notNull(),
  config: jsonb("config").notNull().default({}),
  /**
   * M61: the short key this field's values are stored under in `entries.data`
   * (`a`, `b`, … `aa`). JSONB repeats key names in every row, so storing by
   * the 28-character field id spent about half the table on the same strings.
   * NULL for tables (`kind: "object"`), which hold no values of their own.
   * Unique within a parent table, and never reused once issued.
   */
  storageKey: text("storage_key"),
  sortOrder: integer("sort_order").notNull().default(0),
  /** Who created this type/field (legacy `by`). */
  createdBy: text("created_by"),
  /** Who last modified this type/field (legacy `modby`). */
  updatedBy: text("updated_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Records live in **one table per type**, not here.
 *
 * There is deliberately no `entries` export. Every record query names
 * `entryTableFor(typeId)` (apps/server/src/modules/entries/entryTable.ts), and
 * removing the shared binding is what made the compiler — rather than grep —
 * enumerate the 84 statements that had to move (DESIGN-STORAGE.md §9b). It is
 * left removed for the same reason: a query that reaches for a shared table
 * cannot be written by accident, because there is nothing to reach for.
 *
 * Migration `0031_entries_per_type.sql` moved the rows and dropped the table.
 * `entries_history` below is unaffected — §6 keeps history as one table per
 * workspace, `type_id` column and all.
 */

/** Saved views over a type: view kind + display config + filters. */
export const perspectives = pgTable("perspectives", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("perspective")),
  workspaceId: text("workspace_id").notNull(),
  appId: text("app_id").notNull(),
  typeId: text("type_id").notNull(),
  name: text("name").notNull(),
  viewKind: text("view_kind").notNull().default("table"),
  config: jsonb("config").notNull().default({}),
  /** Opens by default for its table (legacy defaultPerspective). */
  isDefault: boolean("is_default").notNull().default(false),
  /** Owner (legacy `by`); NULL for pre-ownership perspectives (visible to all). */
  createdBy: text("created_by"),
  /** Shared to every workspace member (legacy `public`), not just the owner. */
  isShared: boolean("is_shared").notNull().default(false),
  /** Who last modified the perspective (legacy `modby`). */
  updatedBy: text("updated_by"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Document templates (legacy transformmodels): HTML rendered per record. */
export const docTemplates = pgTable("doc_templates", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("docTemplate")),
  workspaceId: text("workspace_id").notNull(),
  appId: text("app_id").notNull(),
  typeId: text("type_id").notNull(),
  name: text("name").notNull(),
  body: text("body").notNull().default(""),
  /** Who created the template (legacy `by`). */
  createdBy: text("created_by"),
  /** Who last modified the template (legacy `modby`). */
  updatedBy: text("updated_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Audit trail: snapshot of an entry's data before each write. */
export const entriesHistory = pgTable("entries_history", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("entryHistory")),
  workspaceId: text("workspace_id").notNull(),
  entryId: text("entry_id").notNull(),
  typeId: text("type_id").notNull(),
  action: text("action").notNull(),
  data: jsonb("data").notNull().$type<StoredData>(),
  changedBy: text("changed_by"),
  /**
   * B142 — the custom domain the session that made this change was made on.
   * Beside the chain, not in it: `chain_hash` covers the data.
   */
  viaDomain: text("via_domain"),
  /** M41 tamper-evidence: sha256(prev chain_hash || row), chained per workspace. */
  chainHash: text("chain_hash"),
  changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Configuration version trail: a snapshot of the app's portable definition on
 * every config write. What entries_history is to record data, this is to the
 * app's configuration — diff, restore, and (with chain_hash) tamper evidence.
 */
export const configHistory = pgTable("config_history", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("configHistory")),
  workspaceId: text("workspace_id").notNull(),
  appId: text("app_id").notNull(),
  /** What triggered it, e.g. "type.created", "workflow.updated". */
  action: text("action").notNull(),
  /** Canonical digest of `definition` (same function as the M41 attestation). */
  digest: text("digest").notNull(),
  definition: jsonb("definition").notNull(),
  changedBy: text("changed_by"),
  /** sha256(previous chain_hash || row), chained per app. */
  chainHash: text("chain_hash"),
  changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Outbound webhook results (legacy webhookslogs). */
export const webhooksLog = pgTable("webhooks_log", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("webhookLog")),
  workspaceId: text("workspace_id").notNull(),
  appId: text("app_id").notNull(),
  workflowName: text("workflow_name").notNull(),
  url: text("url").notNull(),
  status: integer("status"),
  error: text("error"),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * M60 P2 — comments on a record.
 *
 * On a *record*, not on a page, because a page **is** a record (`PAGE_KIND`),
 * so writing this once gives both. Shaped like `entries_history` for the same
 * reason: one table per workspace carrying the `type_id`, since M61 gave every
 * type its own table and an entry id alone no longer says where its record
 * lives.
 *
 * Not a sub-table of records, which is the other obvious home and the one
 * legacy's discussion view uses. A comment is metadata about a record rather
 * than data belonging to the app: it must not appear in the schema designer,
 * count against the record quota, or show up in an export of the table's data.
 */
export const entryComments = pgTable("entry_comments", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("comment")),
  workspaceId: text("workspace_id").notNull(),
  appId: text("app_id").notNull(),
  typeId: text("type_id").notNull(),
  entryId: text("entry_id").notNull(),
  /**
   * One level of replies, and deliberately only one. A thread that nests
   * without limit renders as a staircase and reads worse than the flat list it
   * replaced; the reply-to-a-reply case is served by mentioning the person.
   */
  parentId: text("parent_id"),
  /** Plain text, with `@[label](kind:id)` mention tokens — see `mentions.ts`. */
  body: text("body").notNull(),
  authorId: text("author_id"),
  /** Set when somebody marks the thread dealt with; the comment is kept. */
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  resolvedBy: text("resolved_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** B168 — the emails a record was part of; see `0041_entry_emails.sql`. */
export const entryEmails = pgTable("entry_emails", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("entryEmail")),
  workspaceId: text("workspace_id").notNull(),
  appId: text("app_id").notNull(),
  typeId: text("type_id").notNull(),
  entryId: text("entry_id").notNull(),
  recipient: text("recipient").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  /** The attached files' names. */
  files: jsonb("files").notNull().default([]).$type<string[]>(),
  status: text("status").notNull().$type<"sent" | "logged" | "failed">(),
  error: text("error"),
  /** A person's id or a workflow's, as `entries_history.changed_by` is. */
  sentBy: text("sent_by"),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * M60 P2 — what points at a record: the index behind "linked from".
 *
 * A backlink is the half of a reference the reference itself does not carry. A
 * page body holding `<div data-embed="record" …>` knows where it points; the
 * record it points at knows nothing, and finding out means asking every table
 * in the app whether any of its rows mention this id. Since M61 that is a scan
 * per type, so the answer is written down when the reference is written rather
 * than searched for when somebody asks.
 *
 * **Derived, never authoritative.** Every row here restates something already
 * stored in a body or a comment — the same relationship `entry_history` has to
 * the record, or the orphan-object marks have to the files. A row that goes
 * missing costs a backlink, not data, and `rebuildEntryLinks` recomputes the
 * lot from the bodies that are the truth.
 *
 * The source is identified in two parts on purpose: `source_entry_id` is the
 * record a reader would be sent to, and `source_comment_id` says the reference
 * was made *about* that record rather than in it. Both are needed — "the
 * runbook links here" and "somebody mentioned this in a comment on the runbook"
 * are different sentences, and the second one is not a link on the page.
 */
export const entryLinks = pgTable("entry_links", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("entryLink")),
  workspaceId: text("workspace_id").notNull(),
  appId: text("app_id").notNull(),
  /** The record the reference was written on or about. */
  sourceEntryId: text("source_entry_id").notNull(),
  sourceTypeId: text("source_type_id").notNull(),
  /** Set when the reference is a comment's `@`-mention rather than a body's embed. */
  sourceCommentId: text("source_comment_id"),
  targetEntryId: text("target_entry_id").notNull(),
  /** M61: an entry id alone does not say which table holds the record. */
  targetTypeId: text("target_type_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Each person's current vote on a record's vote field. The record itself
 * holds the tally. `voter` is a keyed hash, not an account id
 * (apps/server/src/modules/votes.ts, B105).
 */
export const entryVotes = pgTable(
  "entry_votes",
  {
    workspaceId: text("workspace_id").notNull(),
    entryId: text("entry_id").notNull(),
    fieldId: text("field_id").notNull(),
    voter: text("voter").notNull(),
    value: integer("value").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.entryId, table.fieldId, table.voter] }),
  ],
);

/** Workflow definitions: a trigger fires a list of actions. */
export const workflows = pgTable("workflows", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("workflow")),
  workspaceId: text("workspace_id").notNull(),
  appId: text("app_id").notNull(),
  name: text("name").notNull(),
  enabled: boolean("enabled").notNull().default(true),
  trigger: jsonb("trigger").notNull().default({ kind: "manual" }),
  actions: jsonb("actions").notNull().default([]),
  /** Who last modified the workflow (legacy `modby`). */
  /** Who created this (legacy `by`). */
  createdBy: text("created_by"),
  updatedBy: text("updated_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * M57 guided wizards — the *actual* legacy workflow feature (human-guided
 * ordered form steps), distinct from the automation `workflows` above.
 * Steps live inline as an ordered jsonb array (see `wizardStepSchema`).
 */
export const wizards = pgTable("wizards", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("wizard")),
  workspaceId: text("workspace_id").notNull(),
  appId: text("app_id").notNull(),
  name: text("name").notNull(),
  /** Legacy `workflow.active`: inactive wizards can't be started. */
  enabled: boolean("enabled").notNull().default(true),
  /** Shown before the first step (legacy welcome text). */
  welcomeText: text("welcome_text"),
  /** Shown after the last step (legacy exit text). */
  exitText: text("exit_text"),
  steps: jsonb("steps").notNull().default([]),
  /**
   * M57 P2 — per-wizard start/cancel restriction (M26 `restrictedTo`
   * precedent): NULL = every member holding the workspace-wide
   * `wizard.start`/`wizard.cancel` capability may start/cancel this wizard's
   * runs; an array of user ids narrows that to just them (+ admins).
   */
  restrictedTo: jsonb("restricted_to"),
  createdBy: text("created_by"),
  updatedBy: text("updated_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * One execution of a wizard (legacy `workflow_run`): the journal of which
 * steps ran, what they produced, and where the runner currently is.
 * Cancelling keeps `currentStep` (legacy behaviour) so the journal stays
 * honest about where the run stopped.
 */
export const wizardRuns = pgTable("wizard_runs", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("wizardRun")),
  workspaceId: text("workspace_id").notNull(),
  appId: text("app_id").notNull(),
  wizardId: text("wizard_id").notNull(),
  status: text("status").notNull().default("active"), // active | done | cancelled
  /** Index into the wizard's steps array of the next step to run. */
  currentStep: integer("current_step").notNull().default(0),
  /** Journal: [{stepId, entryId, doneBy, doneAt}] in execution order. */
  execOrder: jsonb("exec_order").notNull().default([]),
  startedBy: text("started_by"),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
});

/** M39 external data connectors: pull rows from an external source into a type. */
export const connectors = pgTable("connectors", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("connector")),
  workspaceId: text("workspace_id").notNull(),
  appId: text("app_id").notNull(),
  typeId: text("type_id").notNull(),
  /** ConnectorPlugin kind, e.g. "http-json". */
  kind: text("kind").notNull(),
  /** Source config (url, arrayPath, …) — interpreted by the plugin. */
  config: jsonb("config").notNull().default({}),
  lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
  /** Who created this (legacy `by`). */
  createdBy: text("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  /** Who last changed it (legacy `mod_by`). */
  updatedBy: text("updated_by"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** B173 — which record here is which record there, for a connector that writes both ways. */
export const connectorLinks = pgTable(
  "connector_links",
  {
    connectorId: text("connector_id").notNull(),
    remoteId: text("remote_id").notNull(),
    entryId: text("entry_id").notNull(),
    /** Field id → the digests of [here, there] when the two last agreed. */
    agreed: jsonb("agreed").notNull().default({}).$type<Record<string, [string, string]>>(),
    gone: text("gone").$type<"here" | "there">(),
  },
  (table) => [primaryKey({ columns: [table.connectorId, table.remoteId] })],
);

/**
 * Workspace credentials (API keys for enrichment fields and connectors).
 *
 * WORKSPACE-scoped, not app-scoped: one INSEE key serves every app. The
 * secret is encrypted at rest (AES-256-GCM, see modules/credentials.ts) and
 * is NEVER returned by any route — configs reference it by NAME
 * (`{secret:INSEE_KEY}`), so exports, templates, config history and the
 * certification digest carry only the name.
 */
export const credentials = pgTable("credentials", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("credential")),
  workspaceId: text("workspace_id").notNull(),
  /** Reference name used in configs, e.g. "INSEE_KEY". Unique per workspace. */
  name: text("name").notNull(),
  /** AES-256-GCM: base64(iv).base64(tag).base64(ciphertext). */
  ciphertext: text("ciphertext").notNull(),
  /** Last 4 characters in clear, so the UI can show "••••abcd". */
  hint: text("hint").notNull().default(""),
  /**
   * Additional keys for the same service: `[{ciphertext, hint}, …]`. With a
   * rate limit configured, the pool spills or round-robins across the primary
   * key + these, so one saturated key does not stall every fetch.
   */
  extraCiphertexts: jsonb("extra_ciphertexts").notNull().default([]),
  /**
   * `{max, windowSeconds, strategy: "spill"|"roundrobin"}` — at most `max`
   * uses per key per window; requests beyond every key's allowance queue.
   * Null = unlimited (the service's own limits are trusted).
   */
  rateLimit: jsonb("rate_limit"),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedBy: text("updated_by"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Dashboards: a list of widgets (stat cards and graphs) stored as JSONB. */
export const dashboards = pgTable("dashboards", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("dashboard")),
  workspaceId: text("workspace_id").notNull(),
  appId: text("app_id").notNull(),
  name: text("name").notNull(),
  widgets: jsonb("widgets").notNull().default([]),
  /** Who last modified the dashboard (legacy `modby`). */
  /** Who created this (legacy `by`). */
  createdBy: text("created_by"),
  updatedBy: text("updated_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Record values as stored: keyed by each field's short storage key.
 *
 * The brand is a **required** member of a unique symbol type, and both parts
 * matter. An interface gains no implicit index signature, so it will not cast
 * *to* `Record<string, unknown>`; a required member means it will not accept a
 * plain object *from* one either. Blocking both directions is the point — a
 * missed write stores values under the wrong keys, and a missed read reports
 * every field as empty.
 *
 * An interface whose only member is optional is a weak type and casts freely.
 * That version of this brand caught 2 sites out of 69, which is how this shape
 * was arrived at.
 *
 * Nothing constructs one directly: the server's `storageEncoding` module is the
 * only place that applies the brand (`toStorage`) or removes it
 * (`fromStorage`).
 */
declare const storedByKey: unique symbol;

export interface StoredData {
  readonly [storedByKey]: never;
}

/** The same, one level deeper: language → storage key → value. */
export interface StoredI18n {
  readonly [storedByKey]: never;
}
