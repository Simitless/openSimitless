import { controlSchema, dataSchema, filterSchema, filterTreeSchema } from "@simitless/core";
import { lookOf } from "@simitless/plugin-sdk/theme";
import { and, desc, eq, or } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { controlDb } from "../db/control";
import { dataDbForWorkspace } from "../db/routing";
import { canReadField, scrubEntryData } from "../modules/entries/acl";
import { collectRefIds, displayValueOf } from "../modules/entries/display";
import { entryTableFor } from "../modules/entries/entryTable";
import { translateFilters, translateFilterTree } from "../modules/entries/filters";
import { fromStorage } from "../modules/entries/storageEncoding";
import { readInvitation } from "../modules/invitations";
import { loadPublicPage } from "../modules/publicPage";
import { loadReferencedEntries } from "../modules/entries/typeScope";
import type { FieldRow } from "../modules/entries/validate";
import { toWire } from "../modules/entries/wire";
import { signFileUrlsInRows } from "../modules/fileUrls";
import { resolveScopeZone } from "../modules/requestZone";
import { registry } from "../plugins";

const { pageShares, perspectiveShares, users } = controlSchema;
const { applications, perspectives, types } = dataSchema;

const filterListSchema = z.array(filterSchema);

/**
 * Public read-only perspective access (legacy publications). No auth: the
 * unguessable token IS the capability, deliberately granted by a member.
 * The response applies the perspective's own filters and never exposes
 * write endpoints.
 */
export default async function publicRoutes(app: FastifyInstance) {
  /**
   * An invitation, read by the person holding its link — before they have an
   * account. Same capability posture as the shares in this file: the token
   * arrived in an email addressed to the invitee, and it is the grant.
   *
   * The workspace-scoped reader (`GET /invitations/:token`) stays where it is
   * behind `requireUser`; this exists because the invite page has something
   * to say to somebody who is NOT signed in, which is most of the people who
   * ever click one.
   */
  app.get("/public/invitation/:token", async (request, reply) => {
    const { token } = request.params as { token: string };
    const state = await readInvitation(token);
    if (!state.ok) return reply.code(state.status).send({ error: state.reason });
    return { workspaceName: state.workspaceName, role: state.role };
  });

  app.get("/public/p/:token", async (request, reply) => {
    const { token } = request.params as { token: string };
    const [share] = await controlDb
      .select()
      .from(perspectiveShares)
      .where(eq(perspectiveShares.token, token))
      .limit(1);
    if (!share) return reply.code(404).send({ error: "share not found" });

    const { db } = await dataDbForWorkspace(share.workspaceId);
    const [perspective] = await db
      .select()
      .from(perspectives)
      .where(
        and(
          eq(perspectives.workspaceId, share.workspaceId),
          eq(perspectives.id, share.perspectiveId),
        ),
      )
      .limit(1);
    if (!perspective) return reply.code(404).send({ error: "perspective no longer exists" });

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
        and(eq(types.workspaceId, share.workspaceId), eq(types.parentId, perspective.typeId)),
      )) as FieldRow[];
    const [tableNode] = await db
      .select({ name: types.name })
      .from(types)
      .where(eq(types.id, perspective.typeId))
      .limit(1);

    const table = entryTableFor(perspective.typeId);
    const conditions = [eq(table.workspaceId, share.workspaceId)];
    const config = perspective.config as {
      filters?: unknown;
      filterTree?: unknown;
      filterMatch?: unknown;
    };
    // The perspective's filter IS the authorization boundary for a public
    // share, so if any leaf fails to translate (e.g. it references a field that
    // was since removed or recreated) we fail CLOSED — serve no rows — rather
    // than silently dropping the filter and exposing the whole table.
    let filterBroken = false;
    // Prefer the nested tree (legacy dataFilter groups); fall back to flat filters.
    // B35 P2: the maker's saved rule, so the workspace's zone decides — never
    // the visitor's header, which they control.
    const scopeZone = await resolveScopeZone(share.workspaceId);
    const parsedTree = filterTreeSchema.safeParse(config.filterTree);
    if (parsedTree.success && parsedTree.data.conditions.length > 0) {
      const { condition, errors } = translateFilterTree(
        fields,
        parsedTree.data,
        registry,
        scopeZone,
      );
      if (errors.length > 0) filterBroken = true;
      else if (condition) conditions.push(condition);
    } else {
      const parsedFilters = filterListSchema.safeParse(config.filters ?? []);
      if (parsedFilters.success && parsedFilters.data.length > 0) {
        const { conditions: filterConditions, errors } = translateFilters(
          fields,
          parsedFilters.data,
          registry,
          scopeZone,
        );
        if (errors.length > 0) filterBroken = true;
        else {
          // Honour the saved combiner: "any" = OR, otherwise AND (was always AND).
          const combined =
            config.filterMatch === "any" ? or(...filterConditions) : and(...filterConditions);
          if (combined) conditions.push(combined);
        }
      }
    }
    const rows = filterBroken
      ? []
      : await db
          .select()
          .from(table)
          .where(and(...conditions))
          .orderBy(desc(table.updatedAt))
          .limit(200);

    // Translate once, here: everything below — ref collection, file-URL
    // signing, the response body — speaks field ids.
    //
    // A public link is the widest read surface there is: no session, no
    // membership, anyone with the URL. It is therefore read as **no role at
    // all**, which is stricter than a viewer, and the field ACL applies to a
    // visitor exactly as it applies to a member. It did not before: this route
    // assembled its response by hand and never scrubbed, so an admin-only
    // column reached anonymous visitors, values and definition alike.
    const appRows = rows.map((row) =>
      toWire(row, { fields, registry, typeId: perspective.typeId, role: undefined }),
    );
    // The *filters* still run against every field. A perspective's saved
    // filter is the maker's configuration executing server-side, not the
    // visitor's query, so narrowing it to readable fields would change which
    // rows a shared page shows rather than which columns it exposes.
    const visibleFields = fields.filter((field) => canReadField(field, undefined));
    const { entryIdsByType, userIds } = collectRefIds(visibleFields, appRows);
    const refs: Record<string, string> = {};
    if (entryIdsByType.size > 0) {
      // Labels only — resolved with the same display logic as members see, and
      // read from the table each relation field names. This used to select
      // EVERY row in the workspace and filter in JS, which a table per type
      // makes both unnecessary and impossible.
      const refRows = await loadReferencedEntries(db, share.workspaceId, entryIdsByType);
      const fieldsByType = new Map<string, FieldRow[]>();
      const configByType = new Map<string, Record<string, unknown>>();
      for (const row of refRows) {
        let refFields = fieldsByType.get(row.typeId);
        if (!refFields) {
          refFields = (await db
            .select({
              id: types.id,
              kind: types.kind,
              name: types.name,
              config: types.config,
              storageKey: types.storageKey,
            })
            .from(types)
            .where(
              and(eq(types.workspaceId, share.workspaceId), eq(types.parentId, row.typeId)),
            )) as FieldRow[];
          fieldsByType.set(row.typeId, refFields);
          const [typeRow] = await db
            .select({ config: types.config, storageKey: types.storageKey })
            .from(types)
            .where(and(eq(types.workspaceId, share.workspaceId), eq(types.id, row.typeId)))
            .limit(1);
          configByType.set(row.typeId, (typeRow?.config ?? {}) as Record<string, unknown>);
        }
        // Decoded with the REFERENCED type's fields, not the shared page's —
        // and scrubbed with them too. A label is computed from the referenced
        // type's display field, so an admin-only column there would otherwise
        // reach an anonymous visitor as a label even though the column itself
        // is hidden. The members' path has always scrubbed here; this one did
        // not.
        refs[row.id] = displayValueOf(
          refFields,
          scrubEntryData(refFields, fromStorage(refFields, row.data), undefined),
          registry,
          row.id,
          await resolveScopeZone(share.workspaceId),
          configByType.get(row.typeId),
        );
      }
    }
    const userLabels: Record<string, string> = {};
    if (userIds.length > 0) {
      const userRows = await controlDb
        .select({ id: users.id, name: users.name, email: users.email })
        .from(users);
      for (const user of userRows) {
        if (userIds.includes(user.id)) userLabels[user.id] = user.name || user.email;
      }
    }

    // B32 (legacy `wl`): the app may ask for its public pages to carry no
    // platform attribution. Only this flag and what the app looks like
    // (B180) cross to the public bundle — the rest of an app's config is
    // nobody's business out here.
    const [ownerApp] = await db
      .select({ config: applications.config })
      .from(applications)
      .where(
        and(
          eq(applications.workspaceId, share.workspaceId),
          eq(applications.id, perspective.appId),
        ),
      )
      .limit(1);
    const whiteLabel = ((ownerApp?.config ?? {}) as { whiteLabel?: boolean }).whiteLabel === true;

    return {
      name: perspective.name,
      tableName: tableNode?.name ?? "",
      viewKind: perspective.viewKind,
      whiteLabel,
      look: lookOf(ownerApp?.config),
      config: perspective.config,
      fields: visibleFields,
      // Public viewers have no session, so sign any /files image URLs.
      entries: signFileUrlsInRows(appRows, Date.now() / 1000),
      refs,
      users: userLabels,
    };
  });

  /**
   * M60 P2 — a published page, read by anybody holding the link.
   *
   * The token grants the page's own title and body prose. Live data embedded in
   * that body is resolved separately and narrowly: `publicEmbedTokens` returns
   * only embeds that are *already* published in their own right, so publishing
   * a page cannot widen access to anything. See modules/pageShareEmbeds.ts for
   * why that is the rule rather than resolving embeds as the page's author.
   */
  app.get("/public/page/:token", async (request, reply) => {
    const { token } = request.params as { token: string };
    const [share] = await controlDb
      .select()
      .from(pageShares)
      .where(eq(pageShares.token, token))
      .limit(1);
    if (!share) return reply.code(404).send({ error: "page not found" });

    const { db } = await dataDbForWorkspace(share.workspaceId);
    const page = await loadPublicPage(db, {
      workspaceId: share.workspaceId,
      pageTypeId: share.pageTypeId,
      pageId: share.pageId,
    });
    // The page was deleted after being published. Its token is now inert, and
    // saying "not found" is the honest answer as well as the discreet one.
    if (!page) return reply.code(404).send({ error: "page not found" });
    const [ownerApp] = await db
      .select({ config: applications.config })
      .from(applications)
      .innerJoin(types, eq(types.appId, applications.id))
      .where(and(eq(types.workspaceId, share.workspaceId), eq(types.id, share.pageTypeId)))
      .limit(1);
    return { ...page, look: lookOf(ownerApp?.config) };
  });
}
