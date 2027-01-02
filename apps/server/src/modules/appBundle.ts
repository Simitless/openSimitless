import { dataSchema, isEntryHoldingKind, newId, PAGE_KIND } from "@simitless/core";
import type { PluginRegistry } from "@simitless/plugin-sdk";
import { themeSchema } from "@simitless/plugin-sdk/theme";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { DataConnection, DataDb } from "../db/routing";
import { sanitizeTemplateBody } from "./docTemplates";
import { nextStorageKey } from "./entries/storageKeys";
import {
  assertRelationBudget,
  createTypeTableStatements,
  RELATIONS_PER_TYPE,
} from "./entries/typeTables";
import { remapIdsInJson } from "./remapIds";
import { firstFreeSlug, slugBase, takenAppSlugs } from "./slugs";
import { withFreshTypeSecrets } from "./typeSecrets";

const { applications, dashboards, docTemplates, perspectives, types, workflows } = dataSchema;

/**
 * The portable app bundle (M24 export/import, the M21 template mechanic, and
 * workspace backups): building a definition from a live app, validating one,
 * remapping its ids, and instantiating it as a new app. Shared by the
 * import/export routes, the AI app generator and backup restore so there is
 * exactly one implementation of each step.
 */

/** How much identity data an open app collects from guests. */
const collectFieldSchema = z.enum(["off", "optional", "required"]);

/**
 * A user-supplied URL that the UI will render as a link or image source. Only
 * http(s) or same-origin relative URLs are allowed — this blocks stored XSS via
 * `javascript:`/`data:` schemes (termsUrl becomes an <a href>, iconUrl an <img
 * src>). Empty/absent is fine.
 */
const safeUrl = (max: number) =>
  z
    .string()
    .max(max)
    .nullable()
    .refine((v) => v === null || v === "" || /^https?:\/\//i.test(v) || v.startsWith("/"), {
      message: "must be an http(s) or relative URL",
    });

/** M52: the app-edition options bag. A PATCH merges these into `config`. */
export const appConfigPatchSchema = z
  .object({
    description: z.string().max(2000).nullable(),
    // Rendered into a colour swatch / inline style — keep to a safe charset so
    // it can't break out of the style context.
    brandColor: z
      .string()
      .max(32)
      .regex(/^[#a-zA-Z0-9(),.%\s-]*$/, "invalid colour")
      .nullable(),
    /** B180: how the app looks, as choices; its main colour is `brandColor`. NULL = as the platform does. */
    theme: themeSchema.nullable(),
    /** Uploaded custom app-icon image URL (overrides the emoji/placeholder). */
    iconUrl: safeUrl(500),
    hideBreadcrumbs: z.boolean(),
    hideFooter: z.boolean(),
    useAppIcon: z.boolean(),
    /**
     * B32 (legacy `greyhead`): render the app header without the brand tint.
     * The brand colour still drives the rest of the palette — this is for the
     * app whose header reads better plain, not a way to unset the colour.
     */
    greyHeader: z.boolean(),
    /**
     * B32 (legacy `wl`): drop the platform attribution from this app's public
     * surfaces. The record-level equivalent already shipped with B15's chrome
     * flags (`noFootCopyright`); this is the same choice at app level, for the
     * pages a stranger actually lands on.
     *
     * Note this is attribution only. Reselling apps under your own brand is a
     * different thing entirely and lives in the commercial layer — see
     * `workspace.selling` in the capability registry.
     */
    whiteLabel: z.boolean(),
    /**
     * B27 P2 — the notebook page this app shows a visitor at its own public
     * URL (and at its M49 custom domain). An id rather than a flag on the
     * page, because "which page is the front door" is a property of the app:
     * exactly one page can hold it, and asking the app is how you find out
     * without reading every page.
     *
     * Not validated as a live page id here: an app definition travels through
     * exports, templates and backups, where ids are remapped, and a config
     * that refused to import because a page had not been created yet would be
     * worse than one that quietly names nothing. The public route resolves it
     * and 404s when it names nothing, which is the same answer a visitor gets
     * for an app that never had a landing.
     */
    landingPageId: z.string().max(64).nullable(),
    /**
     * M60 — the notebook pages this app's **portal** shows its end-users.
     *
     * A list on the app for the same reason `landingPageId` is one: "which
     * pages the portal shows" is a property of the app's portal, one read
     * serves the portal's whole navigation, and it travels through export,
     * template and backup id-remapping the way every other id in this config
     * does.
     *
     * Not a flag on the page type, which is the shape a *table* uses
     * (`config.portal`). A type-level flag would expose the whole notebook,
     * and the notebook is where makers keep their runbooks as well as their
     * help pages — the granularity has to be the page.
     *
     * Not validated as live page ids here, for the same reason as the landing
     * above: an id that names nothing simply does not appear in the portal.
     */
    portalPageIds: z.array(z.string().max(64)).max(200).nullable(),
    termsUrl: safeUrl(500),
    welcomeMessage: z.string().max(2000).nullable(),
    // Partial: absent means "off", matching the client type and the guest
    // capture UI, which patches one key at a time. (Pre-B15 this required
    // all three keys, which no caller ever satisfied — the key was write-only
    // until the capture feature landed.)
    collectUserData: z
      .object({
        name: collectFieldSchema,
        email: collectFieldSchema,
        phone: collectFieldSchema,
      })
      .partial(),
    /** B15 guest capture (legacy addToWorkspace): a captured visitor with an
     * account is also added to the workspace as a viewer. */
    addToWorkspace: z.boolean(),
    /** M53: default data-licence id (see the web-side licence catalogue). */
    licence: z.string().max(64).nullable(),
    /** M48: allow external end-users to sign up for a portal to this app. */
    portalSignup: z.boolean(),
    /**
     * M48: what an end-user's self-service erasure does to the records they
     * submitted. Absent/"detach" (the default) keeps them and severs
     * `created_by`; "delete" removes them, and only a maker who knows their
     * own retention obligations can ask for that. See `portalPrivacy.ts`.
     *
     * Declared here rather than left to travel in the loose bag because
     * `.strip()` below drops what it does not know: an undeclared key is
     * silently discarded on the way in, which is exactly how a maker's
     * choice would have gone missing without the e2e that caught it.
     */
    portalErasure: z.enum(["detach", "delete"]),
    /** M58: content languages records can carry translations for. */
    contentLangs: z.array(z.string().min(2).max(10)).max(24),
  })
  .partial()
  // strip (not strict): an app exported by a NEWER build carrying an extra
  // config key must import/clone by dropping the unknown key, not failing whole.
  .strip();

/** Enough to fill a demonstration, and too few to move an app's data with. */
const MAX_SAMPLE_ENTRIES = 1000;

const sampleEntrySchema = z.object({
  id: z.string().min(1).max(64),
  typeId: z.string(),
  /** The record of the enclosing table, for one of a nested table. */
  parentId: z.string().nullable().default(null),
  data: z.record(z.string(), z.unknown()),
});
export type SampleEntry = z.infer<typeof sampleEntrySchema>;

/** Portable app definition (M24 export/import; the M21 template mechanic). */
export const definitionSchema = z.object({
  version: z.literal(1),
  name: z.string().min(1).max(200),
  icon: z.string().max(16).nullable().optional(),
  /** Category labels travel with the app so a clone/template keeps them. */
  labels: z.array(z.string().min(1).max(40)).max(20).default([]),
  types: z
    .array(
      z.object({
        id: z.string(),
        parentId: z.string().nullable(),
        kind: z.string().max(100),
        name: z.string().max(300),
        config: z.record(z.string(), z.unknown()).default({}),
        sortOrder: z.number().int().default(0),
      }),
    )
    .max(2000),
  perspectives: z.array(z.record(z.string(), z.unknown())).max(500).default([]),
  dashboards: z.array(z.record(z.string(), z.unknown())).max(200).default([]),
  workflows: z.array(z.record(z.string(), z.unknown())).max(200).default([]),
  /** M44 app main view; any typeId/dashboardId inside is id-remapped on import. */
  mainView: z
    .object({ kind: z.string().max(50), config: z.record(z.string(), z.unknown()).default({}) })
    .nullable()
    .default(null),
  /** M52 app-edition options bag (description, branding, landing). */
  config: appConfigPatchSchema.nullable().default(null),
  /**
   * Example records a template comes with (B175), values keyed by field id.
   * Nothing here ever writes them: an export is an app's configuration and its
   * records stay where they are. Absent rather than empty, so that a
   * definition without any is the same bytes it always was, which the
   * certification digest counts on.
   */
  entries: z.array(sampleEntrySchema).max(MAX_SAMPLE_ENTRIES).optional(),
  /**
   * The documents its records are printed as (B179): an invoicing app whose
   * copy cannot print an invoice is half of one. Absent when there are none,
   * for the same reason as above.
   */
  documents: z
    .array(
      z.object({
        id: z.string().min(1).max(64),
        typeId: z.string(),
        name: z.string().min(1).max(200),
        body: z.string().max(200_000),
      }),
    )
    .max(200)
    .optional(),
});

export type AppDefinition = z.infer<typeof definitionSchema>;

/**
 * Build an app's portable definition (no entries) + its application row.
 *
 * This one projection backs export, template creation, the M41 certification
 * digest, config-history snapshots and backup archives — so "what counts as
 * the app's configuration" has a single definition rather than one per
 * feature. Keep it that way: a second copy silently drifts, and every digest
 * computed from it stops agreeing.
 *
 * Rows keep their real ids: a config-history snapshot must be restorable onto
 * the same app without breaking the entry data that references those field ids
 * (the import path is what remaps ids, when cloning into a NEW app).
 *
 * It also keeps the tables' create-link and inbound-hook secrets, for the same
 * fidelity: the callers that let a definition leave the workspace strip them
 * with `definitionWithoutSecrets` (modules/typeSecrets.ts explains which).
 */
export async function buildAppDefinition(db: DataDb, workspaceId: string, appId: string) {
  const [application] = await db
    .select()
    .from(applications)
    .where(and(eq(applications.workspaceId, workspaceId), eq(applications.id, appId)))
    .limit(1);
  if (!application) return null;
  const where = (table: { workspaceId: unknown; appId: unknown }) =>
    and(eq(table.workspaceId as never, workspaceId), eq(table.appId as never, appId));
  const [typeRows, perspectiveRows, dashboardRows, workflowRows, documents] = await Promise.all([
    db.select().from(types).where(where(types)),
    db.select().from(perspectives).where(where(perspectives)),
    db.select().from(dashboards).where(where(dashboards)),
    db.select().from(workflows).where(where(workflows)),
    db
      .select({
        id: docTemplates.id,
        typeId: docTemplates.typeId,
        name: docTemplates.name,
        body: docTemplates.body,
      })
      .from(docTemplates)
      .where(where(docTemplates))
      // The digest of a definition is of its bytes, so they come in one order.
      .orderBy(docTemplates.id),
  ]);
  const strip = <
    T extends { workspaceId?: unknown; appId?: unknown; createdAt?: unknown; updatedAt?: unknown },
  >(
    row: T,
  ) => {
    const { workspaceId: _ws, appId: _app, createdAt: _c, updatedAt: _u, ...rest } = row;
    return rest;
  };
  const definition = {
    version: 1 as const,
    name: application.name,
    icon: (application.icon as string | null) ?? null,
    labels: (application.labels as string[] | null) ?? [],
    types: typeRows.map(strip),
    perspectives: perspectiveRows.map(strip),
    dashboards: dashboardRows.map(strip),
    workflows: workflowRows.map(strip),
    mainView:
      (application.mainView as { kind: string; config: Record<string, unknown> } | null) ?? null,
    config: (application.config as Record<string, unknown> | null) ?? null,
    ...(documents.length > 0 ? { documents } : {}),
  };
  return { application, definition };
}

/**
 * Validate the type graph before doing anything: a hand-crafted (non-export)
 * definition could carry unknown field kinds or a cyclic/self parent chain
 * that the schema designer/renderer then chokes on. Null = valid.
 */
export function definitionGraphError(
  definition: AppDefinition,
  registry: PluginRegistry,
): string | null {
  const nodeById = new Map(definition.types.map((node) => [node.id, node]));
  for (const node of definition.types) {
    if (!isEntryHoldingKind(node.kind) && !registry.getFieldType(node.kind))
      return `unknown field kind "${node.kind}"`;
    if (node.parentId !== null && !nodeById.has(node.parentId))
      return `type "${node.name}" references a missing parent`;
  }
  // Walk each node's parent chain; a cycle (or self-parent) is rejected.
  for (const start of definition.types) {
    const seen = new Set<string>();
    let cursor: string | null = start.id;
    while (cursor !== null) {
      if (seen.has(cursor)) return "the type hierarchy contains a cycle";
      seen.add(cursor);
      cursor = nodeById.get(cursor)?.parentId ?? null;
    }
  }
  for (const document of definition.documents ?? [])
    if (!isEntryHoldingKind(nodeById.get(document.typeId)?.kind ?? ""))
      return `document "${document.name}" belongs to no table of this app`;
  const entryById = new Map((definition.entries ?? []).map((entry) => [entry.id, entry]));
  if (entryById.size !== (definition.entries ?? []).length) return "two records have the same id";
  for (const entry of definition.entries ?? []) {
    const table = nodeById.get(entry.typeId);
    if (!table || !isEntryHoldingKind(table.kind))
      return `record "${entry.id}" belongs to no table of this app`;
    // A page's parent is another page; any other record's is of the table around its own.
    const within = table.kind === PAGE_KIND ? table.id : table.parentId;
    const parent = entry.parentId === null ? null : entryById.get(entry.parentId);
    const misplaced =
      entry.parentId === null
        ? table.kind !== PAGE_KIND && within !== null
        : !parent || parent.typeId !== within;
    if (misplaced) return `record "${entry.id}" is not under a record of the right table`;
  }
  return null;
}

/**
 * Register every id the definition carries in `idMap`, each mapped to a fresh
 * typed id of its entity. Callers may add further mappings (backup restore
 * adds entry ids) before applying the map in one string-level pass.
 */
export function collectDefinitionIdMap(
  definition: AppDefinition,
  idMap: Map<string, string> = new Map(),
): Map<string, string> {
  const remapId = (
    oldId: string,
    entity: "type" | "perspective" | "dashboard" | "workflow" | "entry" | "docTemplate",
  ) => {
    if (!idMap.has(oldId)) idMap.set(oldId, newId(entity));
  };
  for (const node of definition.types) remapId(node.id, "type");
  for (const row of definition.perspectives)
    if (typeof row.id === "string") remapId(row.id, "perspective");
  for (const row of definition.dashboards)
    if (typeof row.id === "string") remapId(row.id, "dashboard");
  for (const row of definition.workflows)
    if (typeof row.id === "string") remapId(row.id, "workflow");
  for (const entry of definition.entries ?? []) remapId(entry.id, "entry");
  for (const document of definition.documents ?? []) remapId(document.id, "docTemplate");
  return idMap;
}

/**
 * One string-level pass remaps every occurrence of the old ids, covering
 * configs, {{fieldId}} templates and formulas alike.
 */
export function remapDefinition(
  definition: AppDefinition,
  idMap: Map<string, string>,
): AppDefinition {
  return definitionSchema.parse(JSON.parse(remapIdsInJson(JSON.stringify(definition), idMap)));
}

/**
 * Instantiate an (already remapped) definition as a new app.
 * All-or-nothing: a bad definition must not leave an orphan app behind.
 *
 * "All of it" now includes the storage: every `kind: "object"` node in the
 * definition gets its table here, in the same transaction as its `types` row.
 * An import is the one path that creates a whole tree of tables at once, so it
 * is also the one that has to check the relation budget as a batch rather than
 * one table at a time (DESIGN-STORAGE.md §7: create in batches, and refuse
 * clearly rather than failing somewhere further down).
 */
export async function insertAppFromDefinition(
  connection: DataConnection,
  workspaceId: string,
  userId: string,
  remapped: AppDefinition,
) {
  const { db } = connection;
  const tableNodes = remapped.types.filter((node) => isEntryHoldingKind(node.kind));
  if (tableNodes.length > 0) {
    // In relations, not tables: the budget counts every relation a type brings,
    // so reserving one per table let an import of 100 tables through on a
    // schema with room for 100 relations and 700 to find.
    await assertRelationBudget(
      connection.sql,
      connection.schema,
      tableNodes.length * RELATIONS_PER_TYPE,
    );
  }
  // The app's address in this workspace. This used to end in eight random
  // hex digits, always — a cheap way never to collide, paid for by every
  // template and every import arriving as `crm-74ae5420`.
  const slug = firstFreeSlug(slugBase(remapped.name, "app"), await takenAppSlugs(db, workspaceId));
  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(applications)
      .values({
        workspaceId,
        name: remapped.name,
        slug,
        icon: remapped.icon ?? null,
        labels: remapped.labels ?? [],
        createdBy: userId,
        mainView: remapped.mainView ?? null,
        config: remapped.config ?? null,
      })
      .returning();
    if (!created) throw new Error("insert returned no row");

    if (remapped.types.length > 0) {
      // M61: fields need a storage key, and an imported app arrives as a whole
      // tree rather than one field at a time, so number them here in the same
      // order the type route would have. The high-water mark goes on each
      // parent table so later additions carry on from the right place instead
      // of colliding with a key this import already issued.
      const issued = new Map<string, number>();
      const keyed = remapped.types.map((node) => {
        if (isEntryHoldingKind(node.kind) || !node.parentId) return { node, storageKey: null };
        const next = (issued.get(node.parentId) ?? 0) + 1;
        issued.set(node.parentId, next);
        return { node, storageKey: nextStorageKey(next - 1) };
      });
      await tx.insert(types).values(
        keyed.map(({ node, storageKey }) => {
          // A new app never inherits a create link or hook secret from its
          // source: see modules/typeSecrets.ts for every path that lands here.
          const config = withFreshTypeSecrets(node.config ?? {});
          return {
            id: node.id,
            workspaceId,
            appId: created.id,
            parentId: node.parentId,
            kind: node.kind,
            name: node.name,
            config: issued.has(node.id) ? { ...config, keyHighWater: issued.get(node.id) } : config,
            storageKey,
            sortOrder: node.sortOrder,
          };
        }),
      );
    }
    // The tables themselves, inside the same transaction as the rows that
    // declare them: a failed import must not leave tables behind, and a
    // committed one must not leave a type with nowhere to store records.
    for (const node of tableNodes) {
      for (const statement of createTypeTableStatements(connection.schema, node.id)) {
        await tx.execute(sql.raw(statement));
      }
    }
    const insertRows = async (
      table: typeof perspectives | typeof dashboards | typeof workflows,
      rows: Record<string, unknown>[],
    ) => {
      if (rows.length === 0) return;
      await tx
        .insert(table)
        .values(rows.map((row) => ({ ...row, workspaceId, appId: created.id })) as never);
    };
    await insertRows(perspectives, remapped.perspectives);
    await insertRows(dashboards, remapped.dashboards);
    await insertRows(workflows, remapped.workflows);
    if (remapped.documents?.length)
      await tx.insert(docTemplates).values(
        remapped.documents.map((document) => ({
          ...document,
          // A definition is a file, and a file can have been written by anybody.
          body: sanitizeTemplateBody(document.body),
          workspaceId,
          appId: created.id,
          createdBy: userId,
        })) as never,
      );
    return created;
  });
}
