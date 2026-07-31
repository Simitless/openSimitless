import { definePlugin, PluginRegistry } from "@simitless/plugin-sdk";
import { afterEach, describe, expect, it } from "vitest";
import {
  evaluateFormula,
  FUNCTIONS,
  functionHelp,
  functionNames,
  registerFormulaFunctions,
} from "./evaluator";

const data = { "f-qty": 0, "f-price": 100, "f-broken": '#ERR: unknown function "nope"' };
const run = (formula: string) => evaluateFormula(formula, data);

/**
 * §3 — error containment.
 *
 * `evaluateFormula` already catches, so a bad formula degrades one column
 * rather than breaking a write. What these add is author CONTROL: without
 * `iferror` an "#ERR: …" string propagates into every downstream formula that
 * reads the column, and into exports.
 *
 * They have to be LAZY special forms. Arguments are evaluated eagerly before a
 * registry function is entered, so an ordinary `iferror(…)` would blow up on
 * the way in and never run.
 */
describe("iferror / iserror / ifs", () => {
  it("catches an error raised while evaluating its first argument", () => {
    expect(run("iferror(nope(1), 0)")).toBe(0);
    expect(run('iferror(nope(1), "n/a")')).toBe("n/a");
    expect(run("iserror(nope(1))")).toBe(true);
    expect(run("iserror(1 + 1)")).toBe(false);
  });

  it("passes a successful value straight through", () => {
    expect(run("iferror({{f-price}}, 0)")).toBe(100);
    expect(run("iferror(1 + 1, 99)")).toBe(2);
    // No fallback given → null, not undefined leaking into the cell.
    expect(run("iferror(nope(1))")).toBeNull();
  });

  it("treats an inherited #ERR string as an error, so it cannot spread", () => {
    expect(run("iserror({{f-broken}})")).toBe(true);
    expect(run("iferror({{f-broken}}, 0)")).toBe(0);
  });

  it("evaluates only the winning branch of ifs", () => {
    expect(run('ifs({{f-qty}} > 0, "some", true, "none")')).toBe("none");
    expect(run('ifs({{f-price}} > 50, "big", true, "small")')).toBe("big");
    // The point of laziness: the losing branch would divide by zero.
    expect(run("ifs({{f-qty}} > 0, {{f-price}} / {{f-qty}}, true, 0)")).toBe(0);
    // A trailing odd argument is the default, as in switch().
    expect(run('ifs(false, "a", "fallback")')).toBe("fallback");
    expect(run('ifs(false, "a")')).toBeNull();
  });
});

/**
 * §2 — functions as a plugin extension point. Field types, exporters and
 * connectors all come through the SDK; before this, the formula library was
 * the one registry an addon could not extend.
 */
describe("plugin-contributed functions", () => {
  const added: string[] = [];
  afterEach(() => {
    for (const name of added.splice(0)) delete FUNCTIONS[name];
  });
  const add = (name: string, plugin: Parameters<typeof registerFormulaFunctions>[0][number]) => {
    added.push(name);
    registerFormulaFunctions([plugin]);
  };

  it("makes an addon's function callable from a formula", () => {
    add("vatfr", { name: "vatfr", fn: (amount) => Number(amount) * 1.2 });
    expect(run("vatfr(100)")).toBe(120);
    // …and it appears in the list the AI formula prompt and picker read.
    expect(Object.keys(FUNCTIONS)).toContain("vatfr");
  });

  it("normalises the name and carries help text", () => {
    add("shout", {
      name: "SHOUT",
      fn: (value) => String(value).toUpperCase(),
      help: { signature: "shout(text)", description: "Uppercase" },
    });
    expect(run('shout("hi")')).toBe("HI");
    expect(functionHelp("SHOUT")?.signature).toBe("shout(text)");
    expect(functionHelp("nope")).toBeUndefined();
  });

  it("enforces the declared arity", () => {
    add("pair", { name: "pair", arity: [2, 2], fn: (a, b) => `${String(a)}${String(b)}` });
    expect(run('pair("a", "b")')).toBe("ab");
    expect(String(run('pair("a")'))).toContain("#ERR");
    expect(String(run('pair("a", "b", "c")'))).toContain("#ERR");
  });

  /**
   * A declared signature gets an addon the same treatment as a built-in:
   * argument types and results checked, not just how many arguments arrived.
   * Without one, only `arity` applies — which is what the test above covers,
   * and what functions written before signatures existed keep.
   */
  it("checks types too when an addon declares a signature", () => {
    add("vatde", { name: "vatde", signature: "number -> number", fn: (a) => Number(a) * 1.19 });
    expect(run("vatde(100)")).toBeCloseTo(119, 6);
    // Arity, from the signature rather than a separate `arity` field.
    expect(String(run("vatde()"))).toMatch(/vatde\(\) needs 1 argument, got 0/);
    // The part `arity` alone could never do.
    expect(String(run('vatde("not a number")'))).toMatch(/argument 1 must be a number/);
  });

  it("reports an addon whose result contradicts what it declared", () => {
    add("liar", { name: "liar", signature: "number -> number", fn: () => "surprise" });
    expect(String(run("liar(1)"))).toMatch(/liar\(\) was expected to return a number/);
  });

  /**
   * Refusing collisions is the important part: silently shadowing `sum` would
   * change every stored value in apps the addon's author has never seen.
   */
  it("refuses to shadow an existing or reserved name", () => {
    expect(() => registerFormulaFunctions([{ name: "sum", fn: () => 1 }])).toThrow(
      /already exists/,
    );
    expect(() => registerFormulaFunctions([{ name: "backlinks", fn: () => 1 }])).toThrow(
      /reserved/,
    );
    expect(() => registerFormulaFunctions([{ name: "iferror", fn: () => 1 }])).toThrow(/reserved/);
    expect(() => registerFormulaFunctions([{ name: "2bad", fn: () => 1 }])).toThrow(/identifier/);
    expect(FUNCTIONS.sum!(1, 2)).toBe(3);
  });

  it("collides at registry level too, before it ever reaches the evaluator", () => {
    const registry = new PluginRegistry();
    registry.register(
      definePlugin({
        name: "a",
        version: "1",
        functions: [{ name: "dup", fn: () => 1 }],
      }),
    );
    expect(() =>
      registry.register(
        definePlugin({
          name: "b",
          version: "1",
          functions: [{ name: "DUP", fn: () => 2 }],
        }),
      ),
    ).toThrow(/already registered/);
    expect(registry.listFunctions().map((fn) => fn.name)).toEqual(["dup"]);
  });
});

describe("the assembled library", () => {
  it("ships every group", () => {
    // A smoke check that the merge in evaluator.ts did not drop a module.
    for (const name of [
      "sum",
      "substring",
      "regexmatch",
      "median",
      "sin",
      "workdays",
      "sumif",
      "pmt",
      "sha256",
    ]) {
      expect(FUNCTIONS[name], name).toBeTypeOf("function");
    }
    expect(Object.keys(FUNCTIONS).length).toBeGreaterThanOrEqual(230);
  });

  /**
   * The catalogue's size is quoted in four documents (README, FEATURES,
   * FORMULA-FUNCTIONS, ARCHITECTURE) and in the roadmap. It had already
   * drifted by one — the docs said 285 callable names where there were 286 —
   * which is exactly the kind of number nobody re-counts. Pinning it here
   * means adding a function fails this test, and whoever adds it updates the
   * documents in the same commit.
   */
  it("has the number of functions the documents claim", () => {
    const ordinary = Object.keys(FUNCTIONS);
    const special = functionNames().filter((name) => !ordinary.includes(name));
    expect(
      { ordinary: ordinary.length, special: special.length },
      "update docs/FORMULA-FUNCTIONS.md, docs/FEATURES.md and docs/ARCHITECTURE.md too",
    ).toEqual({ ordinary: 279, special: 7 });
    expect(functionNames().length).toBe(286);
  });
});
