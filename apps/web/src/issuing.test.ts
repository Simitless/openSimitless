import { describe, expect, it } from "vitest";
import { exampleNumber, fillable, issuedAs, issuingOf } from "./issuing";

const rule = { numberFieldId: "n", prefix: "F{year}-", open: ["paid", "note"] };
const fields = [
  { id: "n", kind: "text" },
  { id: "note", kind: "text" },
  { id: "paid", kind: "calculation" },
  { id: "who", kind: "text" },
];
const ids = (list: { id: string }[]) => list.map((field) => field.id);

describe("issued records on screen (B179)", () => {
  it("is a rule only when it says where the number goes", () => {
    expect(issuingOf({ issuing: rule })).toEqual(rule);
    expect(issuingOf({ issuing: { prefix: "F" } })).toBeNull();
    expect(issuingOf(undefined)).toBeNull();
  });

  it("offers everything but the number before, and only what is open after", () => {
    expect(ids(fillable(rule, null, fields))).toEqual(["note", "paid", "who"]);
    expect(ids(fillable(rule, "F2027-0001", fields))).toEqual(["note"]);
    expect(fillable(null, null, fields)).toBe(fields);
  });

  it("reads the number, and shows what one looks like", () => {
    expect(issuedAs(rule, { n: "F2027-0001" })).toBe("F2027-0001");
    expect(issuedAs(rule, { n: "" })).toBeNull();
    expect(exampleNumber(rule, 2027)).toBe("F2027-0001");
    expect(exampleNumber({ ...rule, pad: 2, start: 318 }, 2027)).toBe("F2027-318");
  });
});
