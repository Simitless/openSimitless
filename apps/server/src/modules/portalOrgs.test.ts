import { describe, expect, it } from "vitest";
import { endUserRoleOf, ownerIdsForScope } from "./portalOrgs";

describe("endUserRoleOf", () => {
  it("only the exact string admin is admin", () => {
    expect(endUserRoleOf("admin")).toBe("admin");
  });

  it("everything else is a member — including the pre-feature default", () => {
    // Grants minted before roles meant anything carry "portal"; the value
    // also travels through backups. Failing open here would hand somebody
    // the member list of an organisation they are merely in.
    for (const value of ["portal", "member", "Admin", "ADMIN", "", null, undefined, 1, {}]) {
      expect(endUserRoleOf(value)).toBe("member");
    }
  });
});

describe("ownerIdsForScope", () => {
  const me = "user_me";
  const org = ["user_me", "user_colleague"];

  it("own rows are mine alone", () => {
    expect(ownerIdsForScope({ mode: "own" }, me, org)).toEqual([me]);
  });

  it("org mode widens to the organisation", () => {
    expect(ownerIdsForScope({ mode: "org" }, me, org)).toEqual(org);
  });

  it("an org-less user in org mode falls back to their OWN rows, never to all", () => {
    // The direction this class of bug always goes: a missing org is an
    // absence of information, and absence must not widen access.
    expect(ownerIdsForScope({ mode: "org" }, me, [])).toEqual([me]);
  });

  it("all and filter carry no author restriction", () => {
    expect(ownerIdsForScope({ mode: "all" }, me, org)).toBeNull();
    // The maker's filter IS the restriction in filter mode, applied
    // separately — returning [me] here would silently intersect the two.
    expect(ownerIdsForScope({ mode: "filter" }, me, org)).toBeNull();
  });

  it("an unrecognised mode is treated as own rows", () => {
    expect(ownerIdsForScope({ mode: "nonsense" } as never, me, org)).toEqual([me]);
  });
});
