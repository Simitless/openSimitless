import { describe, expect, it } from "vitest";
import { levenshtein, mostSimilar } from "./fuzzyMatch";

describe("levenshtein", () => {
  it("computes edit distance", () => {
    expect(levenshtein("kitten", "sitting")).toBe(3);
    expect(levenshtein("", "abc")).toBe(3);
    expect(levenshtein("same", "same")).toBe(0);
  });
});

describe("mostSimilar (legacy likeliness.js port)", () => {
  const fields = [
    { id: "f-email", name: "Email" },
    { id: "f-first", name: "First name" },
    { id: "f-phone", name: "Phone" },
  ];

  it("maps a near-miss header to the right field", () => {
    expect(mostSimilar("E-mail address", fields, (f) => f.name)?.id).toBe("f-email");
    expect(mostSimilar("first_name", fields, (f) => f.name)?.id).toBe("f-first");
  });

  it("is word-order insensitive", () => {
    expect(mostSimilar("name first", fields, (f) => f.name)?.id).toBe("f-first");
  });

  it("refuses matches beyond the auto distance ceiling", () => {
    // Legacy comment: searching for "beer" must not return "wife".
    expect(mostSimilar("beer", [{ id: "x", name: "wife" }], (f) => f.name)).toBeNull();
    expect(mostSimilar("Quantity", fields, (f) => f.name)).toBeNull();
  });
});
