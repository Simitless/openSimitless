import { describe, expect, it } from "vitest";
import { presenceActivity } from "./presenceActivity";

const FIELDS = [
  { id: "f-customer", name: "Customer" },
  { id: "f-notes", name: "Notes" },
  { id: "f-amount", name: "Amount" },
];

describe("presenceActivity", () => {
  it("says nothing when nobody holds a field", () => {
    expect(presenceActivity({}, FIELDS)).toEqual({});
  });

  it("keys the field name by its holder", () => {
    expect(presenceActivity({ "f-notes": "ana" }, FIELDS)).toEqual({ ana: "Notes" });
  });

  it("names the first field in form order when one person holds two", () => {
    // A lock survives its holder's blur until the TTL expires, so this is an
    // ordinary state rather than a corrupt one. Enumeration order of `locks`
    // is deliberately the reverse of form order here: the answer must come
    // from the form, or the label would flicker between renders.
    const locks = { "f-amount": "ana", "f-customer": "ana" };
    expect(presenceActivity(locks, FIELDS)).toEqual({ ana: "Customer" });
  });

  it("ignores a lock on a field the form is not showing", () => {
    // Sub-tables are filtered out of `fields` by the caller, and a field
    // deleted while somebody held it leaves its lock behind until the TTL.
    expect(presenceActivity({ "f-gone": "ana" }, FIELDS)).toEqual({});
  });

  it("labels each holder separately", () => {
    const locks = { "f-customer": "ana", "f-amount": "bob" };
    expect(presenceActivity(locks, FIELDS)).toEqual({ ana: "Customer", bob: "Amount" });
  });
});
