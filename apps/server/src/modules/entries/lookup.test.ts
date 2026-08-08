import { describe, expect, it } from "vitest";
import { codeFields, isCodeField } from "./lookup";
import type { FieldRow } from "./validate";

/**
 * Which fields a scanned code is matched against.
 *
 * The claim worth pinning is that this is *derived from the schema* rather
 * than configured: a maker who has already declared their SKU unique should
 * not have to declare it scannable as well. Getting the derivation wrong is
 * how a lookup either finds nothing (no candidates) or opens the wrong record
 * (too many).
 */

const field = (kind: string, config: Record<string, unknown> = {}): FieldRow =>
  ({ id: `typ_${kind}`, kind, name: kind, config, storageKey: kind }) as unknown as FieldRow;

describe("what counts as a code field", () => {
  it("takes the identifier kinds", () => {
    for (const kind of ["barcode", "identitext", "identicode"])
      expect(isCodeField(field(kind)), kind).toBe(true);
  });

  it("takes a field the maker declared unique, whatever its kind", () => {
    // `unique` is a promise that at most one record carries a value, which is
    // exactly the promise "open the record with this code" rests on.
    expect(isCodeField(field("text", { unique: true }))).toBe(true);
    expect(isCodeField(field("number", { unique: true }))).toBe(true);
  });

  it("takes nothing else", () => {
    expect(isCodeField(field("text"))).toBe(false);
    expect(isCodeField(field("email"))).toBe(false);
    // A field that merely *looks* declared is not: only `true` counts, so a
    // config that travelled through an import holding a string does not
    // quietly widen what a scan can match.
    expect(isCodeField(field("text", { unique: "yes" }))).toBe(false);
  });
});

describe("the order they are tried in", () => {
  it("puts identifier kinds before merely-unique ones", () => {
    // Only matters when one code appears in two fields, which is rare — and
    // exactly why it should be decided rather than left to row order. The
    // scanner is pointed at the barcode; a unique email that happens to equal
    // the scanned string is a coincidence.
    const fields = [field("text", { unique: true }), field("barcode")];
    expect(codeFields(fields).map((one) => one.kind)).toEqual(["barcode", "text"]);
  });

  it("lists each field once, even a unique identifier", () => {
    const fields = [field("barcode", { unique: true })];
    expect(codeFields(fields)).toHaveLength(1);
  });

  it("is empty for a table with nothing to match on", () => {
    expect(codeFields([field("text"), field("date")])).toEqual([]);
  });
});
