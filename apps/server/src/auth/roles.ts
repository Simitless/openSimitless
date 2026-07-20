/**
 * Workspace role hierarchy (legacy security/): each level includes the
 * previous one. Unknown role strings rank as "member" (pre-M18 rows only
 * ever held "member"/"owner").
 */
export const ROLES = ["viewer", "member", "admin", "owner"] as const;
export type Role = (typeof ROLES)[number];

function rank(role: string | undefined): number {
  const index = ROLES.indexOf(role as Role);
  return index === -1 ? ROLES.indexOf("member") : index;
}

export function roleAtLeast(role: string | undefined, minimum: Role): boolean {
  return rank(role) >= ROLES.indexOf(minimum);
}
