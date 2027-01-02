import { cellValues } from "@simitless/plugin-sdk";
import { z } from "zod";
import { idSchema } from "./ids";

export const slugSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9][a-z0-9-]*$/, "lowercase letters, digits and dashes only");

/**
 * `slug` is a suggestion. The server derives one from the name when it is
 * absent, and in either case appends `-2`, `-3`… rather than refuse a name
 * somebody else already has — the slug is the workspace's address, and "that
 * name is taken" is not something a person creating a workspace called "Test"
 * should ever be told.
 */
export const createWorkspaceSchema = z.object({
  name: z.string().min(1).max(200),
  slug: slugSchema.optional(),
});

/** `GET /workspaces/:id` and `POST /workspaces`'s response — the stored row. */
export const workspaceSchema = z
  .object({
    id: idSchema("workspace"),
    slug: slugSchema,
    pastSlugs: z.array(z.string()),
    name: z.string(),
    settings: z.record(z.string(), z.unknown()),
    createdBy: idSchema("user").nullable(),
    createdAt: z.iso.datetime(),
    /**
     * B156 — the origin this workspace's public pages are served on, when the
     * deployment has a domain for public apps; null when it has none.
     */
    appsOrigin: z.string().nullable().optional(),
  })
  .meta({ id: "Workspace" });

/** `GET /workspaces`'s response: one row per membership, with the caller's role. */
export const workspaceWithRoleSchema = workspaceSchema
  .extend({ role: z.string() })
  .meta({ id: "WorkspaceWithRole" });

/** `slug` is a suggestion here too — see `createWorkspaceSchema`. */
export const createApplicationSchema = z.object({
  name: z.string().min(1).max(200),
  slug: slugSchema.optional(),
});

/** `POST /workspaces/:id/applications`'s response — the stored row, unredacted. */
export const applicationSchema = z
  .object({
    id: idSchema("application"),
    workspaceId: idSchema("workspace"),
    slug: z.string(),
    pastSlugs: z.array(z.string()),
    name: z.string(),
    icon: z.unknown().nullable(),
    /** {host, port, user, pass} — per-app SMTP (M22). Never in a list response. */
    smtp: z.unknown().nullable(),
    open: z.boolean(),
    openPassphrase: z.string().nullable(),
    openSubmit: z.boolean(),
    restrictedTo: z.array(z.string()).nullable(),
    customCss: z.string().nullable(),
    lockState: z.unknown().nullable(),
    mainView: z.unknown().nullable(),
    config: z.unknown().nullable(),
    labels: z.array(z.string()),
    createdBy: idSchema("user").nullable(),
    updatedBy: idSchema("user").nullable(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .meta({ id: "Application" });

/**
 * `GET /workspaces/:id/applications` and `PATCH .../applications/:id`'s
 * response: `smtp`/`openPassphrase` are secrets, so both routes redact them
 * to a boolean rather than echoing them back.
 */
export const applicationListItemSchema = applicationSchema
  .omit({ smtp: true, openPassphrase: true })
  .extend({ hasOpenPassphrase: z.boolean() })
  .meta({ id: "ApplicationListItem" });

/**
 * A field's configuration, as it arrives on the wire.
 *
 * Parsed permissively on purpose: which keys are meaningful depends on `kind`,
 * which is workspace data, so the owning plugin is what checks the config —
 * every one of them parses it before each hook (DESIGN-FIELD-TYPES.md §3).
 * `.meta({ id })` names it in the API document, where the OpenAPI builder
 * redefines the component as the union of every registered kind's config
 * schema (§6) — the endpoint that promised nothing now names 56 shapes.
 */
export const fieldConfigSchema = z.record(z.string(), z.unknown()).meta({ id: "FieldConfig" });

export const createTypeSchema = z.object({
  parentId: idSchema("type").nullish(),
  kind: z.string().min(1).max(64),
  name: z.string().min(1).max(200),
  config: fieldConfigSchema.default({}),
  sortOrder: z.number().int().default(0),
});

export const updateTypeSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  config: fieldConfigSchema.optional(),
  sortOrder: z.number().int().optional(),
});

/**
 * `GET .../types`, `POST .../types` and `PATCH .../types/:id`'s response —
 * a table (`kind: "object"`) or a field, the stored row either way.
 */
export const typeSchema = z
  .object({
    id: idSchema("type"),
    workspaceId: idSchema("workspace"),
    appId: idSchema("application"),
    parentId: idSchema("type").nullable(),
    kind: z.string(),
    name: z.string(),
    config: fieldConfigSchema,
    storageKey: z.string().nullable(),
    sortOrder: z.number().int(),
    createdBy: idSchema("user").nullable(),
    updatedBy: idSchema("user").nullable(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .meta({ id: "Type" });

/**
 * A record's values, keyed by field id.
 *
 * **Both spellings are accepted on the way in.** Responses carry `Cell`s
 * (`{ kind, value }`, DESIGN-FIELD-TYPES.md §10 Q2), so a client that reads a
 * record and sends it back sends cells; an integration, a CSV importer or a
 * `curl` sends the bare value. `cellValues` unwraps the first and passes the
 * second through, in the one place every write path already goes through —
 * refusing either would break one of them, and doing it per route would be
 * seven chances to forget.
 *
 * An *invalid* cell unwraps to its `raw`, so a client echoing back a record
 * whose cell would not parse writes the original value rather than `null`.
 * That matters: it keeps a display problem from becoming data loss.
 *
 * `.meta({ id })` names it in the API document rather than inlining the same
 * anonymous map into every entry endpoint; the OpenAPI builder redefines the
 * component so its values point at `FieldValue`, the union of every registered
 * kind's value schema (DESIGN-FIELD-TYPES.md §6). Parsing is unchanged: values
 * are validated per field by the owning plugin, not here, because which shape
 * applies depends on a field's kind — which is workspace data, not a constant.
 */
export const entryDataSchema = z
  .record(z.string(), z.unknown())
  .transform(cellValues)
  .meta({ id: "EntryData" });

/** M58: translations patch, lang → fieldId → value (null clears one). */
export const entryI18nSchema = z.record(
  z.string().min(2).max(10),
  z.record(z.string(), z.unknown()),
);

export const createEntrySchema = z.object({
  typeId: idSchema("type"),
  parentId: idSchema("entry").optional(),
  data: entryDataSchema,
  i18n: entryI18nSchema.optional(),
});

export const updateEntrySchema = z.object({
  /** Optional so a translation-only edit doesn't have to echo the data. */
  data: entryDataSchema.default({}),
  i18n: entryI18nSchema.optional(),
});

/**
 * A field's value with its kind attached (DESIGN-FIELD-TYPES.md §10 Q2) — what
 * a record's `data`/`i18n` carry in every entries.ts response. The rendered
 * OpenAPI document shows a richer, per-kind discriminated union for this same
 * shape (`modules/openapi.ts`'s `fieldTypeComponents`, built once every
 * registered field type's own schemas are known at doc-build time); this
 * schema is deliberately the coarser structural shape every cell has in
 * common regardless of kind — enough for a drift test to catch the document
 * silently diverging from reality without re-deriving 56 field kinds' value
 * schemas here.
 */
export const cellSchema = z.object({
  kind: z.string(),
  value: z.unknown(),
  invalid: z.literal(true).optional(),
  raw: z.unknown().optional(),
  error: z.string().optional(),
});

/** A record's values, keyed by field id — every response's `data`/one `i18n` language. */
const cellMapSchema = z.record(z.string(), cellSchema);

/**
 * A record as every entries.ts response carries it (`modules/entries/wire.ts`'s
 * `WireEntry`): the row's own columns, `data`/`i18n` re-shaped from storage
 * into `Cell`s by `toWire`. This is the OpenAPI P3 follow-up `DECISIONS.md`
 * flagged as needing its own design pass — the list endpoint's branching
 * shapes below are that pass.
 */
export const entrySchema = z
  .object({
    id: idSchema("entry"),
    typeId: idSchema("type"),
    workspaceId: idSchema("workspace"),
    appId: idSchema("application"),
    parentId: idSchema("entry").nullable(),
    data: cellMapSchema,
    i18n: z.record(z.string(), cellMapSchema).optional(),
    createdBy: idSchema("user").nullable(),
    updatedBy: idSchema("user").nullable(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .meta({ id: "Entry" });

/** `GET .../entries?idsOnly=1`'s response (B18 P2 select-all-matching). */
export const entryIdsListSchema = z
  .object({
    ids: z.array(idSchema("entry")),
    total: z.number().int(),
    totalIsExact: z.boolean(),
  })
  .meta({ id: "EntryIdsList" });

/** `GET .../entries?resolve=refs`'s response: entries plus resolved display labels. */
export const entryResolvedListSchema = z
  .object({
    entries: z.array(entrySchema),
    refs: z.record(z.string(), z.string()),
    users: z.record(z.string(), z.string()),
    total: z.number().int(),
    totalIsExact: z.boolean(),
    /** Pass back as `cursor` to get the next page; null at the end. */
    nextCursor: z.string().nullable(),
  })
  .meta({ id: "EntryResolvedList" });

/**
 * `GET .../entries`'s response — one of three shapes depending on which query
 * params the route branches on: `idsOnly=1`, the default bare array, or
 * `resolve=refs`. A single status code gets one schema (`modules/openapi.ts`
 * has no way to key a response by query param), so the union is the accurate
 * way to say "it's one of these" rather than picking one and overclaiming.
 */
export const entriesListResponseSchema = z.union([
  entryIdsListSchema,
  entryResolvedListSchema,
  z.array(entrySchema),
]);

/** `GET .../entries/:entryId`'s response: one entry plus resolved display labels. */
export const entryDetailSchema = z
  .object({
    entry: entrySchema,
    refs: z.record(z.string(), z.string()),
    users: z.record(z.string(), z.string()),
  })
  .meta({ id: "EntryDetail" });

/** `GET .../entries-lookup`'s response: relation-picker candidates. */
export const entryLookupItemSchema = z.object({ id: idSchema("entry"), label: z.string() });

/**
 * `GET .../entries/:entryId/history`'s response, newest first. `data` carries
 * raw scrubbed values rather than `Cell`s — the audit trail predates the M62
 * Cell sweep and was deliberately left alone (`modules/entries/wire.ts`'s
 * doc comment: internal paths that hand values to plugin hooks stay untouched).
 */
export const entryHistoryItemSchema = z.object({
  id: idSchema("entryHistory"),
  action: z.string(),
  changedAt: z.iso.datetime(),
  changedByLabel: z.string(),
  /**
   * B153, B154 — who made the change: a person, an automation, a connector's
   * sync, an inbound webhook, a public form, or nobody. For an automation
   * `changedByLabel` is the workflow's name and for a connector its source's
   * label, either empty once it has been deleted; a webhook and a form have
   * none.
   */
  changedByKind: z.enum(["person", "automation", "connector", "webhook", "form", "system"]),
  /**
   * B142 — the custom domain the session that made the change was made on;
   * null for a change made on the platform's own host, or by no session.
   */
  viaDomain: z.string().nullable(),
  data: z.record(z.string(), z.unknown()),
});

/** `GET .../entries/:entryId/backlinks`'s response, grouped by referencing field. */
export const backlinkGroupSchema = z.object({
  fieldId: idSchema("type"),
  fieldName: z.string(),
  tableId: idSchema("type"),
  tableName: z.string(),
  entries: z.array(z.object({ id: idSchema("entry"), label: z.string() })),
});

/** `GET .../entries/issues`'s response (M62 P2) — see `modules/entries/issues.ts`. */
export const issueReportSchema = z.object({
  scanned: z.number().int(),
  exact: z.boolean(),
  records: z.number().int(),
  fields: z.array(
    z.object({
      fieldId: idSchema("type"),
      name: z.string(),
      kind: z.string(),
      count: z.number().int(),
      rules: z.array(
        z.object({
          error: z.string(),
          count: z.number().int(),
          entryIds: z.array(idSchema("entry")),
        }),
      ),
    }),
  ),
});

/** `POST .../types/:typeId/recalculate`'s response. */
export const recalculateResultSchema = z.object({
  scanned: z.number().int(),
  updated: z.number().int(),
});

export const filterSchema = z.object({
  fieldId: idSchema("type"),
  op: z.string().min(1).max(32),
  value: z.unknown().optional(),
});
export type EntryFilter = z.infer<typeof filterSchema>;

/**
 * Recursive filter tree (legacy nested dataFilter): a node is either a leaf
 * condition (fieldId/op/value) or a GROUP that combines its children with
 * all (AND) or any (OR). Groups may nest arbitrarily, enabling expressions
 * like `(A AND B) OR (C AND (D OR E))`.
 */
export type FilterNode = EntryFilter | { match: "all" | "any"; conditions: FilterNode[] };
export const filterNodeSchema: z.ZodType<FilterNode> = z.lazy(() =>
  z.union([
    filterSchema,
    z.object({
      match: z.enum(["all", "any"]),
      conditions: z.array(filterNodeSchema).max(200),
    }),
  ]),
);
export const filterTreeSchema = z.object({
  match: z.enum(["all", "any"]),
  conditions: z.array(filterNodeSchema).max(200),
});
export type FilterTree = z.infer<typeof filterTreeSchema>;
/** Narrow a node to a group (vs a leaf condition). */
export const isFilterGroup = (
  node: FilterNode,
): node is { match: "all" | "any"; conditions: FilterNode[] } =>
  typeof node === "object" && node !== null && "conditions" in node;

/**
 * A cross-field rule on a table — legacy `valFilt`.
 *
 * *If* a record matches `when`, it must also match `must`. "If Status is
 * Closed, Closed Date must not be empty." Both halves are ordinary filters,
 * built with the same builder as a view's, which is the elegant part of the
 * legacy design and the reason a rule and the report written to find its
 * violations cannot mean different things.
 *
 * Legacy carried the unconditional case separately — a bare `constFilt`/
 * `reqFilt` pair beside the array, meaning "every record must match this".
 * Here it is the same shape with `when` left out: an empty filter matches
 * everything, in the query and in the evaluator alike, so one form covers both
 * rather than two that have to be kept in step.
 */
export const dataConstraintSchema = z.object({
  id: z.string().min(1).max(64),
  /** What the maker calls it, shown in the schema panel. */
  name: z.string().max(200).optional(),
  /** Which records the rule applies to. Absent or empty means all of them. */
  when: filterTreeSchema.optional(),
  /** What those records must then satisfy. */
  must: filterTreeSchema,
  /** Shown instead of the generated wording when the rule refuses a write. */
  message: z.string().max(400).optional(),
});
export type DataConstraint = z.infer<typeof dataConstraintSchema>;

/**
 * How many children a record of a sub-table may have — legacy
 * `appTypeObjectConstraints`, cardinality on a relation.
 *
 * Lives on the sub-table because in this platform the sub-table *is* the
 * relation: `types.parentId` names the enclosing table, and every row of the
 * sub-table belongs to exactly one record of it.
 */
export const childCountSchema = z.object({
  min: z.number().int().min(0).max(100_000).optional(),
  max: z.number().int().min(0).max(100_000).optional(),
});
export type ChildCount = z.infer<typeof childCountSchema>;

/**
 * Read a table's rules out of its free-form config.
 *
 * Config is workspace data parsed permissively (see `fieldConfigSchema`), so a
 * malformed rule is dropped rather than taking the write path down with it —
 * the same posture every plugin takes to its own config. A rule that cannot be
 * parsed cannot be enforced, and refusing every write to the table would be a
 * worse answer than enforcing the rules that are intact.
 */
export function constraintsOf(config: unknown): DataConstraint[] {
  const raw = (config as { constraints?: unknown } | null)?.constraints;
  if (!Array.isArray(raw)) return [];
  const parsed: DataConstraint[] = [];
  for (const item of raw) {
    const result = dataConstraintSchema.safeParse(item);
    if (result.success) parsed.push(result.data);
  }
  return parsed;
}

/** The same, for a sub-table's cardinality bounds. */
export function childCountOf(config: unknown): ChildCount | null {
  const raw = (config as { childCount?: unknown } | null)?.childCount;
  const result = childCountSchema.safeParse(raw);
  if (!result.success) return null;
  return result.data.min === undefined && result.data.max === undefined ? null : result.data;
}

/**
 * An aggregate rule on a sub-table — the invariant a *group* of children must
 * satisfy, where a `DataConstraint` is about one record at a time.
 *
 * "The debits of this journal entry's lines must equal its credits" is the
 * canonical case, and the reason for the `when` guard on the PARENT record:
 * double-entry apps are edited line by line, so the invariant is necessarily
 * false mid-entry. The guard makes posting the moment of truth — while the
 * parent is a draft the lines are free, the transition into `when` refuses
 * unless the group balances, and any later line write under a matching parent
 * is refused if it would break the balance.
 *
 * SUM is deliberately the only aggregate. COUNT bounds already exist
 * (`childCount`), and every accounting-shaped invariant met in the legacy
 * review reduces to comparing two sums or a sum against a bound; a family of
 * aggregate functions can grow here the day a real app needs one.
 */
export const childAggregateSchema = z.object({
  id: z.string().min(1).max(64),
  /** What the maker calls it — "Balanced", "Not over budget". */
  name: z.string().max(200).optional(),
  /** The field of THIS sub-table summed over one parent's children. */
  sumFieldId: idSchema("type"),
  op: z.enum(["eq", "lte", "gte"]),
  /** What the sum is measured against. */
  against: z.discriminatedUnion("kind", [
    // Another field of this sub-table, summed over the same children.
    z.object({ kind: z.literal("sum"), fieldId: idSchema("type") }),
    // A fixed bound.
    z.object({ kind: z.literal("const"), value: z.number() }),
    // A numeric field on the parent record ("payments must not exceed Total").
    z.object({ kind: z.literal("parentField"), fieldId: idSchema("type") }),
  ]),
  /**
   * Enforced only while the PARENT record matches — e.g. Status is "posted".
   * Absent means always, which suits bounds (`lte`) that hold even mid-entry.
   */
  when: filterTreeSchema.optional(),
  /** Shown instead of the generated wording when the rule refuses a write. */
  message: z.string().max(400).optional(),
});
export type ChildAggregate = z.infer<typeof childAggregateSchema>;

/**
 * A closed period on a table — the accounting primitive M41's app lock is too
 * blunt for. The app lock freezes everything forever; a period lock says
 * "records dated on or before `until` are settled" and leaves the current
 * period open. Closing a month is moving `until` forward; reopening is moving
 * it back, and both are config edits, so they land in the hash-chained config
 * history like every other change to the schema.
 *
 * `until` is a plain date, inclusive, read in the workspace's zone — where
 * the day boundary falls is the maker's clock, not each writer's.
 */
export const periodLockSchema = z.object({
  /** The date/datetime field that says which period a record belongs to. */
  fieldId: idSchema("type"),
  /** Last closed day, YYYY-MM-DD inclusive. */
  until: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
export type PeriodLock = z.infer<typeof periodLockSchema>;

/** Read a table's period lock out of its free-form config, permissively. */
export function periodLockOf(config: unknown): PeriodLock | null {
  const raw = (config as { periodLock?: unknown } | null)?.periodLock;
  const result = periodLockSchema.safeParse(raw);
  return result.success ? result.data : null;
}

/**
 * B179 — a table whose records are *issued*: given the next number of a series
 * and, from then on, fixed. An invoice, a credit note, a delivery note, a
 * signed contract.
 *
 * Having a number is what being issued means. There is no second field that
 * says so, because two could disagree.
 */
export const issuingSchema = z.object({
  /** The text field the number is written in. */
  numberFieldId: idSchema("type"),
  /** The date it is issued on; filled in at that moment when it is empty. */
  dateFieldId: idSchema("type").optional(),
  /** What comes before the number. `{year}` is the year of that date, and starts a series. */
  prefix: z.string().max(40).default(""),
  /** Zero-pad to this many digits. */
  pad: z.number().int().min(1).max(12).default(4),
  /** The first number of a series with nothing in it, for one begun elsewhere. */
  start: z.number().int().min(1).max(1_000_000_000).default(1),
  /** The fields that may still change afterwards: what is paid, a note to oneself. */
  open: z.array(idSchema("type")).max(100).default([]),
});
export type Issuing = z.infer<typeof issuingSchema>;

/** Read a table's issuing rule out of its free-form config, permissively. */
export function issuingOf(config: unknown): Issuing | null {
  const result = issuingSchema.safeParse((config as { issuing?: unknown } | null)?.issuing);
  return result.success ? result.data : null;
}

/**
 * Read a sub-table's aggregate rules out of its free-form config — permissive
 * for the same reason as `constraintsOf`: a malformed rule is dropped rather
 * than taking every write to the table down with it.
 */
export function childAggregatesOf(config: unknown): ChildAggregate[] {
  const raw = (config as { childAggregates?: unknown } | null)?.childAggregates;
  if (!Array.isArray(raw)) return [];
  const parsed: ChildAggregate[] = [];
  for (const item of raw) {
    const result = childAggregateSchema.safeParse(item);
    if (result.success) parsed.push(result.data);
  }
  return parsed;
}

export const perspectiveConfigSchema = z
  .object({
    visibleFieldIds: z.array(idSchema("type")).optional(),
    groupByFieldId: idSchema("type").optional(),
    dateFieldId: idSchema("type").optional(),
    filters: z.array(filterSchema).optional(),
    /** How the filters combine: "all" (AND, default) or "any" (OR). */
    filterMatch: z.enum(["all", "any"]).optional(),
    /** Nested filter tree; when present it supersedes the flat `filters`. */
    filterTree: filterTreeSchema.optional(),
  })
  .loose();

export const createPerspectiveSchema = z.object({
  typeId: idSchema("type"),
  name: z.string().min(1).max(200),
  viewKind: z.string().min(1).max(64).default("table"),
  config: perspectiveConfigSchema.default({}),
});

export const updatePerspectiveSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  viewKind: z.string().min(1).max(64).optional(),
  config: perspectiveConfigSchema.optional(),
});

/**
 * `kind` selects a registered `WidgetPlugin` (M44 Phase 2) — widgets are a
 * client-only extension point, like a view's `viewKind` below, so there is no
 * server registry to check it against; the deployment's client bundle is the
 * authority on what kinds exist. `typeId` is optional because not every kind
 * is scoped to a table (a markdown or iframe widget needs none); `stat` and
 * `graph` require it themselves, via their own `WidgetPlugin.needsType`.
 */
export const dashboardWidgetSchema = z.object({
  id: z.string().min(1),
  kind: z.string().min(1).max(64),
  title: z.string().max(200).default(""),
  typeId: idSchema("type").optional(),
  config: z
    .object({
      agg: z.enum(["count", "sum", "avg", "min", "max"]).default("count"),
      fieldId: idSchema("type").optional(),
      groupByFieldId: idSchema("type").optional(),
      /** M40 P2: the second grouping dimension the 2-D types read. */
      groupBy2FieldId: idSchema("type").optional(),
      /**
       * M40 P3: the histogram's two NUMERIC axes, and how many bins each is
       * cut into (2..20, default 10). Separate from `groupByFieldId` on
       * purpose — a histogram bins a measurement, it does not group by a
       * value, and reusing the grouping keys would make a saved bar chart
       * turn into a histogram the moment the type changed.
       */
      binXFieldId: idSchema("type").optional(),
      binYFieldId: idSchema("type").optional(),
      bins: z.number().int().min(2).max(20).optional(),
      /**
       * M40 (ECharts): the 1-D types render from the same grouped stats;
       * heatmap and sankey (M40 P2) read `{key, key2, value}` cells, and
       * histogram (M40 P3) reads the same shape from binned numbers. This
       * enum mirrors the plugin's GRAPH_TYPES — the e2e proved the cost of
       * letting them drift: a type the plugin offered and this enum lacked
       * made the whole widget silently unstorable.
       */
      graphType: z
        .enum([
          "bar",
          "hbar",
          "line",
          "area",
          "pie",
          "donut",
          "rose",
          "funnel",
          "treemap",
          "gauge",
          "heatmap",
          "sankey",
          "histogram",
        ])
        .optional(),
      /** M40 P2: size preset — height in the plugin, row span in the host. */
      size: z.enum(["s", "m", "l", "xl"]).optional(),
    })
    .loose()
    .default({ agg: "count" }),
});

export const createDashboardSchema = z.object({
  name: z.string().min(1).max(200),
  widgets: z.array(dashboardWidgetSchema).default([]),
});

export const updateDashboardSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  widgets: z.array(dashboardWidgetSchema).optional(),
});

/**
 * The kind of a workflow trigger or action: the name of a registered plugin.
 *
 * This was an enum of the four triggers and four actions the engine shipped
 * with, which quietly made the M44 registries unreachable — a deployment that
 * installed a Slack-action or an inbound-webhook-trigger package could dispatch
 * it but could never *save* a workflow that used it, because the request never
 * got past this schema. The registry is the authority on what a deployment can
 * do, so the workflow routes check the kind against it and answer with the
 * kinds that do exist; the shape check stays here.
 */
const workflowKindSchema = z.string().min(1).max(64);

/**
 * A trigger is `{kind, …its own config}` — `kind` picks the plugin and the rest
 * belongs to it. Loose for the same reason an action's `config` is: a strict
 * object would silently drop a third-party trigger's settings on save, which is
 * worse than rejecting them.
 */
export const workflowTriggerSchema = z
  .object({
    kind: workflowKindSchema,
    typeId: idSchema("type").optional(),
    /** schedule: 5/6-field cron expression, evaluated every minute (M20). */
    cron: z.string().max(100).optional(),
    /**
     * Run once for each record of `typeId` that matches (B164), for a trigger
     * that is not itself about a record. The host's own key, declared here
     * beside `typeId`, which the host reads too. Absent means "once"; an empty
     * filter matches every record, as it does everywhere else.
     */
    each: filterTreeSchema.optional(),
  })
  .loose();

export const workflowActionSchema = z.object({
  kind: workflowKindSchema,
  /**
   * Run this step only for records matching this filter — the conditional
   * step, and the reason a workflow is no longer a straight line.
   *
   * An ordinary filter tree, the same object a view's filter and a table's
   * `valFilt` constraint are, so "amount is over 1000" means one thing in this
   * platform and a maker who has built a view already knows this control. The
   * engine evaluates it through `matchesFilterTree`, which is the same
   * evaluator `constraints.ts` uses on write.
   *
   * A sibling of `config` rather than a key inside it, deliberately: `config`
   * belongs to the plugin — "the rest belongs to it" — and an engine-owned key
   * living in that bag would collide the day a third-party action wants its
   * own `when`. Absent or empty means "always", exactly as an empty filter
   * matches every record everywhere else.
   *
   * If/else is two steps with opposite conditions rather than a branch node:
   * the stored shape stays a flat array, so the canvas, the run path and the
   * draft-with-AI vocabulary all keep working, and nesting cannot go
   * unbalanced.
   */
  when: filterTreeSchema.optional(),
  config: z
    .object({
      /** createEntry: target type; data template values may use {{fieldId}} placeholders. */
      typeId: idSchema("type").optional(),
      data: z.record(z.string(), z.unknown()).optional(),
      /** webhook: POST target. */
      url: z.string().optional(),
      /** ai (M38): prompt template ({{fieldId}} substituted) → answer written to targetFieldId. */
      prompt: z.string().max(4000).optional(),
      targetFieldId: idSchema("type").optional(),
    })
    .loose()
    .default({}),
});

export const createWorkflowSchema = z.object({
  name: z.string().min(1).max(200),
  enabled: z.boolean().default(true),
  trigger: workflowTriggerSchema.default({ kind: "manual" }),
  actions: z.array(workflowActionSchema).default([]),
});

export const updateWorkflowSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  enabled: z.boolean().optional(),
  trigger: workflowTriggerSchema.optional(),
  actions: z.array(workflowActionSchema).optional(),
});

/**
 * M57 guided wizards. A step either creates a record of a type or edits one
 * produced by an earlier step. `prefill` wires field values: a literal
 * default (legacy `src: def`) or a field copied from an earlier step's
 * record (legacy `src: prev`).
 */
export const wizardPrefillSchema = z.union([
  z.object({ src: z.literal("def"), value: z.unknown() }),
  z.object({ src: z.literal("prev"), stepId: z.string().min(1), fieldId: idSchema("type") }),
]);

export const wizardStepSchema = z.object({
  /** Stable id other steps use to reference this one's output. */
  id: z.string().min(1).max(40),
  kind: z.enum(["create", "edit", "notify"]),
  title: z.string().max(200).optional(),
  /** create/edit only: which table the step's record belongs to. */
  typeId: idSchema("type").optional(),
  /** Field ids shown on the form; empty = every field of the type. */
  fields: z.array(idSchema("type")).default([]),
  /** create only: run without a form, from prefill values (legacy silent). */
  silent: z.boolean().optional(),
  /** edit only: which earlier step produced the record to edit. */
  targetStepId: z.string().min(1).optional(),
  prefill: z.record(idSchema("type"), wizardPrefillSchema).default({}),
  /**
   * notify only: a templated email, {{fieldId}} resolved server-side against
   * every record this run has produced so far (later steps win on a field id
   * collision) before the step is journalled — see `wizards.ts`'s advance
   * route. No form is shown; it fires automatically like a silent step.
   */
  notifyTo: z.string().max(500).optional(),
  notifySubject: z.string().max(200).optional(),
  notifyBody: z.string().max(4000).optional(),
});

export type WizardStep = z.infer<typeof wizardStepSchema>;

export const createWizardSchema = z.object({
  name: z.string().min(1).max(200),
  enabled: z.boolean().default(true),
  welcomeText: z.string().max(4000).nullish(),
  exitText: z.string().max(4000).nullish(),
  steps: z.array(wizardStepSchema).max(50).default([]),
  /** M57 P2: NULL = every member with wizard.start/wizard.cancel; else only these user ids (+ admins). */
  restrictedTo: z.array(idSchema("user")).nullish(),
});

export const updateWizardSchema = createWizardSchema.partial();

export const importRowsSchema = z.object({
  typeId: idSchema("type"),
  /** columns[i] is the target fieldId for CSV column i, or null to skip. */
  columns: z.array(idSchema("type").nullable()),
  rows: z.array(z.array(z.string())),
  /** B19: per-column converter settings, aligned with `columns`. */
  columnOptions: z
    .array(
      z
        .object({
          decimalComma: z.boolean().optional(),
          dateFormat: z.enum(["dmy", "mdy"]).optional(),
          split: z.string().max(8).optional(),
        })
        .nullable(),
    )
    .optional(),
  /** B19 nested-table import: one parent record for every row… */
  parentId: idSchema("entry").optional(),
  /** …or the index of the CSV column naming each row's parent. */
  parentColumn: z.number().int().min(0).optional(),
});

/** Container kind in the types tree; not a plugin field type. */
export const OBJECT_KIND = "object";

/**
 * A notebook page (M60): an entry of this type kind is one page — a title and
 * a rich-text body, tree-nested under other pages via `parentId` exactly as a
 * sub-table nests under a table. Not a plugin field type either.
 */
export const PAGE_KIND = "page";

/**
 * Every `types.kind` that owns physical entry storage — its own `ent_<id>`
 * table (`typeTables.ts`), participation in quota counts, backups and the
 * cross-type queries in `typeScope.ts`. `OBJECT_KIND` and `PAGE_KIND` are
 * both "structural" in this sense; a plugin field kind never is.
 */
export const ENTRY_HOLDING_KINDS: ReadonlySet<string> = new Set([OBJECT_KIND, PAGE_KIND]);

/** Whether a `types.kind` owns its own entries table — see {@link ENTRY_HOLDING_KINDS}. */
export function isEntryHoldingKind(kind: string): boolean {
  return ENTRY_HOLDING_KINDS.has(kind);
}
