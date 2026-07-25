import { describe, expect, it } from "vitest";
import { parseFormula, printFormula, type FormulaNode } from "./ast";
import { getAt, replaceAt } from "./builder";

/**
 * The builder edits the tree immutably through path addressing. These pin the
 * addressing scheme — the SAME scheme the server-side evaluation trace uses,
 * so a trace value rendered on a node badge is guaranteed to describe that
 * node and not a sibling.
 */
describe("path addressing", () => {
  const tree = parseFormula("round({{f-p}} * {{f-q}} + 1, 2)");

  it("resolves paths through call, binary and unary nodes", () => {
    expect(getAt(tree, [])).toBe(tree);
    expect(getAt(tree, [1])).toEqual({ kind: "literal", value: 2 });
    expect(getAt(tree, [0, 0, 0])).toEqual({ kind: "field", field: "f-p" });
    expect(getAt(tree, [0, 1])).toEqual({ kind: "literal", value: 1 });
    const negated = parseFormula("-({{a}} + 1)");
    expect(getAt(negated, [0, 0])).toEqual({ kind: "field", field: "a" });
  });

  it("replaces a node without touching the rest of the tree", () => {
    const next = replaceAt(tree, [1], { kind: "literal", value: 0 });
    expect(printFormula(next)).toBe("round({{f-p}} * {{f-q}} + 1, 0)");
    // The original is untouched (immutability is what undo will rely on).
    expect(printFormula(tree)).toBe("round({{f-p}} * {{f-q}} + 1, 2)");
  });

  it("replaces deep inside operator chains", () => {
    const next = replaceAt(tree, [0, 0, 1], { kind: "field", field: "f-n" } as FormulaNode);
    expect(printFormula(next)).toBe("round({{f-p}} * {{f-n}} + 1, 2)");
  });

  it("replacing at the root swaps the whole formula", () => {
    const next = replaceAt(tree, [], { kind: "literal", value: 7 });
    expect(printFormula(next)).toBe("7");
  });
});
