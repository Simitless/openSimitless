import { filterSchema, type EntryFilter } from "@simitless/core";
import { z } from "zod";

/**
 * M48 P2 — per-table portal visibility rules. A portal-exposed table's config
 * may carry `portalAccess` describing what an external end-user may see:
 *
 *   { mode: "own" }                    — rows they created (the default)
 *   { mode: "filter", filters: [...] } — rows matching maker-defined filters,
 *                                        whose values may reference the
 *                                        signed-in user via {{me.email}},
 *                                        {{me.id}} and {{me.name}}
 *   { mode: "org" }                    — rows created by anyone sharing my
                                        organisation (M48 orgs; an end-user
                                        with no org falls back to own rows)
   { mode: "all" }                    — every row (published shared data)
 *
 * plus `submit` (default true): whether end-users may add/edit records.
 * Everything here is enforced SERVER-SIDE on every portal data route — the
 * client never chooses its own visibility (classic IDOR trap).
 */

export interface PortalIdentity {
  id: string;
  email: string;
  name: string;
}

export interface PortalAccess {
  mode: "own" | "org" | "filter" | "all";
  filters: EntryFilter[];
  submit: boolean;
}

export const portalAccessSchema = z
  .object({
    mode: z.enum(["own", "org", "filter", "all"]).default("own"),
    filters: z.array(filterSchema).max(20).default([]),
    submit: z.boolean().default(true),
  })
  .strip();

/** Read a type's portalAccess config, defaulting to phase-1 behaviour. */
export function portalAccessOf(config: unknown): PortalAccess {
  const raw = (config as { portalAccess?: unknown } | null)?.portalAccess;
  const parsed = portalAccessSchema.safeParse(raw ?? {});
  if (!parsed.success) return { mode: "own", filters: [], submit: true };
  return parsed.data;
}

/**
 * Resolve {{me.*}} tokens in filter values against the signed-in end-user.
 * Only string values (and strings inside array values, for `between`) are
 * substituted; other value types pass through untouched.
 */
export function substituteMeTokens(filters: EntryFilter[], me: PortalIdentity): EntryFilter[] {
  const substitute = (value: unknown): unknown => {
    if (typeof value === "string")
      return value
        .replaceAll("{{me.id}}", me.id)
        .replaceAll("{{me.email}}", me.email)
        .replaceAll("{{me.name}}", me.name);
    if (Array.isArray(value)) return value.map(substitute);
    return value;
  };
  return filters.map((filter) => ({ ...filter, value: substitute(filter.value) }));
}
