import { controlSchema } from "@simitless/core";
import { isValidZone } from "@simitless/plugin-sdk";
import { eq, sql } from "drizzle-orm";
import type { FastifyRequest } from "fastify";
import { controlDb } from "../db/control";

/**
 * B35 P2 — which zone a request is asking its questions in.
 *
 * A stored `datetime` is an instant, so "entries on 2026-08-04" only has an
 * answer once you say whose 4th. That is a property of the *request*, not of
 * the data, and it has to be resolved somewhere; this is the one place.
 *
 * ## The chain, and why it ends where it does
 *
 * 1. **The field's pinned zone** wins, but not here — it is per field, so
 *    `filters.ts` applies it over whatever this returns. A column that means
 *    "opening time in Paris" means that in a query too.
 * 2. **The request's own zone**, sent by the browser (below). This is the
 *    reader, and the reader is usually right.
 * 3. **The workspace default**, for requests with no reader to ask: an API
 *    client, a scheduled export, a webhook. A workspace that operates in one
 *    country can say so once instead of every integration guessing.
 * 4. **UTC**, which is the only defensible last resort. Notably *not* the
 *    server's `TZ`: that is a deployment accident, and letting it decide would
 *    make the same query return different rows on two machines running the
 *    same build.
 */

/**
 * The header the browser sends. A header rather than a query parameter because
 * every route would otherwise have to add it to its own query schema, and the
 * one that forgot would silently answer in UTC — the failure this milestone is
 * about, reintroduced one endpoint at a time.
 */
export const ZONE_HEADER = "x-time-zone";

/** Per-workspace default (workspaces.settings.defaultZone), briefly cached. */
const defaultZoneCache = new Map<string, { value: string | null; at: number }>();
const CACHE_TTL_MS = 30_000;

export function invalidateZoneCache(workspaceId?: string): void {
  if (workspaceId) defaultZoneCache.delete(workspaceId);
  else defaultZoneCache.clear();
}

async function workspaceDefaultZone(workspaceId: string): Promise<string | null> {
  let cached = defaultZoneCache.get(workspaceId);
  if (!cached || Date.now() - cached.at > CACHE_TTL_MS) {
    const [workspace] = await controlDb
      .select({ settings: controlSchema.workspaces.settings })
      .from(controlSchema.workspaces)
      .where(eq(controlSchema.workspaces.id, workspaceId))
      .limit(1);
    const raw = (workspace?.settings as { defaultZone?: unknown } | null)?.defaultZone;
    // A stored zone the runtime does not recognise reads as unset rather than
    // throwing: a bad settings value must not take the workspace down.
    const value = typeof raw === "string" && isValidZone(raw) ? raw : null;
    cached = { value, at: Date.now() };
    defaultZoneCache.set(workspaceId, cached);
  }
  return cached.value;
}

/** The zone named by the request itself, if it named a real one. */
export function zoneOfHeader(request: FastifyRequest): string | null {
  const raw = request.headers[ZONE_HEADER];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === "string" && isValidZone(value) ? value : null;
}

/**
 * Resolve steps 2–4 of the chain. Step 1 belongs to the field, in `filters.ts`.
 *
 * For a filter that is the **reader's own question** — "show me entries on the
 * 4th" — where the reader is decides the answer, so the header leads.
 */
export async function resolveRequestZone(
  request: FastifyRequest,
  workspaceId: string | undefined,
): Promise<string> {
  const fromHeader = zoneOfHeader(request);
  if (fromHeader) return fromHeader;
  if (workspaceId) return (await workspaceDefaultZone(workspaceId)) ?? "UTC";
  return "UTC";
}

/**
 * The zone for a filter that **scopes what someone may see** — a portal access
 * rule, a published perspective's saved filters.
 *
 * Deliberately ignores the header. Those filters are the maker's rule, not the
 * viewer's question, and the viewer controls the header: given a rule like
 * "only records dated before today", a request claiming a zone far enough east
 * moves the day boundary and returns rows the rule was written to withhold.
 * It is a small window — hours, at a boundary — but it is a client deciding
 * the bounds of its own authorization, which is never the client's to decide.
 *
 * So a saved rule is evaluated in the workspace's own zone, the same way for
 * everybody who loads it.
 */
export async function resolveScopeZone(workspaceId: string | undefined): Promise<string> {
  if (!workspaceId) return "UTC";
  return (await workspaceDefaultZone(workspaceId)) ?? "UTC";
}

/**
 * Every workspace's zone, in one query: for a sweep that visits them all, such
 * as the once-a-minute schedule scans (#390).
 *
 * Not `resolveScopeZone` in the loop. Its cache lasts thirty seconds and the
 * scans run every sixty, so it would be a control-plane query per workspace
 * per scan, twice over, which is the shape that once had the sitemap opening a
 * connection per workspace (CLAUDE.md). A workspace missing from the map, or
 * holding a zone the runtime does not know, reads as UTC, as it does there.
 */
export async function workspaceZones(): Promise<Map<string, string>> {
  const rows = await controlDb
    .select({
      id: controlSchema.workspaces.id,
      zone: sql<string | null>`${controlSchema.workspaces.settings}->>'defaultZone'`,
    })
    .from(controlSchema.workspaces);
  const zones = new Map<string, string>();
  for (const row of rows) {
    if (typeof row.zone === "string" && isValidZone(row.zone)) zones.set(row.id, row.zone);
  }
  return zones;
}

/** A workspace's zone out of {@link workspaceZones}, UTC when it has none. */
export function zoneIn(zones: Map<string, string>, workspaceId: string): string {
  return zones.get(workspaceId) ?? "UTC";
}
