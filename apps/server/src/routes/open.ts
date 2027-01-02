import { createHmac, timingSafeEqual } from "node:crypto";
import {
  controlSchema,
  dataSchema,
  entryDataSchema,
  idSchema,
  OBJECT_KIND,
  PAGE_KIND,
} from "@simitless/core";
import { lookOf } from "@simitless/plugin-sdk/theme";
import { and, desc, eq, isNull } from "drizzle-orm";
import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { requireAppAccess } from "../auth/appAccess";
import { appsOriginOf, hostSiteOf } from "../modules/hostSite";
import { resolvePublicAddress } from "../modules/publicAddress";
import { loadPublicPage } from "../modules/publicPage";
import {
  requireCapability,
  requireUser,
  requireWorkspaceMember,
  sessionForWorkspace,
} from "../auth/session";
import { env } from "../config";
import { controlDb } from "../db/control";
import { type DataDb, dataDbForWorkspace } from "../db/routing";
import { scrubEntryData } from "../modules/entries/acl";
import { collectRefIds, displayValueOf } from "../modules/entries/display";
import { entryTableFor } from "../modules/entries/entryTable";
import {
  contentLangsOf,
  resolveEntryData,
  scrubI18n,
  translateOptionLabels,
} from "../modules/entries/i18n";
import { writeRulesOf } from "../modules/entries/constraints";
import { aggregateRuleErrors } from "../modules/entries/childAggregates";
import { periodLockErrors } from "../modules/entries/periodLock";
import { prepareEntryData } from "../modules/entries/prepare";
import { applySequences } from "../modules/entries/sequence";
import { fromStorage, i18nFromStorage, toStorage } from "../modules/entries/storageEncoding";
import { loadReferencedEntries } from "../modules/entries/typeScope";
import { uniqueConstraintErrors } from "../modules/entries/unique";
import { type FieldRow, validateEntryData } from "../modules/entries/validate";
import { toCells } from "../modules/entries/wire";
import { signConfigFileUrls, signFileUrlsInRows } from "../modules/fileUrls";
import { entryQuotaError } from "../modules/quota";
import { resolveScopeZone, resolveRequestZone } from "../modules/requestZone";
import { scheduleRecompute } from "../modules/entries/recompute";
import { registry } from "../plugins";
import { bus } from "../realtime";
import { hashPassphrase, normalizePassphrase } from "./applications";

const { applications, types } = dataSchema;

const submitSchema = z.object({
  typeId: idSchema("type"),
  data: entryDataSchema,
  passphrase: z.string().max(300).optional(),
  /** B15 guest capture: proof the visitor went through the interstitial. */
  captureToken: z.string().max(200).optional(),
});

const accessSchema = z.object({
  passphrase: z.string().max(300).optional(),
  name: z.string().max(200).optional(),
  email: z.string().max(320).optional(),
  phone: z.string().max(60).optional(),
});

type CollectField = "off" | "optional" | "required";
interface CollectUserData {
  name?: CollectField;
  email?: CollectField;
  phone?: CollectField;
}

/** B15 guest capture: does this app want the interstitial at all? */
function captureWanted(config: unknown): CollectUserData | null {
  const collect = (config as { collectUserData?: CollectUserData } | null)?.collectUserData;
  if (!collect) return null;
  const active = [collect.name, collect.email, collect.phone].some(
    (field) => field === "optional" || field === "required",
  );
  return active ? collect : null;
}

/**
 * The visitor's proof of capture: `${exp}.${hmac}` over workspace+app+expiry,
 * same secret and shape as the signed file URLs. Long-lived (90 days) — the
 * legacy equivalent was roles granted to the guest account, which never
 * expired; the gate is lead capture, not security.
 */
const CAPTURE_TTL_SECONDS = 90 * 24 * 3600;

function signCaptureToken(workspaceId: string, appId: string, exp: number): string {
  const sig = createHmac("sha256", env.BETTER_AUTH_SECRET)
    .update(`capture:${workspaceId}:${appId}:${exp}`)
    .digest("hex");
  return `${exp}.${sig}`;
}

function verifyCaptureToken(
  workspaceId: string,
  appId: string,
  token: string | undefined,
): boolean {
  if (!token) return false;
  const [expRaw, sig] = token.split(".");
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || exp * 1000 < Date.now() || !sig) return false;
  const expected = signCaptureToken(workspaceId, appId, exp).split(".")[1]!;
  return sig.length === expected.length && timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}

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
    if (!application?.open) {
      void reply.code(404).send({ error: "app not found or not public" });
      return null;
    }
    if (application.openPassphrase) {
      const provided = passphrase ?? "";
      // Hashed going forward; plaintext comparison covers pre-M27 rows.
      // The normalized hash (B32) is what passphrases set from now on
      // store; the raw hash keeps every passphrase set before then working
      // exactly as it did, so nobody is locked out by the change.
      const matches =
        application.openPassphrase === hashPassphrase(normalizePassphrase(provided)) ||
        application.openPassphrase === hashPassphrase(provided) ||
        application.openPassphrase === provided;
      if (!matches) {
        void reply.code(401).send({ error: "passphrase required", needsPassphrase: true });
        return null;
      }
    }
    return application;
  }

  /**
   * B27 P2 — the app's landing page, read by anybody, with no token.
   *
   * A share token is unguessable by design, which is exactly wrong for the URL
   * you put on a business card. The landing is the app's front door, so it is
   * addressed by the app.
   *
   * Three deliberate differences from the app's data surface above:
   *
   * - **Not gated on `open`.** A private app can still have a public shopfront;
   *   in fact that is the commonest case — the marketing page is public, the
   *   data behind it is not.
   * - **Not gated on the passphrase.** The landing is where a maker explains
   *   that there IS a passphrase; putting it behind the passphrase would leave
   *   nowhere to say so.
   * - **Nothing is widened by either.** What a visitor gets is the prose the
   *   maker wrote plus embeds of views published *in their own right* — the
   *   same `loadPublicPage` the token route uses. Nominating a page publishes
   *   that page and nothing else.
   */
  app.get("/open/:workspaceId/:appId/landing", async (request, reply) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const { db } = await dataDbForWorkspace(workspaceId);
    const [application] = await db
      .select({ name: applications.name, icon: applications.icon, config: applications.config })
      .from(applications)
      .where(and(eq(applications.workspaceId, workspaceId), eq(applications.id, appId)))
      .limit(1);
    const landingPageId = (application?.config as { landingPageId?: unknown } | null)
      ?.landingPageId;
    if (!application || typeof landingPageId !== "string" || landingPageId === "")
      return reply.code(404).send({ error: "this app has no landing page" });

    // The page container type of THIS app — a landing must be a page of the
    // app whose front door it is, not any row the id happens to match.
    const [pageType] = await db
      .select({ id: types.id })
      .from(types)
      .where(
        and(eq(types.workspaceId, workspaceId), eq(types.appId, appId), eq(types.kind, PAGE_KIND)),
      )
      .limit(1);
    if (!pageType) return reply.code(404).send({ error: "this app has no landing page" });

    const page = await loadPublicPage(db, {
      workspaceId,
      pageTypeId: pageType.id,
      pageId: landingPageId,
    });
    // Nominated and then deleted: the same answer as never nominated at all.
    if (!page) return reply.code(404).send({ error: "this app has no landing page" });
    return {
      ...page,
      appName: application.name,
      appIcon: application.icon,
      whiteLabel: (application.config as { whiteLabel?: boolean } | null)?.whiteLabel === true,
      look: lookOf(application.config),
    };
  });

  /**
   * B92 — the ids behind a public address written in names
   * (`/open/acme/crm`, `/portal/acme/crm`), for a visitor's browser, which
   * has no list of workspaces to learn them from. Answers only for an app
   * that is already public, and with the same 404 for every other case: see
   * `modules/publicAddress.ts` for what it is and is not willing to say.
   */
  app.get("/public-address/:workspaceRef/:appRef", async (request, reply) => {
    const { workspaceRef, appRef } = request.params as { workspaceRef: string; appRef: string };
    const found = await resolvePublicAddress(workspaceRef, appRef);
    if (!found) return reply.code(404).send({ error: "not found" });
    // B156 — asked from the platform's own host, where the page has moved
    // to: the web app sends the visitor there, as the proxy does a crawler
    // (routes/seo.ts). Not on a custom domain, which is somebody's own name
    // for the page and keeps it. Left out rather than null when there is
    // nowhere to go, so an instance without an apps domain answers exactly
    // as it did before.
    const appsOrigin = (await hostSiteOf(request.headers.host, env.WEB_URL))
      ? null
      : appsOriginOf(found.workspaceSlug);
    return appsOrigin ? { ...found, appsOrigin } : found;
  });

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
    const { typeId, passphrase, lang, captureToken } = request.query as {
      typeId?: string;
      passphrase?: string;
      /** M58: serve translated content for this language where it exists. */
      lang?: string;
      /** B15 guest capture: proof the visitor went through the interstitial. */
      captureToken?: string;
    };
    if (!typeId) return reply.code(400).send({ error: "typeId is required" });
    const { db } = await dataDbForWorkspace(workspaceId);
    const application = await loadOpenApp(db, workspaceId, appId, reply, passphrase);
    if (!application) return;
    // B15 guest capture: data stays behind the interstitial until the visitor
    // submits it (legacy openAccessIntersticial → guestsGainAccess). The app
    // meta/schema route stays open — the interstitial needs the app's name
    // and capture config to render.
    if (captureWanted(application.config) && !verifyCaptureToken(workspaceId, appId, captureToken))
      return reply.code(403).send({ error: "visitor details required", needsCapture: true });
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
            // Scrubbed with the same rule as the data, and for the same
            // reason wire.ts spells out: `resolveEntryData` writes every
            // translated key into the map, so the raw i18n would hand an
            // anonymous visitor the TRANSLATION of a field whose default
            // value the scrub just removed. Found by wire.test.ts's
            // ordering pin while building the portal preference (M58 P2).
            scrubI18n(i18nFromStorage(fields, row.i18n), fields, "viewer"),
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
          await resolveScopeZone(workspaceId),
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
      // Same capture gate as reads: a visitor who hasn't been through the
      // interstitial can't write either.
      if (
        captureWanted(application.config) &&
        !verifyCaptureToken(workspaceId, appId, body.captureToken)
      )
        return reply.code(403).send({ error: "visitor details required", needsCapture: true });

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
      const data = prepareEntryData(fields, body.data, registry, {
        isCreate: true,
        zone: await resolveRequestZone(request, workspaceId),
        workspaceZone: await resolveScopeZone(workspaceId),
      });
      await applySequences(workspaceId, fields, data);
      const errors = validateEntryData(
        fields,
        data,
        registry,
        await writeRulesOf(db, workspaceId, body.typeId),
      );
      if (errors.length > 0) return reply.code(422).send({ errors });
      // Unique constraints apply to anonymous guest submissions too.
      const uniqueErrors = await uniqueConstraintErrors(db, workspaceId, body.typeId, fields, data);
      if (uniqueErrors.length > 0) return reply.code(422).send({ errors: uniqueErrors });
      // Aggregate rules: a guest cannot create a record born in its guarded
      // state unless the (empty) group already satisfies the rules.
      const aggregateErrors = await aggregateRuleErrors(
        db,
        workspaceId,
        { typeId: body.typeId, entryId: null, parentId: null, data },
        registry,
      );
      if (aggregateErrors.length > 0) return reply.code(422).send({ errors: aggregateErrors });
      const periodErrors = await periodLockErrors(db, workspaceId, {
        typeId: body.typeId,
        entryId: null,
        parentId: null,
        data,
      });
      if (periodErrors.length > 0) return reply.code(422).send({ errors: periodErrors });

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
      if (entry)
        scheduleRecompute({ db }, registry, {
          workspaceId,
          appId,
          typeId: body.typeId,
          entryId: entry.id,
        });
      return reply.code(201).send({ id: entry?.id, ok: true });
    },
  );

  /**
   * B15 guest capture (legacy guestsGainAccess): the interstitial's submit.
   * Validates required fields, records a prospect row for the app owner,
   * optionally adds a signed-in visitor to the workspace (`addToWorkspace`),
   * and returns the signed token that unlocks the data routes.
   */
  app.post(
    "/open/:workspaceId/:appId/access",
    { schema: { zodBody: accessSchema } },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const body = accessSchema.parse(request.body);
      const { db } = await dataDbForWorkspace(workspaceId);
      const application = await loadOpenApp(db, workspaceId, appId, reply, body.passphrase);
      if (!application) return;
      const collect = captureWanted(application.config);
      if (!collect)
        return reply.code(400).send({ error: "this app does not collect visitor details" });

      const missing = (
        [
          ["name", collect.name, body.name],
          ["email", collect.email, body.email],
          ["phone", collect.phone, body.phone],
        ] as const
      )
        .filter(([, mode, value]) => mode === "required" && !value?.trim())
        .map(([field]) => field);
      if (missing.length > 0)
        return reply.code(422).send({ error: `required: ${missing.join(", ")}`, missing });
      if (body.email?.trim() && !z.string().email().safeParse(body.email.trim()).success)
        return reply.code(422).send({ error: "invalid email", missing: ["email"] });

      // The capture may come from a signed-in (or anonymous-account) visitor —
      // optional: a fully anonymous browser gets a prospect row with no user.
      // B130: and a session confined to another workspace is nobody here.
      const session = await sessionForWorkspace(request.headers, workspaceId);
      const userId = session?.userId ?? null;

      await controlDb.insert(controlSchema.prospects).values({
        workspaceId,
        appId,
        name: body.name?.trim() ?? "",
        email: body.email?.trim() ?? "",
        phone: body.phone?.trim() ?? "",
        origin: "openApp",
        userId,
      });

      if (userId) {
        // Legacy filled the guest account's blank profile from the capture.
        // Only blank fields — the legacy overwrite made sense when every
        // visitor was a throwaway guest account; stomping a real account's
        // name from an interstitial does not.
        // The `WHERE name = ''` below is what keeps it to blank ones.
        if (body.name?.trim()) {
          await controlDb
            .update(controlSchema.users)
            .set({ name: body.name.trim() })
            .where(and(eq(controlSchema.users.id, userId), eq(controlSchema.users.name, "")));
        }
        const addToWorkspace = (application.config as { addToWorkspace?: boolean } | null)
          ?.addToWorkspace;
        if (addToWorkspace) {
          // Legacy addToWorkspace granted the workspace's default role; the
          // conservative equivalent here is viewer (read-only membership).
          await controlDb
            .insert(controlSchema.workspaceMembers)
            .values({ workspaceId, userId, role: "viewer" })
            .onConflictDoNothing();
        }
      }

      const exp = Math.floor(Date.now() / 1000) + CAPTURE_TTL_SECONDS;
      return reply.code(201).send({ token: signCaptureToken(workspaceId, appId, exp) });
    },
  );

  // The owner's side of the capture: the leads list (admin+, like the rest
  // of the app-settings surface).
  await app.register(async (scoped) => {
    scoped.addHook("preHandler", requireUser);
    scoped.addHook("preHandler", requireWorkspaceMember);
    scoped.addHook("preHandler", requireAppAccess);
    scoped.addHook("preHandler", requireCapability("app.edit"));

    scoped.get("/workspaces/:workspaceId/applications/:appId/prospects", async (request) => {
      const { appId } = request.params as { workspaceId: string; appId: string };
      return controlDb
        .select({
          id: controlSchema.prospects.id,
          name: controlSchema.prospects.name,
          email: controlSchema.prospects.email,
          phone: controlSchema.prospects.phone,
          origin: controlSchema.prospects.origin,
          userId: controlSchema.prospects.userId,
          createdAt: controlSchema.prospects.createdAt,
        })
        .from(controlSchema.prospects)
        .where(eq(controlSchema.prospects.appId, appId))
        .orderBy(desc(controlSchema.prospects.createdAt))
        .limit(500);
    });
  });
}
