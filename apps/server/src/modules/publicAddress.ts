import { controlSchema, dataSchema, OBJECT_KIND } from "@simitless/core";
import { and, eq, isNull, or, sql } from "drizzle-orm";
import { controlDb } from "../db/control";
import { dataDbForWorkspace } from "../db/routing";
import { pastSlugsOf } from "./slugs";

/**
 * A public address written in names — `/open/acme/crm`, `/portal/acme/crm` —
 * as the two ids everything behind it is keyed by (B92).
 *
 * A member's browser learns names from the lists it fetches anyway. A visitor
 * has no lists: they are not in the workspace, usually not signed in, and the
 * address is all they have. So this is a lookup anybody may ask — which makes
 * what it is willing to say the whole design:
 *
 * - **Only for an app that is already public.** Open to visitors, or with a
 *   portal. For anything else the answer is the same 404 whether the
 *   workspace does not exist, the app does not, or the app is private: a
 *   stranger must not be able to walk a list of company names and learn which
 *   of them are customers, or what their apps are called.
 * - **It says nothing the public page would not.** Two ids, which the page's
 *   own API calls show in the next request, and the two current slugs, which
 *   are in the address the visitor is about to be shown.
 *
 * Either part of the address may be an id, a current slug, or a slug the
 * thing used to have (`past_slugs`) — a link printed before a rename still
 * arrives, as it does inside the app.
 */

const { workspaces } = controlSchema;
const { applications, types } = dataSchema;

export interface Named {
  id: string;
  slug: string;
  pastSlugs: unknown;
}

export interface PublicAddress {
  workspaceId: string;
  workspaceSlug: string;
  appId: string;
  appSlug: string;
}

/**
 * The row a reference names: by id, else by current slug, else by a slug it
 * used to have.
 *
 * In that order because the three can collide: one app's former slug can be
 * another's current one only if uniqueness was guarded less carefully in the
 * past than it is now, and when it is, the thing *called* that today is what
 * somebody typing the name means.
 */
export function pickByRef<Row extends Named>(rows: readonly Row[], ref: string): Row | undefined {
  return (
    rows.find((row) => row.id === ref) ??
    rows.find((row) => row.slug === ref) ??
    rows.find((row) => pastSlugsOf(row.pastSlugs).includes(ref))
  );
}

/**
 * Whether the public may be told this app exists.
 *
 * Open, or a portal — and a portal is what `GET /portal/…/meta` says it is:
 * somebody can sign up for it, or a table is exposed to the people already
 * granted. `rootTableConfigs` is the config of each top-level table.
 */
export function isPublicApp(
  application: { open: boolean; config: unknown },
  rootTableConfigs: readonly unknown[],
): boolean {
  return publicPageOf(application, rootTableConfigs) !== null;
}

/**
 * Which page an app shows somebody who is not in its workspace, if it has
 * one (B109): the open app, or its portal.
 *
 * The same rule as `isPublicApp`, which is now this one asked as yes or no,
 * so the two cannot come to disagree. Open wins where an app is both: the
 * open page needs nothing from the visitor, and the portal is a sign-in.
 */
export function publicPageOf(
  application: { open: boolean; config: unknown },
  rootTableConfigs: readonly unknown[],
): "open" | "portal" | null {
  if (application.open) return "open";
  if ((application.config as { portalSignup?: unknown } | null)?.portalSignup === true)
    return "portal";
  return rootTableConfigs.some((config) => (config as { portal?: unknown } | null)?.portal === true)
    ? "portal"
    : null;
}

/**
 * The public page of one app, read from the database: `publicPageOf` with
 * the two lookups it needs. Null for an app that does not exist, exactly as
 * for one that is private.
 */
export async function publicPageOfApp(
  workspaceId: string,
  appId: string,
): Promise<"open" | "portal" | null> {
  const { db } = await dataDbForWorkspace(workspaceId);
  const [application] = await db
    .select({ open: applications.open, config: applications.config })
    .from(applications)
    .where(and(eq(applications.workspaceId, workspaceId), eq(applications.id, appId)))
    .limit(1);
  if (!application) return null;
  // Asked only when the cheap answers were no: most public apps are open.
  const early = publicPageOf(application, []);
  if (early) return early;
  const rootTables = await db
    .select({ config: types.config })
    .from(types)
    .where(
      and(
        eq(types.workspaceId, workspaceId),
        eq(types.appId, appId),
        eq(types.kind, OBJECT_KIND),
        isNull(types.parentId),
      ),
    );
  return publicPageOf(
    application,
    rootTables.map((table) => table.config),
  );
}

/** A reference is a path segment somebody typed; nothing longer is a name. */
const REF_MAX = 128;

function matching(
  columns: { id: unknown; slug: unknown; pastSlugs: unknown },
  ref: string,
): ReturnType<typeof or> {
  return or(
    sql`${columns.id} = ${ref}`,
    sql`${columns.slug} = ${ref}`,
    sql`${columns.pastSlugs} @> ${JSON.stringify([ref])}::jsonb`,
  );
}

export async function resolvePublicAddress(
  workspaceRef: string,
  appRef: string,
): Promise<PublicAddress | null> {
  if (!workspaceRef || !appRef || workspaceRef.length > REF_MAX || appRef.length > REF_MAX) {
    return null;
  }
  const workspace = pickByRef(
    await controlDb
      .select({ id: workspaces.id, slug: workspaces.slug, pastSlugs: workspaces.pastSlugs })
      .from(workspaces)
      .where(matching(workspaces, workspaceRef))
      .limit(10),
    workspaceRef,
  );
  if (!workspace) return null;

  const { db } = await dataDbForWorkspace(workspace.id);
  const application = pickByRef(
    await db
      .select({
        id: applications.id,
        slug: applications.slug,
        pastSlugs: applications.pastSlugs,
        open: applications.open,
        config: applications.config,
      })
      .from(applications)
      .where(and(eq(applications.workspaceId, workspace.id), matching(applications, appRef)))
      .limit(10),
    appRef,
  );
  if (!application) return null;

  // Asked only when the cheap answers were no: most public apps are open.
  const rootTables = isPublicApp(application, [])
    ? []
    : await db
        .select({ config: types.config })
        .from(types)
        .where(
          and(
            eq(types.workspaceId, workspace.id),
            eq(types.appId, application.id),
            eq(types.kind, OBJECT_KIND),
            isNull(types.parentId),
          ),
        );
  if (
    !isPublicApp(
      application,
      rootTables.map((table) => table.config),
    )
  ) {
    return null;
  }
  return {
    workspaceId: workspace.id,
    workspaceSlug: workspace.slug,
    appId: application.id,
    appSlug: application.slug,
  };
}
