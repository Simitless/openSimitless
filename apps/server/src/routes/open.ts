import { controlSchema, dataSchema, entryDataSchema, idSchema, OBJECT_KIND } from "@simitless/core";
import { and, desc, eq, isNull } from "drizzle-orm";
import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { controlDb } from "../db/control";
import { type DataDb, dataDbForWorkspace } from "../db/routing";
import { scrubEntryData } from "../modules/entries/acl";
import { collectRefIds, displayValueOf } from "../modules/entries/display";
import { entryTableFor } from "../modules/entries/entryTable";
import { contentLangsOf, resolveEntryData, translateOptionLabels } from "../modules/entries/i18n";
import { prepareEntryData } from "../modules/entries/prepare";
import { fromStorage, i18nFromStorage, toStorage } from "../modules/entries/storageEncoding";
import { loadReferencedEntries } from "../modules/entries/typeScope";
import { uniqueConstraintErrors } from "../modules/entries/unique";
import { type FieldRow, validateEntryData } from "../modules/entries/validate";
import { toCells } from "../modules/entries/wire";
import { signConfigFileUrls, signFileUrlsInRows } from "../modules/fileUrls";
import { entryQuotaError } from "../modules/quota";
import { registry } from "../plugins";
import { bus } from "../realtime";
import { hashPassphrase } from "./applications";

const { applications, types } = dataSchema;

const submitSchema = z.object({
  typeId: idSchema("type"),
  data: entryDataSchema,
  passphrase: z.string().max(300).optional(),
});

interface OpenApp {
  id: string;
  name: string;
  icon: unknown;
  open: boolean;
  openPassphrase: string | null;
  openSubmit: boolean;
  customCss: string | null;
  config: unknown;
}

/**
 * Public app access (legacy open apps + setOpenPassphrase + guest submit).
 * No session: reachable only when the app is flagged open; an optional
 * passphrase gates every request. Reads are viewer-scrubbed and read-only;
 * guest submissions go through the normal validation pipeline.
 */
export default async function openRoutes(app: FastifyInstance) {
  async function loadOpenApp(
    db: DataDb,
    workspaceId: string,
    appId: string,
    reply: FastifyReply,
    passphrase: string | undefined,
  ): Promise<OpenApp | null> {
    const [application] = await db
      .select({
        id: applications.id,
        name: applications.name,
        icon: applications.icon,
        open: applications.open,
        openPassphrase: applications.openPassphrase,
        openSubmit: applications.openSubmit,
        customCss: applications.customCss,
        config: applications.config,
      })
      .from(applications)
      .where(and(eq(applications.workspaceId, workspaceId), eq(applications.id, appId)))
      .limit(1);
    if (!application || !application.open) {
      void reply.code(404).send({ error: "app not found or not public" });
      return null;
    }
    if (application.openPassphrase) {
      const provided = passphrase ?? "";
      // Hashed going forward; plaintext comparison covers pre-M27 rows.
      const matches =
        application.openPassphrase === hashPassphrase(provided) ||
        application.openPassphrase === provided;
      if (!matches) {
        void reply.code(401).send({ error: "passphrase required", needsPassphrase: true });
        return null;
      }
    }
    return application;
  }

  /** App meta + schema (root tables and their fields). */
  app.get("/open/:workspaceId/:appId", async (request, reply) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const { passphrase } = request.query as { passphrase?: string };
    const { db } = await dataDbForWorkspace(workspaceId);
    const application = await loadOpenApp(db, workspaceId, appId, reply, passphrase);
    if (!application) return;
    const nodes = await db
      .select({
        id: types.id,
        parentId: types.parentId,
        kind: types.kind,
        name: types.name,
        config: types.config,
        storageKey: types.storageKey,
        sortOrder: types.sortOrder,
      })
      .from(types)
      .where(and(eq(types.workspaceId, workspaceId), eq(types.appId, appId)));
    const rootTables = nodes.filter((node) => node.kind === OBJECT_KIND && node.parentId === null);
    return {
      name: application.name,
      icon: application.icon,
      openSubmit: application.openSubmit,
      customCss: application.customCss,
      /** M58: languages visitors can switch the content to. */
      contentLangs: contentLangsOf(application.config),
      // Guests are not members, so sign the branding image URL.
      config: signConfigFileUrls(application.config, Date.now() / 1000),
      tables: rootTables.map((table) => ({
        id: table.id,
        name: table.name,
        fields: nodes.filter((node) => node.parentId === table.id && node.kind !== OBJECT_KIND),
      })),
    };
  });

  /**
   * B25 auto T&C (legacy app/legal): the composable facts a legal page
   * needs — who operates the app, how it is accessed, under which data
   * licence — same passphrase gate as the app itself.
   */
  app.get("/open/:workspaceId/:appId/legal", async (request, reply) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const { passphrase } = request.query as { passphrase?: string };
    const { db } = await dataDbForWorkspace(workspaceId);
    const application = await loadOpenApp(db, workspaceId, appId, reply, passphrase);
    if (!application) return;
    const config = (application.config ?? {}) as {
      description?: string;
      licence?: string | null;
      termsUrl?: string | null;
    };
    const [workspace] = await controlDb
      .select({ name: controlSchema.workspaces.name })
      .from(controlSchema.workspaces)
      .where(eq(controlSchema.workspaces.id, workspaceId))
      .limit(1);
    const [owner] = await controlDb
      .select({ name: controlSchema.users.name })
      .from(controlSchema.workspaceMembers)
      .innerJoin(
        controlSchema.users,
        eq(controlSchema.users.id, controlSchema.workspaceMembers.userId),
      )
      .where(
        and(
          eq(controlSchema.workspaceMembers.workspaceId, workspaceId),
          eq(controlSchema.workspaceMembers.role, "owner"),
        ),
      )
      .limit(1);
    return {
      appName: application.name,
      description: config.description ?? null,
      workspaceName: workspace?.name ?? null,
      operatorName: owner?.name || null,
      licence: config.licence ?? null,
      termsUrl: config.termsUrl ?? null,
      openSubmit: application.openSubmit,
    };
  });

  /** Read-only entries of one table (viewer-scrubbed). */
  app.get("/open/:workspaceId/:appId/entries", async (request, reply) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const { typeId, passphrase, lang } = request.query as {
      typeId?: string;
      passphrase?: string;
      /** M58: serve translated content for this language where it exists. */
      lang?: string;
    };
    if (!typeId) return reply.code(400).send({ error: "typeId is required" });
    const { db } = await dataDbForWorkspace(workspaceId);
    const application = await loadOpenApp(db, workspaceId, appId, reply, passphrase);
    if (!application) return;
    const fields = (await db
      .select({
        id: types.id,
        kind: types.kind,
        name: types.name,
        config: types.config,
        storageKey: types.storageKey,
      })
      .from(types)
      .where(and(eq(types.workspaceId, workspaceId), eq(types.parentId, typeId)))) as FieldRow[];
    // Only declared content languages resolve — a stray ?lang is a no-op.
    const contentLang =
      lang && contentLangsOf(application.config).includes(lang) ? lang : undefined;
    const table = entryTableFor(typeId);
    const rows = (
      await db
        .select()
        .from(table)
        .where(
          and(eq(table.workspaceId, workspaceId), eq(table.appId, appId), isNull(table.parentId)),
        )
        .orderBy(desc(table.updatedAt))
        .limit(100)
    ).map((row) => ({
      id: row.id,
      typeId,
      data: toCells(
        translateOptionLabels(
          resolveEntryData(
            scrubEntryData(fields, fromStorage(fields, row.data), "viewer"),
            i18nFromStorage(fields, row.i18n),
            contentLang,
            fields,
          ),
          fields,
          contentLang,
        ),
        fields,
        registry,
      ),
    }));
    // Labels for relation values so public cells stay readable. Grouped by the
    // table each relation field targets, so every referenced row is decoded
    // with its OWN type's fields — reading it with this table's would compile
    // and map the values to the wrong fields.
    const { entryIdsByType } = collectRefIds(fields, rows);
    const refs: Record<string, string> = {};
    if (entryIdsByType.size > 0) {
      const referenced = await loadReferencedEntries(db, workspaceId, entryIdsByType);
      const fieldsByType = new Map<string, FieldRow[]>();
      const configByType = new Map<string, Record<string, unknown>>();
      for (const reference of referenced) {
        let referenceFields = fieldsByType.get(reference.typeId);
        if (!referenceFields) {
          referenceFields = (await db
            .select({
              id: types.id,
              kind: types.kind,
              name: types.name,
              config: types.config,
              storageKey: types.storageKey,
            })
            .from(types)
            .where(
              and(eq(types.workspaceId, workspaceId), eq(types.parentId, reference.typeId)),
            )) as FieldRow[];
          fieldsByType.set(reference.typeId, referenceFields);
          const [typeRow] = await db
            .select({ config: types.config, storageKey: types.storageKey })
            .from(types)
            .where(and(eq(types.workspaceId, workspaceId), eq(types.id, reference.typeId)))
            .limit(1);
          configByType.set(reference.typeId, (typeRow?.config ?? {}) as Record<string, unknown>);
        }
        // Scrubbed with the referenced type's own fields: this route already
        // reads its main rows as a viewer, and a label computed from a hidden
        // column on the *referenced* type is the same disclosure by another
        // route. Same fix as `routes/public.ts`.
        refs[reference.id] = displayValueOf(
          referenceFields,
          scrubEntryData(referenceFields, fromStorage(referenceFields, reference.data), "viewer"),
          registry,
          reference.id,
          configByType.get(reference.typeId),
        );
      }
    }
    // Guests have no session, so sign any /files image URLs for display.
    return { entries: signFileUrlsInRows(rows, Date.now() / 1000), refs };
  });

  /** Guest submission (legacy public data collection). */
  app.post(
    "/open/:workspaceId/:appId/entries",
    { schema: { zodBody: submitSchema } },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const body = submitSchema.parse(request.body);
      const { db } = await dataDbForWorkspace(workspaceId);
      const application = await loadOpenApp(db, workspaceId, appId, reply, body.passphrase);
      if (!application) return;
      if (!application.openSubmit)
        return reply.code(403).send({ error: "this app does not accept public submissions" });

      const [typeNode] = await db
        .select({ parentId: types.parentId, appId: types.appId })
        .from(types)
        .where(and(eq(types.workspaceId, workspaceId), eq(types.id, body.typeId)))
        .limit(1);
      if (!typeNode || typeNode.appId !== appId || typeNode.parentId !== null)
        return reply.code(400).send({ error: "submissions go to a root table of this app" });

      const quotaError = await entryQuotaError(db, workspaceId, 1);
      if (quotaError) return reply.code(403).send({ error: quotaError });

      const fields = (await db
        .select({
          id: types.id,
          kind: types.kind,
          name: types.name,
          config: types.config,
          storageKey: types.storageKey,
        })
        .from(types)
        .where(
          and(eq(types.workspaceId, workspaceId), eq(types.parentId, body.typeId)),
        )) as FieldRow[];
      const data = prepareEntryData(fields, body.data, registry, { isCreate: true });
      const errors = validateEntryData(fields, data, registry);
      if (errors.length > 0) return reply.code(422).send({ errors });
      // Unique constraints apply to anonymous guest submissions too.
      const uniqueErrors = await uniqueConstraintErrors(db, workspaceId, body.typeId, fields, data);
      if (uniqueErrors.length > 0) return reply.code(422).send({ errors: uniqueErrors });

      const submitTable = entryTableFor(body.typeId);
      const [entry] = await db
        .insert(submitTable)
        .values({
          workspaceId,
          appId,
          data: toStorage(fields, data),
          createdBy: null,
        })
        .returning({ id: submitTable.id });
      bus.publish({ scope: "entries", action: "created", workspaceId, appId, typeId: body.typeId });
      return reply.code(201).send({ id: entry?.id, ok: true });
    },
  );
}
