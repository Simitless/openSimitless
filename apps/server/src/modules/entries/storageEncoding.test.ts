import { describe, expect, it } from "vitest";
import type { FieldRow } from "./validate";
import {
  fromStorage,
  i18nFromStorage,
  i18nToStorage,
  storageKeyOf,
  toStorage,
} from "./storageEncoding";

const field = (id: string, storageKey: string | null): FieldRow =>
  ({ id, kind: "text", name: id, config: {}, storageKey }) as unknown as FieldRow;

const FIELDS = [field("fld_name", "a"), field("fld_price", "b"), field("fld_note", "c")];

describe("record data translates between field ids and storage keys", () => {
  it("round-trips", () => {
    const data = { fld_name: "Ada", fld_price: 42, fld_note: null };
    const stored = toStorage(FIELDS, data);
    expect(stored).toEqual({ a: "Ada", b: 42, c: null });
    expect(fromStorage(FIELDS, stored)).toEqual(data);
  });

  it("keeps a key it has no mapping for, in both directions", () => {
    // The case that makes this safe rather than lossy: a value written before
    // its field had a key, or left behind by a deleted field. Dropping it here
    // would be a data-loss bug visible only on old rows.
    expect(toStorage(FIELDS, { fld_name: "Ada", fld_gone: "keep me" })).toEqual({
      a: "Ada",
      fld_gone: "keep me",
    });
    expect(fromStorage(FIELDS, { a: "Ada", z: "orphan" })).toEqual({
      fld_name: "Ada",
      z: "orphan",
    });
  });

  it("passes a field with no key through under its id", () => {
    // A database mid-backfill must read and write correctly in both encodings.
    const mixed = [field("fld_new", null), ...FIELDS];
    expect(toStorage(mixed, { fld_new: 1, fld_name: "Ada" })).toEqual({ fld_new: 1, a: "Ada" });
    expect(fromStorage(mixed, { fld_new: 1, a: "Ada" })).toEqual({ fld_new: 1, fld_name: "Ada" });
  });

  it("does not confuse a field id that looks like a storage key", () => {
    // Storage keys are lowercase letters and field ids are prefixed TypeIDs, so
    // they cannot collide — but the mapping is by exact key either way, never
    // by pattern, and this pins that.
    const odd = [field("a", "b")];
    expect(toStorage(odd, { a: 1 })).toEqual({ b: 1 });
    expect(fromStorage(odd, { b: 1 })).toEqual({ a: 1 });
  });

  it("leaves an empty map alone", () => {
    expect(toStorage(FIELDS, {})).toEqual({});
    expect(fromStorage([], { a: 1 })).toEqual({ a: 1 });
  });
});

describe("translations travel with the data", () => {
  it("round-trips one level deeper", () => {
    const i18n = { fr: { fld_name: "Ada", fld_note: "salut" }, es: { fld_name: "Ada" } };
    const stored = i18nToStorage(FIELDS, i18n);
    expect(stored).toEqual({ fr: { a: "Ada", c: "salut" }, es: { a: "Ada" } });
    expect(i18nFromStorage(FIELDS, stored)).toEqual(i18n);
  });

  it("keeps a language whose fields are all unmapped", () => {
    expect(i18nToStorage(FIELDS, { de: { fld_gone: "x" } })).toEqual({ de: { fld_gone: "x" } });
  });
});

describe("storageKeyOf is the single source for SQL expressions", () => {
  it("still returns the field id, because stored values are still keyed by it", () => {
    // The chokepoint exists so filters, sorts and indexes cannot drift apart
    // while the writers are converted. Flipping it before every write path
    // translates would store some records in one encoding and read them in the
    // other — silent, and invisible to review.
    expect(storageKeyOf(FIELDS[0]!)).toBe("fld_name");
    expect(storageKeyOf(field("fld_new", null))).toBe("fld_new");
  });

  it("is the only thing that decides the key, for a field with or without one", () => {
    // Pins that nothing reads `storageKey` directly to build SQL — when the
    // flip happens it happens here, once.
    expect(storageKeyOf(field("fld_x", "q"))).toBe(storageKeyOf(field("fld_x", null)));
  });
});
