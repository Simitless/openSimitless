import { describe, expect, it } from "vitest";
import {
  childrenOf,
  fieldsUsed,
  printFormula,
  readFormulaAst,
  validateFormulaAst,
  walkFormula,
  type FormulaNode,
} from "./ast";
import { evaluateFormula, parseFormula } from "./evaluator";
import { formulaOf, formulaText, normalizeCalculationConfig } from "./config";

/**
 * Formulas a real app would contain, spanning every node kind, every
 * precedence level, both associativities and the cross-entry accessors.
 */
const FORMULAS = [
  "1",
  "-1",
  '"hello"',
  "true",
  "false",
  "null",
  "{{f-price}}",
  "{{f-price}} * {{f-qty}}",
  "{{f-price}} * {{f-qty}} + 1",
  "({{f-price}} + 20) * 2",
  "1 - (2 - 3)",
  "1 - 2 - 3",
  "2 ^ 3 ^ 2",
  "(2 ^ 3) ^ 2",
  "2 * 3 ^ 2",
  "-{{f-qty}} + 1",
  "-({{f-a}} + {{f-b}})",
  "1 + 2 & 3",
  '"a" & "b" = "ab"',
  "{{f-a}} >= 1 = false",
  'concat(upper({{f-name}}), " x", round({{f-price}} * 1.196, 2))',
  'if({{f-price}} >= 100, "premium", "budget")',
  'iferror({{f-a}} / {{f-b}}, 0)',
  'ifs({{f-q}} > 0, {{f-t}} / {{f-q}}, true, 0)',
  'sum(backlinks("f-order", "f-total"))',
  'sumif(backlinks("f-order", "f-total"), ">", 100)',
  'parent("f-name") & " / " & ref("f-rel", "f-code")',
  "sum(1, 2, 3) + avg(2, 4)",
  "median({{f-scores}})",
  'workdays("2026-07-06", "2026-07-10")',
  "sequence(0)",
];

const data = {
  "f-price": 100, "f-qty": 3, "f-a": 6, "f-b": 2, "f-q": 0, "f-t": 9,
  "f-name": "drill", "f-scores": [1, 2, 3], "f-rel": null,
};

describe("text ⇄ tree round-trip", () => {
  /**
   * THE property the whole design rests on. The tree is canonical and text is a
   * projection of it, so a text editor and a graphical editor are two views of
   * one artefact. If printing then re-parsing could change the tree, the two
   * views would drift and a formula would mean different things depending on
   * which editor last touched it.
   */
  it.each(FORMULAS)("print(parse(%s)) re-parses to the identical tree", (formula) => {
    const tree = parseFormula(formula);
    const printed = printFormula(tree);
    expect(parseFormula(printed), `printed as: ${printed}`).toEqual(tree);
  });

  it.each(FORMULAS)("%s evaluates the same from text and from the tree", (formula) => {
    const fromText = evaluateFormula(formula, data);
    expect(String(fromText)).not.toContain("#ERR");
    const tree = { v: 1, root: parseFormula(formula) };
    expect(evaluateFormula(tree, data)).toEqual(fromText);
    expect(evaluateFormula(printFormula(tree.root), data)).toEqual(fromText);
  });

  it("adds parentheses only where they are load-bearing", () => {
    const print = (formula: string) => printFormula(parseFormula(formula));
    expect(print("1 + 2 * 3")).toBe("1 + 2 * 3");
    expect(print("(1 + 2) * 3")).toBe("(1 + 2) * 3");
    expect(print("1 - 2 - 3")).toBe("1 - 2 - 3");
    expect(print("1 - (2 - 3)")).toBe("1 - (2 - 3)");
    expect(print("2 ^ 3 ^ 2")).toBe("2 ^ 3 ^ 2"); // right-associative: no parens
    expect(print("(2 ^ 3) ^ 2")).toBe("(2 ^ 3) ^ 2"); // …but the other way needs them
    expect(print("-{{a}}")).toBe("-{{a}}");
    expect(print("-(1 + 2)")).toBe("-(1 + 2)");
  });

  it("preserves node ids through a round-trip of the tree itself", () => {
    // Ids belong to the editor (selection, undo, the per-node trace). The
    // parser must never mint them — that would make text→tree
    // non-deterministic, and the certification digest hashes this structure.
    expect(parseFormula("1 + 1")).toEqual({
      kind: "binary",
      op: "+",
      left: { kind: "literal", value: 1 },
      right: { kind: "literal", value: 1 },
    });
    const withIds = validateFormulaAst({
      v: 1,
      root: { kind: "unary", op: "-", id: "n1", operand: { kind: "literal", value: 2, id: "n2" } },
    });
    expect(withIds.root.id).toBe("n1");
    expect(childrenOf(withIds.root)[0]?.id).toBe("n2");
  });
});

describe("validation of stored trees", () => {
  const ok = { v: 1, root: { kind: "literal", value: 1 } };

  it("accepts a well-formed tree and rejects a wrong version", () => {
    expect(validateFormulaAst(ok).root).toEqual({ kind: "literal", value: 1 });
    expect(() => validateFormulaAst({ v: 2, root: ok.root })).toThrow(/unsupported formula version/);
    expect(() => validateFormulaAst("nope")).toThrow(/must be an object/);
  });

  it("locates the problem in the message", () => {
    expect(() =>
      validateFormulaAst({
        v: 1,
        root: { kind: "call", name: "round", args: [{ kind: "nope" }] },
      }),
    ).toThrow(/round\[0\]: unknown node kind "nope"/);
  });

  it("rejects malformed nodes rather than evaluating them", () => {
    const bad: unknown[] = [
      { v: 1, root: { kind: "field" } }, // no field id
      { v: 1, root: { kind: "binary", op: "**", left: ok.root, right: ok.root } },
      { v: 1, root: { kind: "unary", op: "!", operand: ok.root } },
      { v: 1, root: { kind: "call", name: "1bad", args: [] } },
      { v: 1, root: { kind: "call", name: "round", args: "not an array" } },
      { v: 1, root: { kind: "literal", value: { a: 1 } } },
      { v: 1, root: { kind: "literal", value: Number.POSITIVE_INFINITY } },
      { v: 1, root: { kind: "literal", value: 1, id: "" } },
    ];
    for (const tree of bad) expect(() => validateFormulaAst(tree), JSON.stringify(tree)).toThrow();
    for (const tree of bad) expect(readFormulaAst(tree)).toBeNull();
  });

  /**
   * The tree arrives as JSON from an API client or a database row, so the
   * validator rebuilds each node key by key rather than casting the input.
   * Anything the shape does not name is dropped — including keys that would
   * otherwise ride along into evaluation.
   */
  it("drops keys it does not understand", () => {
    const validated = validateFormulaAst(
      JSON.parse('{"v":1,"root":{"kind":"literal","value":1,"__proto__":{"polluted":true},"x":9}}'),
    );
    expect(validated.root).toEqual({ kind: "literal", value: 1 });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  /**
   * Evaluation, printing and validation all recurse. Text formulas are bounded
   * by their length in practice; a JSON tree has no such natural limit, so a
   * hostile client could otherwise send one deep enough to blow the stack.
   */
  it("bounds depth and node count", () => {
    let deep: FormulaNode = { kind: "literal", value: 1 };
    for (let i = 0; i < 100; i++) deep = { kind: "unary", op: "-", operand: deep };
    expect(() => validateFormulaAst({ v: 1, root: deep })).toThrow(/nests deeper than/);

    const wide: FormulaNode = {
      kind: "call",
      name: "sum",
      args: Array.from({ length: 3000 }, () => ({ kind: "literal", value: 1 }) as FormulaNode),
    };
    expect(() => validateFormulaAst({ v: 1, root: wide })).toThrow(/more than 2000 nodes/);
  });

  it("degrades to #ERR rather than throwing out of evaluateFormula", () => {
    expect(String(evaluateFormula({ v: 9, root: { kind: "literal", value: 1 } }, data)))
      .toContain("#ERR");
  });
});

describe("walking a tree", () => {
  it("lists nodes and the fields a formula depends on", () => {
    const tree = parseFormula("round({{f-price}} * {{f-qty}} + {{f-price}}, 2)");
    expect(walkFormula(tree).length).toBe(7); // call, literal 2, binary+, binary*, 3 fields
    expect(fieldsUsed(tree)).toEqual(["f-price", "f-qty"]); // deduplicated
    expect(fieldsUsed(parseFormula("1 + 1"))).toEqual([]);
  });
});

describe("field config", () => {
  it("prefers the tree, falls back to text", () => {
    const tree = { v: 1, root: parseFormula("1 + 1") };
    expect(formulaOf({ tree })).toBe(tree);
    expect(formulaOf({ formula: "2 + 2" })).toBe("2 + 2");
    // Both present: the tree wins, because it is what the editors read/write.
    expect(formulaOf({ tree, formula: "9 + 9" })).toBe(tree);
    expect(formulaOf({})).toBeNull();
    expect(formulaOf({ formula: "   " })).toBeNull();
    expect(formulaOf(null)).toBeNull();
  });

  it("normalises text into a tree on save, so both editors read one field", () => {
    const normalised = normalizeCalculationConfig({ formula: "round({{f-p}} * 1.2, 2)" });
    expect(normalised.tree).toEqual({ v: 1, root: parseFormula("round({{f-p}} * 1.2, 2)") });
    // Already normalised → untouched, no re-parse.
    const again = normalizeCalculationConfig(normalised);
    expect(again).toBe(normalised);
    // A syntax error is rejected AT SAVE TIME rather than becoming #ERR on
    // every row of the table afterwards.
    expect(() => normalizeCalculationConfig({ formula: "1 +" })).toThrow();
    // No formula at all is a valid config (a field being set up).
    expect(normalizeCalculationConfig({})).toEqual({});
  });

  it("renders a tree back to text for the text editor", () => {
    expect(formulaText({ tree: { v: 1, root: parseFormula("1 + 2 * 3") } })).toBe("1 + 2 * 3");
    expect(formulaText({ formula: "1 + 1" })).toBe("1 + 1");
    expect(formulaText({})).toBeNull();
  });
});

describe("traced evaluation", () => {
  it("records every subtree's value under its path", async () => {
    const { evaluateFormulaTraced } = await import("./evaluator");
    const { value, steps } = evaluateFormulaTraced(
      "round({{f-price}} * {{f-qty}} + 1, 0)",
      { "f-price": 100, "f-qty": 3 },
    );
    expect(value).toBe(301);
    expect(steps[""]).toBe(301); // root
    expect(steps["0"]).toBe(301); // the + expression
    expect(steps["0.0"]).toBe(300); // the * expression
    expect(steps["0.0.0"]).toBe(100); // {{f-price}}
    expect(steps["0.0.1"]).toBe(3); // {{f-qty}}
    expect(steps["1"]).toBe(0); // the digits literal
  });

  it("localises an error to the node that produced it", async () => {
    const { evaluateFormulaTraced } = await import("./evaluator");
    const { value, steps } = evaluateFormulaTraced(
      "1 + nope({{f-qty}})",
      { "f-qty": 3 },
    );
    expect(String(value)).toContain("#ERR");
    expect(String(steps["1"]), "the failing call is marked").toContain("#ERR");
    expect(steps["1.0"], "…but its healthy argument still shows its value").toBe(3);
    expect(steps["0"]).toBe(1);
  });

  it("shows both branches of a guarded expression", async () => {
    const { evaluateFormulaTraced } = await import("./evaluator");
    const { value, steps } = evaluateFormulaTraced(
      "iferror(nope(1), 42)",
      {},
    );
    expect(value).toBe(42);
    expect(String(steps["0"]), "the contained error stays visible").toContain("#ERR");
    expect(steps["1"]).toBe(42);
  });
});
