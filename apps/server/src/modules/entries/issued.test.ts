import { issuingOf } from "@simitless/core";
import { describe, expect, it } from "vitest";
import { changedWhenIssued, issuedNumber, keepIssued, nextNumber, seriesOf } from "./issued";

const [NUMBER, DATE, TOTAL, PAID] = ["n", "d", "t", "p"].map(
  (letter) => `typ_01j9zz00000000000000000${letter.padStart(3, "0")}`,
) as [string, string, string, string];

const issuing = issuingOf({
  issuing: { numberFieldId: NUMBER, dateFieldId: DATE, prefix: "F{year}-", open: [PAID] },
})!;

describe("issued records (B179)", () => {
  it("starts a series each year and pads its numbers", () => {
    expect(seriesOf(issuing, "2027-03-09")).toBe("F2027-");
    expect(nextNumber(issuing, "F2027-", null)).toBe("F2027-0001");
    expect(nextNumber(issuing, "F2027-", 41)).toBe("F2027-0042");
    // Wider than its padding is a longer number and not a wrong one.
    expect(nextNumber(issuing, "F2027-", 9999)).toBe("F2027-10000");
    expect(nextNumber({ ...issuing, start: 318 }, "F2027-", null)).toBe("F2027-0318");
  });

  it("is issued once it has a number", () => {
    expect(issuedNumber(issuing, { [NUMBER]: "F2027-0001" })).toBe("F2027-0001");
    expect(issuedNumber(issuing, { [NUMBER]: "" })).toBeNull();
    expect(issuedNumber(issuing, {})).toBeNull();
  });

  it("names what changed, and not what may change", () => {
    const stored = { [NUMBER]: "F2027-0001", [TOTAL]: { net: 10, tax: 2 }, [PAID]: 0 };
    expect(changedWhenIssued(issuing, stored, { ...stored, [PAID]: 12 })).toEqual([]);
    // jsonb gives keys back in an order of its own.
    expect(changedWhenIssued(issuing, stored, { ...stored, [TOTAL]: { tax: 2, net: 10 } })).toEqual(
      [],
    );
    expect(changedWhenIssued(issuing, stored, { ...stored, [TOTAL]: null })).toEqual([TOTAL]);
    expect(changedWhenIssued(issuing, stored, { ...stored, [DATE]: "2027-01-01" })).toEqual([DATE]);
  });

  it("keeps what it was issued with when it is worked out again", () => {
    const draft = { [TOTAL]: 10, [PAID]: 0 };
    const again = { [TOTAL]: 12, [PAID]: 5, [DATE]: "2027-01-01" };
    expect(keepIssued(issuing, draft, again)).toEqual(again);
    expect(keepIssued(null, draft, again)).toEqual(again);
    const stored = { ...draft, [NUMBER]: "F2027-0001" };
    expect(keepIssued(issuing, stored, { ...again, [NUMBER]: "F2027-0001" })).toEqual({
      [NUMBER]: "F2027-0001",
      [TOTAL]: 10,
      [PAID]: 5,
    });
  });
});
