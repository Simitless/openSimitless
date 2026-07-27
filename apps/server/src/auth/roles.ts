/**
 * Workspace role hierarchy (legacy security/): each level includes the
 * previous one. Unknown role strings rank as "member" (pre-M18 rows only
 * ever held "member"/"owner").
 *
 * M56: the canonical definitions now live in @simitless/core (shared with the
 * capability registry). Re-exported here for existing server imports.
 */
export { ROLES, roleAtLeast, type Role } from "@simitless/core";
