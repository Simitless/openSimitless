import { describe, expect, it } from "vitest";
import { evaluateFormula } from "../evaluator";

const data = {
  "f-name": "Simitless Platform",
  "f-sku": "AB-1234-XY",
  "f-email": "ops@simitless.com",
};
const run = (formula: string) => evaluateFormula(formula, data);

describe("substring family", () => {
  it("slices 0-based with substring and 1-based with mid", () => {
    expect(run('substring("abcdef", 2, 3)')).toBe("cde");
    expect(run('substring("abcdef", 2)')).toBe("cdef");
    expect(run('mid("abcdef", 2, 3)')).toBe("bcd");
  });

  it("takes from either end, defaulting to one character", () => {
    expect(run('left("abcdef", 2)')).toBe("ab");
    expect(run('left("abcdef")')).toBe("a");
    expect(run('right("abcdef", 2)')).toBe("ef");
    expect(run('right("abcdef")')).toBe("f");
    // Asking for more than there is returns the whole string, never undefined.
    expect(run('right("ab", 10)')).toBe("ab");
    expect(run('left("ab", 10)')).toBe("ab");
    expect(run('right("ab", 0)')).toBe("");
  });

  it("finds case-sensitively and searches case-insensitively, 1-based", () => {
    expect(run('find("c", "abcdef")')).toBe(3);
    expect(run('find("C", "abcdef")')).toBe(0); // not found → 0, as in Excel
    expect(run('search("C", "abcdef")')).toBe(3);
    expect(run('find("a", "banana", 3)')).toBe(4);
  });

  it("substitutes all occurrences, or only the nth", () => {
    expect(run('substitute("a-b-c", "-", "+")')).toBe("a+b+c");
    expect(run('substitute("a-b-c", "-", "+", 2)')).toBe("a-b+c");
    expect(run('substitute("a-b-c", "-", "+", 9)')).toBe("a-b-c");
    expect(run('substitute("abc", "", "+")')).toBe("abc");
  });

  it("replaces by position (1-based) and compares case-sensitively", () => {
    expect(run('replace("abcdef", 2, 3, "X")')).toBe("aXef");
    expect(run('exact("abc", "ABC")')).toBe(false);
    expect(run('exact("abc", "abc")')).toBe(true);
  });
});

describe("regex functions", () => {
  it("matches, extracts, replaces and splits", () => {
    expect(evaluateFormula('regexmatch({{f-sku}}, "^[A-Z]{2}-\\\\d{4}")', data)).toBe(true);
    expect(evaluateFormula('regexextract({{f-sku}}, "\\\\d{4}")', data)).toBe("1234");
    expect(evaluateFormula('regexextract({{f-sku}}, "([A-Z]{2})-", 1)', data)).toBe("AB");
    expect(run('regexreplace("a1b2c3", "\\\\d", "")')).toBe("abc");
    expect(run('regexsplit("a1b2c", "\\\\d")')).toEqual(["a", "b", "c"]);
    // A trailing separator leaves a trailing empty piece, as split() defines it.
    expect(run('regexsplit("a1b2", "\\\\d")')).toEqual(["a", "b", ""]);
  });

  it("returns the no-match answer for an unmatched pattern", () => {
    expect(run('regexmatch("abc", "^\\\\d+$")')).toBe(false);
    expect(run('regexextract("abc", "\\\\d+")')).toBeNull();
  });

  /**
   * The ReDoS guard is a security control, not a nicety: a formula runs on
   * every write including unauthenticated guest submits, so a catastrophic
   * pattern would be a remote freeze. A refused pattern must degrade to "no
   * match" — and must NOT be silently treated as matching everything.
   */
  it("refuses a catastrophic-backtracking pattern instead of running it", () => {
    const evil = '"' + "a".repeat(40) + '!", "(a+)+$"';
    const started = Date.now();
    expect(run(`regexmatch(${evil})`)).toBe(false);
    expect(run(`regexextract(${evil})`)).toBeNull();
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it("survives an invalid pattern without erroring the cell", () => {
    expect(run('regexmatch("abc", "(")')).toBe(false);
    expect(run('regexreplace("abc", "(", "x")')).toBe("abc");
    expect(String(run('regexmatch("abc", "(")'))).not.toContain("#ERR");
  });
});

describe("character codes and Excel aliases", () => {
  it("round-trips char and code", () => {
    expect(run("char(65)")).toBe("A");
    expect(run('code("A")')).toBe(65);
    expect(run('code("")')).toBe(0);
    expect(run("char(-1)")).toBe("");
  });

  it("provides the Excel spellings of existing functions", () => {
    expect(run('len("abcd")')).toBe(4);
    expect(run('concatenate("a", "b", "c")')).toBe("abc");
    expect(run('proper("hELLO wORLD")')).toBe("Hello World");
    expect(run('rept("ab", 3)')).toBe("ababab");
    expect(run('textjoin("-", "a", "b")')).toBe("a-b");
  });
});
