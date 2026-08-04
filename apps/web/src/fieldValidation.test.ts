import { describe, expect, it } from "vitest";
import { draftValueErrors, missingRequired, singleValueError } from "./fieldValidation";

const field = (id: string, kind: string, config: Record<string, unknown> = {}) => ({
  id,
  kind,
  name: id,
  config,
});

describe("client-side draft validation (same code the server runs)", () => {
  it("flags a number outside its configured bounds as the user types", () => {
    const fields = [field("f-n", "number", { min: 0, max: 100 })];
    expect(draftValueErrors(fields, { "f-n": 250 })[0]?.message).toMatch(/<= 100/);
    expect(draftValueErrors(fields, { "f-n": 50 })).toEqual([]);
  });

  it("flags a pattern mismatch and a too-long tag", () => {
    const text = [field("f-t", "text", { pattern: "^[A-Z]{3}$" })];
    expect(draftValueErrors(text, { "f-t": "nope" })[0]?.message).toMatch(/format/);
    expect(draftValueErrors(text, { "f-t": "ABC" })).toEqual([]);
    const tags = [field("f-g", "tags", { maxTagLength: 5 })];
    expect(draftValueErrors(tags, { "f-g": ["toolongtag"] })[0]?.message).toMatch(/longer than 5/);
  });

  it("empty fields are never a value error — required waits for the save click", () => {
    const fields = [field("f-n", "number", { min: 0, required: true })];
    expect(draftValueErrors(fields, {})).toEqual([]);
    expect(missingRequired(fields, {})[0]?.message).toMatch(/required/);
    expect(missingRequired(fields, { "f-n": 5 })).toEqual([]);
  });

  it("requiredIf only bites when its condition holds", () => {
    const fields = [
      field("f-a", "text"),
      field("f-b", "text", { requiredIf: [{ fieldId: "f-a", op: "eq", value: "yes" }] }),
    ];
    expect(missingRequired(fields, { "f-a": "no" })).toEqual([]);
    expect(missingRequired(fields, { "f-a": "yes" })[0]?.message).toMatch(/required/);
  });

  it("a kind outside the client registry is silently fine (server still checks)", () => {
    expect(draftValueErrors([field("f-c", "calculation")], { "f-c": "anything" })).toEqual([]);
  });

  it("singleValueError serves the inline cell editor", () => {
    expect(singleValueError(field("f-n", "number", { max: 10 }), 99)).toMatch(/<= 10/);
    expect(singleValueError(field("f-n", "number", { max: 10 }), 3)).toBeNull();
    expect(singleValueError(field("f-n", "number", { max: 10 }), null)).toBeNull();
  });
});
