import { dataSchema } from "@simitless/core";
import { eq } from "drizzle-orm";
import type { DataDb } from "../db/routing";

/**
 * Editable-slug helpers (legacy `urlid` + `pastid`). When a workspace/app slug
 * changes we keep the old one so links to it still resolve, and we guard
 * uniqueness against both current and past slugs.
 */

/** Read a `past_slugs` JSONB value as a clean string array. */
export function pastSlugsOf(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((s): s is string => typeof s === "string") : [];
}

/**
 * Compute the next `past_slugs` when a slug changes: retain the previous slug,
 * de-duplicate, and drop the incoming slug from the history (in case it was a
 * former slug being re-adopted).
 */
export function nextPastSlugs(
  currentSlug: string,
  currentPast: unknown,
  newSlug: string,
): string[] {
  const past = pastSlugsOf(currentPast);
  if (newSlug === currentSlug) return past;
  return Array.from(new Set([...past, currentSlug])).filter((slug) => slug !== newSlug);
}

/** `slugSchema`'s ceiling (packages/core/src/domain.ts). */
const SLUG_MAX = 64;

/**
 * A name as a stored slug: lowercase ASCII letters, digits and dashes, which
 * is all `slugSchema` admits.
 *
 * A name with none of those in it — `顧客`, `Проекты` — has no slug of this
 * kind, and gets `fallback`. That used to be a 400: the web client derived
 * the slug itself, sent the empty string, and nobody whose language is not
 * written in Latin letters could name a workspace in it.
 */
export function slugBase(name: string, fallback: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    // Room for a `-12` to be appended without passing the ceiling.
    .slice(0, SLUG_MAX - 8)
    .replace(/-+$/, "");
  return slug || fallback;
}

/**
 * `base` if nothing has it, otherwise `base-2`, `base-3`, …
 *
 * The slug is the address now (`/w/acme/a/crm`, apps/web/src/addresses.ts), so
 * two things in one scope must never share one — and creating a second app
 * called "CRM" must not fail for it either. Numbered rather than random
 * because the result is read by people: `crm-2` says what it is, `crm-74ae5420`
 * says something went wrong.
 *
 * `taken` is every current AND past slug in the scope. A past slug still
 * resolves to the thing that used to have it, so handing it to something new
 * would point old links at the wrong place.
 */
export function firstFreeSlug(base: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base)) return base;
  for (let n = 2; ; n += 1) {
    const candidate = `${base}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
}

/** Every current and past slug among a workspace's apps. A handful of rows. */
export async function takenAppSlugs(
  db: Pick<DataDb, "select">,
  workspaceId: string,
): Promise<Set<string>> {
  const { applications } = dataSchema;
  const rows = await db
    .select({ slug: applications.slug, pastSlugs: applications.pastSlugs })
    .from(applications)
    .where(eq(applications.workspaceId, workspaceId));
  return new Set(rows.flatMap((row) => [row.slug, ...pastSlugsOf(row.pastSlugs)]));
}

/**
 * B156 — workspace slugs that are not given out, because a workspace's slug
 * is also a host name on the apps domain (`<slug>.<PUBLIC_APPS_DOMAIN>`):
 * these are the names an operator puts DNS records, mail or their own
 * services under. A workspace called "Mail" would otherwise answer for
 * `mail.apps.example.net`, and a certificate issued for it.
 *
 * Reserved whether or not the apps domain is configured: a deployment may
 * turn it on later, and a slug cannot then be taken back from a workspace
 * whose links already use it. Workspaces that hold one from before keep it,
 * and are not resolved on the apps domain under it (`appsDomainLabel`).
 */
export const RESERVED_WORKSPACE_SLUGS: ReadonlySet<string> = new Set([
  "admin",
  "api",
  "app",
  "apps",
  "assets",
  "auth",
  "autoconfig",
  "autodiscover",
  "cdn",
  "dev",
  "dns",
  "docs",
  "domains",
  "ftp",
  "help",
  "imap",
  "mail",
  "mx",
  "ns",
  "ns1",
  "ns2",
  "pop",
  "pop3",
  "portal",
  "smtp",
  "staging",
  "static",
  "status",
  "support",
  "test",
  "webmail",
  "www",
]);
