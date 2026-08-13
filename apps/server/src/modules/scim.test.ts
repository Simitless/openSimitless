import { describe, expect, it } from "vitest";
import {
  parsePaging,
  parseUserFilter,
  readEmail,
  readPatch,
  readReplace,
  scimList,
  scimUser,
} from "./scim";

/**
 * These are the shapes real IdPs send, not the spec's examples. The two that
 * would ship as silent bugs are pinned first: a deprovision that arrives as
 * the STRING "False" (Entra has sent that for years, and a strict boolean
 * read makes deprovisioning quietly do nothing — the worst failure this
 * feature has), and a filter that is not the shape we parse, which must be
 * refused rather than guessed at, because a misread filter returns the wrong
 * users and the directory believes the answer.
 */

const member = {
  userId: "usr_1",
  email: "ada@example.test",
  name: "Ada Lovelace",
  active: true,
  createdAt: new Date("2026-01-02T03:04:05Z"),
};

describe("readPatch", () => {
  it('reads a deprovision sent as the STRING "False", not just the boolean', () => {
    expect(readPatch({ Operations: [{ op: "replace", path: "active", value: false }] })).toEqual({
      active: false,
    });
    expect(readPatch({ Operations: [{ op: "Replace", path: "active", value: "False" }] })).toEqual({
      active: false,
    });
    expect(readPatch({ Operations: [{ op: "replace", path: "active", value: "true" }] })).toEqual({
      active: true,
    });
  });

  it("reads the pathless replace, where the value is an object of attributes", () => {
    expect(
      readPatch({
        Operations: [{ op: "replace", value: { active: false, displayName: "Ada L" } }],
      }),
    ).toEqual({ active: false, name: "Ada L" });
  });

  it("ignores attributes this product does not store instead of refusing", () => {
    // A 400 over `title` would make an IdP mark the whole sync as failing on
    // a field that was never ours.
    expect(
      readPatch({
        Operations: [
          { op: "replace", path: "title", value: "Countess" },
          { op: "replace", path: "active", value: false },
        ],
      }),
    ).toEqual({ active: false });
  });

  it("ignores anything that is not a patch document", () => {
    for (const body of [null, {}, { Operations: "no" }, { Operations: [null, 3] }]) {
      expect(readPatch(body)).toEqual({});
    }
  });
});

describe("readReplace", () => {
  it("takes active and a name from any of the three places a name lives", () => {
    expect(readReplace({ active: false, displayName: "Ada L" })).toEqual({
      active: false,
      name: "Ada L",
    });
    expect(readReplace({ name: { formatted: "Ada Lovelace" } }).name).toBe("Ada Lovelace");
    expect(readReplace({ name: { givenName: "Ada", familyName: "Lovelace" } }).name).toBe(
      "Ada Lovelace",
    );
  });
});

describe("parseUserFilter", () => {
  it("parses the one filter provisioning actually uses, case-insensitively", () => {
    expect(parseUserFilter('userName eq "ada@example.test"')).toEqual({
      kind: "userName",
      value: "ada@example.test",
    });
    expect(parseUserFilter('USERNAME EQ "ada@example.test"')).toEqual({
      kind: "userName",
      value: "ada@example.test",
    });
  });

  it("treats an absent filter as list-everything", () => {
    expect(parseUserFilter(undefined)).toEqual({ kind: "all" });
    expect(parseUserFilter("   ")).toEqual({ kind: "all" });
  });

  it("refuses a filter it cannot read rather than guessing", () => {
    for (const filter of [
      'userName co "ada"',
      'emails.value eq "ada@example.test"',
      'userName eq "a" and active eq true',
      "userName eq ada@example.test",
    ]) {
      expect(parseUserFilter(filter), filter).toEqual({ kind: "unsupported" });
    }
  });
});

describe("parsePaging", () => {
  it("is 1-based, and defaults rather than trusting nonsense", () => {
    expect(parsePaging({ startIndex: "3", count: "25" })).toEqual({ startIndex: 3, count: 25 });
    expect(parsePaging({})).toEqual({ startIndex: 1, count: 100 });
    expect(parsePaging({ startIndex: "0", count: "-1" })).toEqual({ startIndex: 1, count: 100 });
    expect(parsePaging({ startIndex: "x", count: "abc" })).toEqual({ startIndex: 1, count: 100 });
  });

  it("honours count=0 — a client asking only for the total", () => {
    expect(parsePaging({ count: "0" }).count).toBe(0);
  });

  it("caps a count that would ask for a whole directory at once", () => {
    expect(parsePaging({ count: "100000" }).count).toBe(200);
  });
});

describe("readEmail", () => {
  it("prefers userName, falls back to the primary email, then to any", () => {
    expect(readEmail({ userName: "Ada@Example.test" })).toBe("ada@example.test");
    expect(
      readEmail({
        userName: "ada",
        emails: [
          { value: "second@example.test" },
          { value: "Primary@example.test", primary: true },
        ],
      }),
    ).toBe("primary@example.test");
    expect(readEmail({ emails: [{ value: "only@example.test" }] })).toBe("only@example.test");
  });

  it("returns null when there is no address to provision against", () => {
    for (const body of [null, {}, { userName: "ada" }, { emails: [] }, { emails: [{}] }]) {
      expect(readEmail(body)).toBeNull();
    }
  });
});

describe("scimUser and scimList", () => {
  it("shapes a member as a User resource, splitting the name it was given", () => {
    const resource = scimUser(member, "https://example.test/api/scim/v2");
    expect(resource.id).toBe("usr_1");
    expect(resource.userName, "userName is the email — the identifier both sides agree on").toBe(
      "ada@example.test",
    );
    expect(resource.name).toEqual({
      formatted: "Ada Lovelace",
      givenName: "Ada",
      familyName: "Lovelace",
    });
    expect(resource.active).toBe(true);
    expect(resource.meta.location).toBe("https://example.test/api/scim/v2/Users/usr_1");
  });

  it("falls back to the email when a provisioned account has no name yet", () => {
    expect(scimUser({ ...member, name: "" }, "/scim").displayName).toBe("ada@example.test");
  });

  it("reports the FULL total beside the page it returns", () => {
    const list = scimList([scimUser(member, "/scim")], { startIndex: 11, total: 57 });
    expect(list.totalResults, "the total is the directory's, not the page's").toBe(57);
    expect(list.itemsPerPage).toBe(1);
    expect(list.startIndex).toBe(11);
  });
});
