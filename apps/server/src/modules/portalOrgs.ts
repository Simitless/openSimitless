import type { PortalAccess } from "./portalAccess";

/**
 * M48 — organisations and roles for portal end-users.
 *
 * Until this, every end-user was an island: a table was visible as "own
 * rows", a maker-written `{{me.*}}` filter, or "all". A supplier company
 * with three staff had no honest option — own-rows hides colleagues from
 * each other, and "all" publishes every other customer's rows to them. The
 * missing middle is the organisation, and once rows are shared inside one,
 * somebody has to be able to see who is in it: hence the role.
 */

/** What an end-user may do beyond reading their own rows. */
export type EndUserRole = "admin" | "member";

/**
 * The grant's role, read defensively.
 *
 * Grants created before this feature carry `role: "portal"`, and the value
 * travels through backups and restores, so the rule is: **only the exact
 * string "admin" is admin**. Anything else — the legacy default, a typo, a
 * value from a newer build — is a member. A role that fails open would hand
 * somebody the member list of an organisation they are merely in.
 */
export function endUserRoleOf(grantRole: unknown): EndUserRole {
  return grantRole === "admin" ? "admin" : "member";
}

/**
 * Whose rows I may see, as a list of `created_by` values — or `null` for
 * "no restriction by author" (mode "all" and mode "filter", where the
 * maker's filter is the restriction and is applied separately).
 *
 * This is the whole row-level-security decision for a portal read, kept
 * pure so it can be exercised without a database. The case that matters
 * most is the last one: **an end-user in "org" mode who belongs to no
 * organisation falls back to their own rows, never to everybody's.** A
 * missing org is an absence of information, and an absence of information
 * must not widen access — that is the direction this class of bug always
 * goes, and it is why the fallback is spelled out rather than left to a
 * `?? []` that would have meant "no restriction" to the caller.
 */
export function ownerIdsForScope(
  access: Pick<PortalAccess, "mode">,
  meId: string,
  orgMemberIds: string[],
): string[] | null {
  switch (access.mode) {
    case "all":
    case "filter":
      return null;
    case "org":
      return orgMemberIds.length > 0 ? orgMemberIds : [meId];
    default:
      return [meId];
  }
}
