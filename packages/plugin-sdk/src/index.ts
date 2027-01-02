/**
 * @simitless/plugin-sdk — the stable, MIT-licensed contract between the
 * Simitless platform and addons.
 *
 * An addon is an npm package whose default export is `definePlugin({...})`.
 * The platform registers it in a PluginRegistry at boot (server) and at
 * bundle time (web client). Built-in field types go through this exact same
 * API — if the core team can't build the text field with it, nobody can
 * build addons with it.
 */

/** A field value as stored in an entry's JSONB `data` column, keyed by field id. */
export type FieldValue = unknown;

/**
 * Per-field configuration authored by the user when designing their schema
 * (required, min/max, options list, …). Plugins define what they understand;
 * unknown keys must be ignored.
 */
export interface FieldConfig {
  required?: boolean;
  [key: string]: unknown;
}

/**
 * One condition in a field's `requiredIf` (an AND-list of these): "required
 * when this sibling field's value satisfies `op`". Same-record only — reads
 * `data[fieldId]` of the entry being written, nothing cross-entry. Shared
 * between the host's write-time enforcement (`validateEntryData`) and the
 * schema editor's condition-builder UI, so both read the identical shape.
 */
export interface Condition {
  fieldId: string;
  op: "eq" | "neq" | "empty" | "notEmpty" | "gt" | "lt" | "contains";
  value?: unknown;
}

export type ValidationResult = { ok: true } | { ok: false; message: string };

/**
 * Cross-entry data available to computed fields (resolved by the host
 * before the compute pass): the parent record's data and, per relation
 * field id, the referenced record(s)' data.
 */
export interface ComputeContext {
  parent?: Record<string, FieldValue>;
  refs?: Record<string, Record<string, FieldValue> | Record<string, FieldValue>[]>;
  /** Reverse references: records pointing at this entry, keyed by their relation field id. */
  backlinks?: Record<string, Record<string, FieldValue>[]>;
  /**
   * The zone a computed value reads dates in: the workspace's, never the
   * writer's, because the value is stored and a stored value must not depend
   * on who saved last (#397). Absent is UTC.
   */
  zone?: string;
  /**
   * The row's date & time fields that have a pinned zone, `{ fieldId: zone }`
   * (#472). A computed value reads each of those in its pin, as its cell
   * shows it, and every other in `zone`.
   */
  pins?: Record<string, string>;
}

/** Why a compute pass is running — see `FieldTypePlugin.shouldCompute`. */
export type ComputePhase = "create" | "write" | "recalculate";

export const valid: ValidationResult = { ok: true };
export function invalid(message: string): ValidationResult {
  return { ok: false, message };
}

/** Filter operators a field type can support in views and queries. */
export type FilterOperator =
  | "eq"
  | "neq"
  | "contains"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "between"
  | "empty"
  | "notEmpty";

/**
 * A field type: the primary extension point of the platform.
 * Server-safe by design — UI components (input widget, cell renderer,
 * stats panel) are contributed separately via the web plugin entry so the
 * server never imports client code.
 */
/**
 * Where the value being read was written (B110, #391).
 *
 * A wall clock with no zone of its own (`2026-08-04T14:00`, a spreadsheet
 * cell, an n8n payload) means the writer's wall clock, and the host is the
 * one that knows where that is: the zone the request names, else the
 * workspace's, else UTC (`requestZone.ts`). A kind that has its own notion of
 * zone, like a date & time field pinned to one, applies that first.
 *
 * Required at every call site rather than defaulted, because the default
 * would be UTC and the caller that forgot would be wrong by hours for
 * everybody outside Greenwich, with no test of its own to notice (B107's
 * reasoning for `prepareEntryData`'s zone). A kind that has no use for it
 * leaves the argument off.
 */
export interface ZoneContext {
  /** An IANA zone, already resolved and validated by the host. */
  zone: string;
}

export interface FieldTypePlugin {
  /** Unique kind across the registry, e.g. "text", "number", "gps". */
  kind: string;
  /** Human-readable name shown in the schema designer. */
  name: string;
  /** Validate a stored value against the field's config. */
  validate(value: FieldValue, config: FieldConfig): ValidationResult;
  /**
   * Convert a raw imported value (CSV cell, API payload) into the stored
   * representation. `context.zone` is where a wall clock in it was written:
   * see {@link ZoneContext}.
   */
  deserialize?(raw: unknown, config: FieldConfig, context: ZoneContext): FieldValue;
  /**
   * Rewrite a value before validation and storage on every write — e.g.
   * sanitize HTML, trim, clamp. Must be idempotent. `context.zone` as for
   * `deserialize`.
   */
  normalize?(value: FieldValue, config: FieldConfig, context: ZoneContext): FieldValue;
  /**
   * Produce a value for entries created without one (auto-generated
   * identifiers, sequence codes). Only called on create, never on update.
   */
  generateDefault?(config: FieldConfig): FieldValue;
  /**
   * Computed fields: derive this field's value from the whole entry's data
   * on every write (after normalize/generateDefault of sibling fields).
   * Client-supplied values for computed fields are discarded — unless
   * `shouldCompute` opts the write out, in which case the incoming value is
   * kept as-is (that is what makes an init-once computed field hand-editable
   * afterwards).
   */
  compute?(
    data: Record<string, FieldValue>,
    config: FieldConfig,
    context?: ComputeContext,
  ): FieldValue;
  /**
   * When to run `compute` (legacy calc / initcalc / manualcalc):
   *  - "create" — the entry is being created;
   *  - "write" — a user edit or an automatic dependency recompute;
   *  - "recalculate" — someone explicitly asked for a recalculation.
   * Absent means always (the ordinary always-computed field).
   */
  shouldCompute?(config: FieldConfig, phase: ComputePhase): boolean;
  /** Plain-text form of a value, used for exports and full-text search. */
  /**
   * `context.zone` is the zone to write a moment in when the field has none
   * of its own: the workspace's, for text the server writes with nobody
   * watching (an export, an email, a document), by B110's first rule.
   */
  toText?(value: FieldValue, config: FieldConfig, context: ZoneContext): string;
  /**
   * Markup for a printed document, for a value that is more than a line of
   * text. The host sanitises it; without it a document writes `toText`.
   */
  toHtml?(value: FieldValue, config: FieldConfig, context: ZoneContext): string;
  /** Filter operators this field type supports. */
  operators: readonly FilterOperator[];
}

// ---------------------------------------------------------------------------
// Exporters — pluggable output formats for a table's or an app's records
// (legacy data/export). Server-side and platform-independent: an exporter
// receives resolved fields/rows and a `toText` resolver, and returns file
// bytes. New formats (XLSX, JSON feeds, pushes to other platforms) ship as
// their own packages.
// ---------------------------------------------------------------------------

export interface ExportField {
  id: string;
  kind: string;
  name: string;
  config: FieldConfig;
}

/** Resolve a stored value to plain text via its field type (host-provided). */
export type ToTextResolver = (field: ExportField, value: FieldValue) => string;

export interface ExportTableInput {
  tableName: string;
  fields: ExportField[];
  rows: { data: Record<string, FieldValue> }[];
  toText: ToTextResolver;
}

export interface ExportAppInput {
  appName: string;
  tables: ExportTableInput[];
}

export interface ExportResult {
  content: Uint8Array | string;
  contentType: string;
  /** Filename extension without the dot, e.g. "csv", "json". */
  extension: string;
}

export interface ExporterPlugin {
  /** Unique format kind, e.g. "csv", "json". */
  kind: string;
  /** Human-readable label shown in the export menu. */
  label: string;
  /** One table's records → a file. */
  exportTable(input: ExportTableInput): ExportResult | Promise<ExportResult>;
  /**
   * The whole app → a single file. Optional: when absent, the platform
   * zips the per-table `exportTable` outputs (so CSV needs no zip code).
   */
  exportApp?(input: ExportAppInput): ExportResult | Promise<ExportResult>;
}

/**
 * What a workflow action can do — M44 Phase 1.
 *
 * The engine's action switch used to be four hard-coded cases with the whole
 * server in scope: the database handle, the plugin registry, the event bus, the
 * AI budget, the SSRF guard. A plugin cannot have any of that (it is a separate
 * package, and the SDK is deliberately dependency-free), so the contract passes
 * **capabilities** rather than access — the same call `ComputeContext` makes for
 * field types.
 *
 * ## The capabilities carry their checks, and that is the point
 *
 * Each one is the *guarded* version of what the built-in used to do inline, and
 * the guards are not incidental — two of them are red-team findings:
 *
 * - `createEntry` / `updateEntry` write through the same normalize + validate
 *   pipeline an API write uses. A workflow that could write past it would insert
 *   data violating required/pattern/type constraints straight into a table.
 * - `postWebhook` goes through the connector SSRF guard (private ranges,
 *   loopback, cloud-metadata link-local, DNS rebinding) and lands in the webhook
 *   log either way. Handing a plugin a bare `fetch` would make every third-party
 *   action a fresh probe of the internal network — which is exactly the finding
 *   that put the guard here.
 * - `ai` is counted against the workspace's budget. A plugin calling a provider
 *   itself would be an unmetered bill.
 *
 * So the contract is not "here is the database and the network". It is a list of
 * things an action may do, each of which cannot be done wrongly.
 */
export interface WorkflowActionContext {
  workspaceId: string;
  appId: string;
  /** The triggering record's type. */
  typeId: string;
  /** The triggering record, when there is one (absent for scheduled runs). */
  entryId?: string;
  /**
   * The triggering record's values — what `{{fieldId}}` reads. Updated as
   * actions run, so a later action sees what an earlier one wrote.
   */
  data: Record<string, FieldValue>;

  /** `{{fieldId}}` substitution across a config object's string values. */
  resolve(template: Record<string, unknown>): Record<string, unknown>;
  /** `{{fieldId}}` substitution in one string. */
  resolveText(template: string): string;

  /**
   * Create a record in `typeId`, through the ordinary write pipeline.
   *
   * `attachToTrigger` makes the new row a child of the triggering record —
   * refused unless `typeId` is a sub-table of the trigger's own table, so
   * the capability stays "attach to what started this" and never "attach
   * anywhere". Child-cardinality caps and quotas apply like any API write.
   */
  createEntry(
    typeId: string,
    data: Record<string, unknown>,
    options?: { attachToTrigger?: boolean },
  ): Promise<ActionWriteResult>;
  /** Patch the triggering record, through the ordinary write pipeline. */
  updateEntry(patch: Record<string, unknown>): Promise<ActionWriteResult>;
  /** POST JSON through the SSRF guard; the attempt is logged either way. */
  postWebhook(url: string, body: unknown): Promise<{ status: number | null; error?: string }>;
  /**
   * Send one email (B167). The host fills `{{fieldId}}` in all three texts as a
   * field reads, currency and time zone included, so hand it the templates and
   * not `resolveText`'s output. `fileFieldIds` name fields of the triggering
   * record whose files go with it.
   *
   * With the app's own mail server configured it goes to anybody, as the
   * workflow's author. Without one it goes only to people in the workspace.
   */
  sendEmail(mail: {
    to: string;
    subject: string;
    body: string;
    fileFieldIds?: string[];
  }): Promise<{ ok: true } | { ok: false; error: string }>;
  /** Run a prompt through the workspace provider, counted against its budget. */
  ai(prompt: string): Promise<string | null>;
  /** Say why this action did nothing. Reaches the operator, not the record. */
  warn(message: string): void;
}

export type ActionWriteResult = { id?: string; ok: true } | { ok: false; errors: string[] };

/**
 * One kind of thing a workflow can do (M44 Phase 1).
 *
 * The built-ins — createEntry, updateEntry, webhook, ai — ship as plugins in
 * `@simitless/workflow-actions`, so a third party adding a Slack post or a
 * connector sync writes the same thing the platform writes, and the visual
 * editor (M45) renders every action's config the same way.
 */
export interface WorkflowActionPlugin {
  /** Unique action kind, e.g. "createEntry", "webhook". */
  kind: string;
  /** Human-readable label for the workflow editor. */
  label: string;
  /**
   * What this action needs configured, for the editor to render (M45).
   * Field ids are the platform's own — the editor knows how to pick one.
   */
  configFields?: WorkflowConfigField[];
  /**
   * Do it. Throwing is reported and the workflow continues with the next
   * action, exactly as before — one failing step does not take a workflow down.
   *
   * Returning `{ stop: true }` ends the run cleanly instead. That is a
   * different thing from throwing and the difference matters: a throw is "this
   * step went wrong", a stop is "this run should not continue", and only the
   * second is a decision the automation made on purpose.
   */
  run(
    config: Record<string, unknown>,
    context: WorkflowActionContext,
  ): Promise<WorkflowStepResult> | WorkflowStepResult;
}

/**
 * What a step's `run` may hand back.
 *
 * `void` in the union rather than `undefined`, and the difference is what
 * keeps every action that predates the outcome compiling: several end a branch
 * with `return context.warn(...)`, and `warn` returns void, which is not
 * assignable to `undefined`. Narrowing this would make an action with nothing
 * to report rewrite its early returns to say nothing new.
 */
// biome-ignore lint/suspicious/noConfusingVoidType: the void arm is the point — see above
export type WorkflowStepResult = WorkflowStepOutcome | void;

/**
 * What a step can tell the engine after doing its work.
 *
 * Only one thing so far, and it is deliberately a returned value rather than a
 * capability on the context: an action that could call `context.stop()` could
 * also call it from inside a callback long after it returned, and "did this
 * run stop?" would stop being answerable from the step's own result.
 *
 * The built-in `stop` action is the plain case — pair it with a step condition
 * and you have the guard that ends a run early. A third-party step can use it
 * for the same reason: an approval gate that halts until somebody says yes is
 * a stop, not a failure.
 */
export interface WorkflowStepOutcome {
  /** End the run here. Later steps do not execute. */
  stop?: boolean;
}

/** One control in a trigger's or an action's config editor. */
export interface WorkflowConfigField {
  key: string;
  label: string;
  /**
   * `type` picks a table, `field` picks one of its columns, `template` takes
   * a single {{fieldId}} string, `record` a whole fieldId → template map
   * (createEntry/updateEntry's `data`), `cron` a schedule expression.
   */
  kind: "text" | "template" | "url" | "type" | "field" | "record" | "cron";
  required?: boolean;
  help?: string;
  /** `template` only: several lines, as an email's body has. */
  multiline?: boolean;
}

/** @deprecated Triggers use the same shape; prefer `WorkflowConfigField`. */
export type WorkflowActionConfigField = WorkflowConfigField;

/**
 * Something that happened, for a trigger to decide about — M44 Phase 1.
 *
 * The host raises these; it does not know which workflows care. That is the
 * trigger plugin's judgement, and the reason `matches` exists.
 */
export interface WorkflowEvent {
  /** What happened, e.g. "entryCreated", "entryUpdated". */
  kind: string;
  /**
   * When it happened, as epoch milliseconds. Given by the host rather than
   * read from the clock inside a plugin, so a trigger's `{{now}}` is the
   * moment the scan saw it come due and not the moment it got around to it.
   */
  at: number;
  workspaceId: string;
  appId: string;
  /** The record's table, when the event is about a record. */
  typeId?: string;
  entryId?: string;
  /** The record's values at the moment of the event. */
  data?: Record<string, FieldValue>;
}

/**
 * One kind of thing that can start a workflow (M44 Phase 1).
 *
 * `WorkflowActionPlugin` answers *what a workflow does*; this answers *when it
 * runs*. The engine used to decide that in two hard-coded places — an
 * `if (workflow.trigger.kind !== eventKind)` in the entry-write path and an
 * `if (kind !== "schedule")` in the once-a-minute scan — so "on a schedule",
 * "when a record is created" and "manual" were the complete and closed list.
 *
 * A trigger is either event-driven (`events` + optional `matches`), time-driven
 * (`isDue`), or neither — a trigger with no `events` and no `isDue` never fires
 * by itself, which is exactly what "manual" means and why it needs no special
 * case. Both halves are allowed on one plugin.
 *
 * The stored trigger object *is* the config: `kind` selects the plugin and the
 * remaining keys are the plugin's own, so a third-party trigger stores what it
 * needs alongside the built-ins' `typeId`/`cron`.
 */
export interface WorkflowTriggerPlugin {
  /** Unique trigger kind, e.g. "entryCreated", "schedule". */
  kind: string;
  /** Human-readable label for the workflow editor. */
  label: string;
  /** What this trigger needs configured, for the editor to render (M45). */
  configFields?: WorkflowConfigField[];
  /**
   * Host events this trigger can fire on. Declaring none means it never fires
   * on an event.
   */
  events?: readonly string[];
  /**
   * Fire for this event? Called only for an event named in `events`; absent
   * means "every one of them".
   */
  matches?(config: Record<string, unknown>, event: WorkflowEvent): boolean;
  /**
   * Time-driven triggers: did this come due in `(since, now]`? The host scans
   * once a minute and passes the window since this workflow last fired, so an
   * expression that fires more often than that still fires once per scan.
   * A trigger without `isDue` is never scanned.
   *
   * `zone` is the workspace's time zone (UTC when it has none), already
   * checked to be a real one. A trigger that reads a clock — "every day at
   * 9" — reads it there, never in the server process's own zone, which is
   * where the machine is and not where anybody is (#390, B112).
   */
  isDue?(
    config: Record<string, unknown>,
    window: { since: number; now: number; zone: string },
  ): boolean;
  /**
   * Placeholder values this trigger contributes to the run it starts —
   * `schedule` supplies `{{now}}` this way. The triggering record's own values
   * win on a key collision, so a trigger can never shadow a field.
   */
  contextData?(
    config: Record<string, unknown>,
    event?: WorkflowEvent,
  ): Record<string, FieldValue> | undefined;
}

/**
 * External data connector (M39): pulls rows from an external source (an HTTP
 * API, a CSV URL, …) so they can be synced into a table for aggregation and
 * analysis. Server-side; the host maps returned rows onto the type's fields.
 */
export interface ConnectorPlugin {
  /** Unique source kind, e.g. "http-json", "csv-url". */
  kind: string;
  /** Human-readable label shown in the connector picker. */
  label: string;
  /**
   * What this connector needs configured, for the "Data connectors" editor to
   * render generically instead of a hard-coded per-kind form — the same split
   * `WorkflowConfigField` made for actions/triggers. Omitting it keeps the
   * editor's original url/arrayPath-shaped fallback, which is what `http-json`
   * and `csv-url` predate.
   */
  configFields?: ConnectorConfigField[];
  /**
   * Fetch the current rows from the source. Each row is a flat object keyed by
   * source column name; the host maps those onto field ids by name.
   *
   * `config` string values have already had any `{secret:NAME}` reference
   * resolved against the workspace credential store before this is called —
   * a connector never sees ciphertext or ids, only the plaintext a maker's
   * reference pointed at. A field a maker fills with a credential (an API
   * key/token) should be declared `kind: "secret"` so the editor prompts for
   * a `{secret:NAME}` reference rather than a raw value, since `config` is
   * itself stored as plain, unencrypted JSON.
   */
  fetchRows(
    config: Record<string, unknown>,
    /** The names of the table's fields, for a source that sends only what it is asked for. */
    wanted?: string[],
  ): Promise<Record<string, unknown>[]>;
  /**
   * The service can be written to as well as read (B173). With it, a maker can
   * keep a table and the service in step; without it, the connector only
   * brings rows in. The plugin moves records and nothing more: what changed,
   * on which side, and who wins is the host's work and the same for every
   * service.
   */
  twoWay?: TwoWayConnector;
}

/** A record as a service holds it. */
export interface RemoteRecord {
  /** The service's own id, which never changes for a record. */
  id: string;
  /**
   * Values by column. A column that is blank may be `null` or left out; the
   * host reads both as blank.
   */
  values: Record<string, unknown>;
}

/** A column a service has. */
export interface RemoteColumn {
  /** What it is called in `RemoteRecord.values`. */
  name: string;
  /** What people call it, where that differs. */
  label?: string;
  /** False where the service works the value out itself. */
  writable: boolean;
  /**
   * The column holds other records: its value is a list of the service's own
   * ids. What is given here is the setting, and its value, that a connector
   * for those records has, such as `{ objectType: "companies" }`.
   */
  links?: Record<string, string>;
}

/**
 * What a service needs to offer to be kept in step. `config` is as for
 * `fetchRows`, and one object through all the calls of a run, so a plugin may
 * remember something for the length of a run against it.
 */
export interface TwoWayConnector {
  /**
   * The columns there are. Offer it where the service can say: the maker picks
   * from them, and a run refuses to start on one that is gone or cannot be
   * written, before reading anything.
   */
  columns?(config: Record<string, unknown>): Promise<RemoteColumn[]>;
  /**
   * Every record, with at least `columns`. **All of them or an error**: the
   * host takes a record that is not in the answer for one that was deleted,
   * so a plugin that stopped at a limit must throw rather than return what it
   * had. The same goes for a column the service does not know: throw, since
   * leaving it out says that it is blank on every record.
   */
  fetchRecords(config: Record<string, unknown>, columns: string[]): Promise<RemoteRecord[]>;
  /** Add a record and answer with it as the service stored it. */
  createRecord(
    config: Record<string, unknown>,
    values: Record<string, unknown>,
  ): Promise<RemoteRecord>;
  /**
   * Change these columns and no others; `null` empties one. Answer with the
   * record as the service stored it.
   */
  updateRecord(
    config: Record<string, unknown>,
    id: string,
    values: Record<string, unknown>,
  ): Promise<RemoteRecord>;
}

/** One control in a connector's "add connector" config form. */
export interface ConnectorConfigField {
  key: string;
  label: string;
  /**
   * `secret` is a text field the editor hints should hold a `{secret:NAME}`
   * reference rather than a raw value — see `ConnectorPlugin.fetchRows`.
   */
  kind: "text" | "url" | "secret";
  required?: boolean;
  help?: string;
}

/**
 * One record's HTML, as a document renderer needs it — M44 Phase 2.
 *
 * `renderDocTemplate` used to be one recursive function owning both halves at
 * once: the {{fieldId}}/{{#each:container:template}} tag syntax, AND the DB
 * work behind it (loading the record, mapping a field kind to markup,
 * resolving what a container names, capping depth and row count). Splitting
 * them is what makes an alternative template syntax possible without
 * reimplementing any of the DB work — a plugin owns only the parsing.
 *
 * The capabilities carry the guards the built-in used to apply inline, same
 * as `WorkflowActionContext`: `fieldHtml` is the one place a field's kind
 * becomes markup (a barcode's SVG, sanitized richtext, an escaped string), so
 * every renderer produces the same markup for the same field without
 * reimplementing that switch; `renderEach` enforces the recursion depth and
 * row-count caps that stopped a self-referencing template from recursing
 * forever or a huge child table from rendering unbounded HTML — a plugin
 * cannot skip either by construction, because it never sees the database.
 */
export interface DocumentRenderContext {
  /**
   * Rendered HTML for one field's value by id. `undefined` means no field
   * with that id exists on this record's table — distinct from a field that
   * exists but is empty (`""`), so a plugin can choose to leave an unknown
   * tag as-is rather than silently deleting it.
   */
  fieldHtml(fieldId: string): string | undefined;
  /**
   * Render every related record of a container through another stored
   * template, recursively. `containerId` is either a sub-table (its child
   * records) or a relation field (its referenced records) of the current
   * record's table — the host resolves which. `templateId` names the stored
   * template to render each related record with; `"<!-- template not found
   * -->"` if it does not exist, matching the inline `{{fieldId}}` case above.
   */
  renderEach(containerId: string, templateId: string): Promise<string>;
}

export interface DocumentRendererPlugin {
  /** Unique renderer kind, e.g. "fieldTags". */
  kind: string;
  label: string;
  /** `templateBody` is the stored template's raw text; return the rendered HTML. */
  render(templateBody: string, context: DocumentRenderContext): Promise<string> | string;
}

/**
 * A function callable from a `calculation` field's formula.
 *
 * The formula language's own library lives in `@simitless/field-calculation`;
 * this is how a package OUTSIDE core adds to it — a vertical addon can ship
 * accounting, GIS or scientific functions without editing the calculation
 * plugin, which is the whole premise of the SDK.
 *
 * **`fn` MUST be pure and deterministic.** Computed values are stored and
 * recomputed whenever a dependency changes, and the certification digest hashes
 * the result; a function that consults the clock, the network or a random
 * source silently rewrites stored data and breaks audit reproducibility. If you
 * want randomness, use a field type's `generateDefault` hook instead — it runs
 * once, on create.
 */
export interface FormulaFunctionPlugin {
  /** Identifier used in formulas. Matched case-insensitively; keep it lowercase. */
  name: string;
  /** Accepted argument count, `[min, max]`. `max` omitted means variadic. */
  arity?: [min: number, max?: number];
  /**
   * Declared types, in the host's signature spelling — `"text, number? -> text"`.
   *
   * Optional, and worth giving: with it, the host checks arguments and results
   * the way it checks its own library, and the function's return type feeds the
   * result-kind inference a calculation field uses. Without it, only `arity` is
   * enforced and the result is untyped.
   *
   * When both are given the signature wins, since it carries the same
   * information and more.
   */
  signature?: string;
  /** Arguments arrive already evaluated, in order. Throwing yields `#ERR:` in the cell. */
  fn: (...args: FieldValue[]) => FieldValue;
  /** Shown in the function picker and given to the NL→formula AI prompt. */
  help?: { signature: string; description: string; example?: string };
}

/**
 * Outbound email (M44 Phase 2). One message in, one outcome out — the same
 * `Mail` shape `email.ts` has used since M7, renamed for the SDK.
 */
export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
  /**
   * Files to send with it (B166). A transport that cannot carry them must
   * answer `"failed"`: a message that says "attached" and has nothing attached
   * is not a delivery.
   */
  attachments?: EmailAttachment[];
}

export interface EmailAttachment {
  filename: string;
  content: Uint8Array;
  contentType?: string;
}

/**
 * What happened to a send attempt. `"logged"` is not a failure — it is the
 * transport's own considered answer when it has nowhere to actually deliver
 * to (e.g. no SMTP credentials configured), the same self-hoster-friendly
 * fallback the platform has always had rather than a hard failure on first
 * boot. `"failed"` is a real delivery error; the host rethrows it.
 */
export type EmailSendOutcome =
  | { status: "sent" }
  | { status: "logged" }
  | { status: "failed"; error: string };

/**
 * A way to deliver transactional email — invitations, password resets,
 * magic links, notifications. One deployment runs ONE active transport
 * (`PluginRegistry.emailTransport()`, first-registered-wins — the same
 * "one active implementation" choice M44 Phase 2 makes for document
 * rendering): unlike a field type or a workflow action, nothing in a stored
 * record picks an email transport, so there is no per-item kind to route
 * on — only ever "the transport this deployment sends through."
 *
 * The host owns the audit trail (`email_log`) uniformly for every
 * transport, the same way it owns webhook logging for workflow actions;
 * a plugin's job is only the mechanism of getting a message to a wire (or
 * declining to, and saying so via `"logged"`).
 */
export interface EmailTransportPlugin {
  /** Unique transport kind, e.g. "smtp", "ses". */
  kind: string;
  /** Human-readable label. */
  label: string;
  /**
   * Can this transport actually deliver right now (e.g. credentials are
   * configured)? Read by features that must know *before* offering an
   * email-dependent flow — portal magic-link sign-in, for one, which would
   * otherwise dead-end with a link that only ever reaches a server log.
   */
  isConfigured(): boolean;
  send(message: EmailMessage): Promise<EmailSendOutcome>;
}

/**
 * Where an IP address is, as far as anyone can tell.
 *
 * Coordinates are a city centroid at best — GeoIP is an estimate, and an
 * estimate is all a risk signal needs. `accuracyKm` is the provider's own
 * admission of how rough it is, so a caller can decline to draw conclusions
 * from a lookup that could be a whole country wide.
 */
export interface GeoPoint {
  /** ISO 3166-1 alpha-2, uppercase. The only field a country check needs. */
  country: string;
  latitude?: number;
  longitude?: number;
  /** The provider's stated radius of uncertainty, in kilometres. */
  accuracyKm?: number;
}

/**
 * B59 — where an IP address is, from whichever source the deployment trusts.
 *
 * Two implementations ship: a self-hosted MaxMind database (no network, no
 * third party) and an HTTP service. The interface exists because those are
 * not the same trade: an IP address is personal data, so sending every
 * visitor's to a third party is a processor relationship a self-host may not
 * want, and requiring a 60 MB database file is a burden a SaaS deployment may
 * not want either. Neither should be forced on the other.
 *
 * A provider must not throw and must not hang forever. A geo lookup is
 * advisory input to a risk score, never an authorisation step — a rate-limited
 * or unreachable service has to degrade to "unknown", not to a locked-out
 * customer.
 */
export interface GeoIpProviderPlugin {
  /** Unique provider kind, e.g. "maxmind", "http". */
  kind: string;
  /** Human-readable label. */
  label: string;
  /** Can this provider answer right now (a file is present, a URL is set)? */
  isConfigured(): boolean;
  /** `null` for a private address, an unknown one, or any failure at all. */
  lookup(ip: string): Promise<GeoPoint | null>;
}

export interface PluginManifest {
  /** npm-style unique name, e.g. "@simitless/field-text". */
  name: string;
  version: string;
  fieldTypes?: FieldTypePlugin[];
  exporters?: ExporterPlugin[];
  connectors?: ConnectorPlugin[];
  workflowActions?: WorkflowActionPlugin[];
  workflowTriggers?: WorkflowTriggerPlugin[];
  documentRenderers?: DocumentRendererPlugin[];
  functions?: FormulaFunctionPlugin[];
  emailTransports?: EmailTransportPlugin[];
  geoIpProviders?: GeoIpProviderPlugin[];
  // Future extension points, added here as the platform grows:
  // views?: ViewPlugin[];
  // importers?: ImporterPlugin[];
}

/** Identity helper that gives addon authors full type inference. */
export function definePlugin(manifest: PluginManifest): PluginManifest {
  return manifest;
}

export class PluginRegistry {
  private manifests: PluginManifest[] = [];
  private fieldTypes = new Map<string, FieldTypePlugin>();
  private exporters = new Map<string, ExporterPlugin>();
  private connectors = new Map<string, ConnectorPlugin>();
  private functions = new Map<string, FormulaFunctionPlugin>();
  private workflowActions = new Map<string, WorkflowActionPlugin>();
  private workflowTriggers = new Map<string, WorkflowTriggerPlugin>();
  private documentRenderers = new Map<string, DocumentRendererPlugin>();
  private emailTransports = new Map<string, EmailTransportPlugin>();
  private geoIpProviders = new Map<string, GeoIpProviderPlugin>();

  register(manifest: PluginManifest): void {
    this.manifests.push(manifest);
    for (const fn of manifest.functions ?? []) {
      const name = fn.name.toLowerCase();
      if (this.functions.has(name)) {
        throw new Error(
          `Formula function "${name}" is already registered (while loading ${manifest.name})`,
        );
      }
      this.functions.set(name, { ...fn, name });
    }
    for (const connector of manifest.connectors ?? []) {
      if (this.connectors.has(connector.kind)) {
        throw new Error(
          `Connector kind "${connector.kind}" is already registered (while loading ${manifest.name})`,
        );
      }
      this.connectors.set(connector.kind, connector);
    }
    for (const fieldType of manifest.fieldTypes ?? []) {
      if (this.fieldTypes.has(fieldType.kind)) {
        throw new Error(
          `Field type kind "${fieldType.kind}" is already registered (while loading ${manifest.name})`,
        );
      }
      this.fieldTypes.set(fieldType.kind, fieldType);
    }
    for (const action of manifest.workflowActions ?? []) {
      if (this.workflowActions.has(action.kind)) {
        throw new Error(
          `Workflow action kind "${action.kind}" is already registered (while loading ${manifest.name})`,
        );
      }
      this.workflowActions.set(action.kind, action);
    }
    for (const trigger of manifest.workflowTriggers ?? []) {
      if (this.workflowTriggers.has(trigger.kind)) {
        throw new Error(
          `Workflow trigger kind "${trigger.kind}" is already registered (while loading ${manifest.name})`,
        );
      }
      this.workflowTriggers.set(trigger.kind, trigger);
    }
    for (const renderer of manifest.documentRenderers ?? []) {
      if (this.documentRenderers.has(renderer.kind)) {
        throw new Error(
          `Document renderer kind "${renderer.kind}" is already registered (while loading ${manifest.name})`,
        );
      }
      this.documentRenderers.set(renderer.kind, renderer);
    }
    for (const exporter of manifest.exporters ?? []) {
      if (this.exporters.has(exporter.kind)) {
        throw new Error(
          `Exporter kind "${exporter.kind}" is already registered (while loading ${manifest.name})`,
        );
      }
      this.exporters.set(exporter.kind, exporter);
    }
    for (const transport of manifest.emailTransports ?? []) {
      if (this.emailTransports.has(transport.kind)) {
        throw new Error(
          `Email transport kind "${transport.kind}" is already registered (while loading ${manifest.name})`,
        );
      }
      this.emailTransports.set(transport.kind, transport);
    }
    for (const provider of manifest.geoIpProviders ?? []) {
      if (this.geoIpProviders.has(provider.kind)) {
        throw new Error(
          `GeoIP provider kind "${provider.kind}" is already registered (while loading ${manifest.name})`,
        );
      }
      this.geoIpProviders.set(provider.kind, provider);
    }
  }

  getFieldType(kind: string): FieldTypePlugin | undefined {
    return this.fieldTypes.get(kind);
  }

  listFieldTypes(): FieldTypePlugin[] {
    return [...this.fieldTypes.values()];
  }

  getWorkflowAction(kind: string): WorkflowActionPlugin | undefined {
    return this.workflowActions.get(kind);
  }

  listWorkflowActions(): WorkflowActionPlugin[] {
    return [...this.workflowActions.values()];
  }

  getWorkflowTrigger(kind: string): WorkflowTriggerPlugin | undefined {
    return this.workflowTriggers.get(kind);
  }

  listWorkflowTriggers(): WorkflowTriggerPlugin[] {
    return [...this.workflowTriggers.values()];
  }

  getDocumentRenderer(kind: string): DocumentRendererPlugin | undefined {
    return this.documentRenderers.get(kind);
  }

  listDocumentRenderers(): DocumentRendererPlugin[] {
    return [...this.documentRenderers.values()];
  }

  /**
   * The active renderer — whichever registered first. Unlike a field kind or
   * a view, a document template has no per-item kind picker of its own (see
   * DECISIONS.md M44 Phase 2): a deployment runs one template syntax, and a
   * self-hoster who wants a different one swaps which package `plugins.ts`
   * lists rather than choosing per template.
   */
  documentRenderer(): DocumentRendererPlugin | undefined {
    return this.documentRenderers.values().next().value;
  }

  getExporter(kind: string): ExporterPlugin | undefined {
    return this.exporters.get(kind);
  }

  listExporters(): ExporterPlugin[] {
    return [...this.exporters.values()];
  }

  getConnector(kind: string): ConnectorPlugin | undefined {
    return this.connectors.get(kind);
  }

  listConnectors(): ConnectorPlugin[] {
    return [...this.connectors.values()];
  }

  getFunction(name: string): FormulaFunctionPlugin | undefined {
    return this.functions.get(name.toLowerCase());
  }

  listFunctions(): FormulaFunctionPlugin[] {
    return [...this.functions.values()];
  }

  getGeoIpProvider(kind: string): GeoIpProviderPlugin | undefined {
    return this.geoIpProviders.get(kind);
  }

  listGeoIpProviders(): GeoIpProviderPlugin[] {
    return [...this.geoIpProviders.values()];
  }

  getEmailTransport(kind: string): EmailTransportPlugin | undefined {
    return this.emailTransports.get(kind);
  }

  listEmailTransports(): EmailTransportPlugin[] {
    return [...this.emailTransports.values()];
  }

  /**
   * The deployment's active email transport — first-registered-wins, the
   * same "one active implementation" choice document rendering makes,
   * since no stored data ever picks a transport per-item.
   */
  emailTransport(): EmailTransportPlugin | undefined {
    return this.emailTransports.values().next().value;
  }

  listPlugins(): PluginManifest[] {
    return [...this.manifests];
  }
}

export {
  compileSafeRegex,
  isRiskyRegex,
  safePatternTest,
  safeRegexInputLimit,
} from "./safeRegex.js";

/** The id shape, from its own leaf module — see entityId.ts for why. */
export { ENTITY_ID_PATTERN, ENTITY_ID_RE, ENTITY_ID_SUFFIX_PATTERN } from "./entityId.js";
/**
 * M60 P2 — how an embed is written into a page's stored HTML. Exported from
 * the server entry too, because the sanitiser is the half that decides
 * whether one is real.
 */
export {
  EMBED_ID_ATTR,
  EMBED_KIND_ATTR,
  EMBED_TYPE_ATTR,
  EMBED_KINDS,
  type EmbedKind,
  type EmbedTarget,
  embedAttrs,
  findEmbedTargets,
  isEmbedKind,
  parseEmbedAttrs,
} from "./embed.js";
export {
  type Cell,
  type CellMap,
  cell,
  cellValue,
  cellValues,
  type InvalidCell,
  invalidCell,
  isCell,
  type ValidCell,
} from "./cell.js";
export {
  defineFieldType,
  type TypedFieldType,
  type TypedFieldTypeSpec,
} from "./defineFieldType.js";
export {
  conditionHolds,
  type FieldError,
  type FieldRow,
  requiredNow,
  type ValidateEntryOptions,
  validateEntryData,
} from "./validateEntry.js";
/**
 * B35 — the wall-clock ↔ UTC-instant boundary. Exported from both entry
 * points because both sides of it are real: the browser converts what someone
 * types in their own zone, and the server converts for an export or an email
 * nobody is watching.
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
 * Recurrence (#394, #395): exported here as well as from the client entry,
 * because the field plugin's own reader of a rule runs on the server and
 * must expand it exactly as the calendar does.
 */
export {
  type DateSpanLike,
  expandSpanOccurrences,
  occurrenceWall,
  recurrenceZone,
} from "./recurrence.js";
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
/**
 * B161 — a day a filter names by its distance from today. On both entry
 * points: the server resolves it, the browser offers it.
 */
export { relativeDay, relativeDayOffset, resolveRelativeDay } from "./relativeDay.js";
/**
 * Minor-unit money, for a price that crossed the commercial seam. Here as well
 * as on `./commercial` because the web renders it and the commercial repo
 * validates against it — one formatter, not one per side.
 */
export { currencyExponent, formatMoney, fromMinorUnits } from "./money.js";
