import { describe, expect, it } from "vitest";
import { evaluateFormula, FUNCTIONS, functionNames } from "./evaluator";
import { arityOf, parseSignature, signatureFor, SIGNATURES } from "./signatures";
import { catalogNames } from "./catalog";
import { resultKindOf, returnTypeOf } from "./returnType";

const run = (formula: string, data: Record<string, unknown> = {}) =>
  evaluateFormula(formula, data as never);

describe("the signature table covers the library", () => {
  // The value of a declared signature is that it is declared for EVERYTHING.
  // One function without one is the single call in the library that still fails
  // silently, and it would be invisible until someone hit it.
  it("declares a signature for every registered function", () => {
    const missing = Object.keys(FUNCTIONS).filter((name) => !signatureFor(name));
    expect(missing).toEqual([]);
  });

  it("declares a signature for every name a formula may call", () => {
    // functionNames() includes the lazy special forms, which never enter the
    // registry map but are callable and so need arity checking too.
    const missing = functionNames().filter((name) => !signatureFor(name));
    expect(missing).toEqual([]);
  });

  it("declares no signature for a name that does not exist", () => {
    const callable = new Set(functionNames());
    const orphans = Object.keys(SIGNATURES).filter((name) => !callable.has(name));
    expect(orphans).toEqual([]);
  });

  it("agrees with the human catalogue", () => {
    const declared = new Set(Object.keys(SIGNATURES));
    expect(catalogNames().filter((name) => !declared.has(name))).toEqual([]);
  });
});

describe("the signature spelling", () => {
  it("reads parameters, optionals, a variadic tail and a return type", () => {
    expect(parseSignature("text, number? -> text")).toMatchObject({
      args: ["text", "number"],
      optional: 1,
      rest: undefined,
      returns: "text",
    });
    expect(parseSignature("text, ...any -> text")).toMatchObject({
      args: ["text"],
      rest: "any",
      returns: "text",
    });
    expect(parseSignature("-> date")).toMatchObject({ args: [], returns: "date" });
  });

  it("refuses spellings that would silently mean something else", () => {
    expect(() => parseSignature("text number")).toThrow(/exactly one/);
    expect(() => parseSignature("strng -> text")).toThrow(/unknown type/);
    expect(() => parseSignature("text? , number -> text")).toThrow(/required parameter follows/);
    expect(() => parseSignature("...any, text -> text")).toThrow(/nothing may follow/);
  });

  it("computes arity, including the unbounded case", () => {
    expect(arityOf(signatureFor("round")!)).toEqual({ min: 1, max: 2 });
    expect(arityOf(signatureFor("sum")!)).toEqual({ min: 0, max: Number.POSITIVE_INFINITY });
    expect(arityOf(signatureFor("pi")!)).toEqual({ min: 0, max: 0 });
  });
});

describe("arity is enforced", () => {
  it("names the function and says what it needed", () => {
    expect(run("left()")).toMatch(/left\(\) needs at least 1 argument, got 0/);
    expect(run('upper("a", "b", "c")')).toMatch(/upper\(\) takes at most 1 argument, got 3/);
    // Before: missing arguments read as blank, so this returned "abcdef"
    // unchanged — a call that did nothing, reported as a success.
    expect(run('replace("abcdef")')).toMatch(/replace\(\) needs 4 arguments, got 1/);
  });

  it("covers the lazy special forms, which never reach the registry", () => {
    // Before: this reached `evaluateNode(undefined)` and surfaced as a
    // TypeError about reading a property of undefined.
    expect(run("parent()")).toMatch(/parent\(\) needs 1 argument, got 0/);
    expect(run('ref("rel")')).toMatch(/ref\(\) needs 2 arguments, got 1/);
    expect(run("iserror()")).toMatch(/iserror\(\) needs 1 argument, got 0/);
  });

  it("still accepts every documented optional argument", () => {
    expect(run("round(1.234)")).toBe(1);
    expect(run("round(1.234, 2)")).toBe(1.23);
    expect(run("sortby({{f-list}})", { "f-list": ["b", "a"] })).toEqual(["a", "b"]);
    expect(run("pmt(0.01, 12, 1000)")).toBeCloseTo(-88.85, 1);
  });
});

describe("arguments are checked where coercion would invent an answer", () => {
  it("rejects text that is not a number, for a number parameter", () => {
    // The bug this exists for: 0 is a wrong answer wearing a right answer's
    // clothes, and it propagates into every total downstream.
    expect(run('round("abc")')).toMatch(/round\(\) argument 1 must be a number, got text "abc"/);
    expect(run('sqrt("nope")')).toMatch(/must be a number/);
  });

  it("keeps every coercion the library promises", () => {
    // `sum("3", 4)` is 7 by design — see values.ts. Checking must not undo it.
    expect(run('sum("3", 4)')).toBe(7);
    expect(run('round("1.234", "2")')).toBe(1.23);
    expect(run("upper(42)")).toBe("42");
    expect(run('year("2026-07-28")')).toBe(2026);
  });

  it("treats a blank cell as blank rather than as a type error", () => {
    // A half-filled row is the normal state of data being entered.
    expect(run("round({{f-empty}})", { "f-empty": null })).toBe(0);
    expect(run("upper({{f-empty}})", { "f-empty": "" })).toBe("");
    expect(run("year({{f-empty}})", { "f-empty": null })).toBe(1970);
  });

  it("rejects a date argument that cannot be read as one", () => {
    expect(run('year("not a date")')).toMatch(/argument 1 must be a date/);
  });

  it("rejects an object where text was expected", () => {
    // `String({})` is "[object Object]", which is never what an author meant.
    expect(run("upper({{f-obj}})", { "f-obj": { a: 1 } })).toMatch(/must be text, got an object/);
  });

  it("lets the list-or-number statistical shape through both ways", () => {
    expect(run("median(1, 2, 3)")).toBe(2);
    expect(run("median({{f-list}})", { "f-list": [1, 2, 3] })).toBe(2);
  });
});

describe("results are checked on the way out", () => {
  it("reports arithmetic that ran off the end instead of storing a blank", () => {
    // Before: NaN and Infinity were serialised to null on the way into JSONB —
    // an empty cell where a mistake had happened, with nothing saying so.
    expect(run("sqrt(-1)")).toMatch(/sqrt\(\) produced an undefined result/);
    expect(run("log(0)")).toMatch(/log\(\) produced a number too large to store/);
    expect(run("pow(10, 1000)")).toMatch(/produced a number too large to store/);
  });

  it("leaves null alone, because null is how a function says 'no answer'", () => {
    expect(run("mod(1, 0)")).toBeNull();
    expect(run("factorial(-1)")).toBeNull();
    expect(run('distance("nope", "nope")')).toBeNull();
  });

  it("can be contained by iferror, like any other error", () => {
    expect(run("iferror(sqrt(-1), 0)")).toBe(0);
    expect(run('iserror(round("abc"))')).toBe(true);
  });
});

describe("every declared return type matches what the function does", () => {
  // A sample call per type, exercising the whole library rather than a chosen
  // few: if a signature says "number" and the function hands back a string,
  // the guard throws and this fails.
  const SAMPLES: Record<string, unknown[]> = {
    number: [1, 2],
    numlist: [[1, 2, 3]],
    text: ["abc", "b"],
    bool: [true],
    date: ["2026-07-28", "2026-07-29"],
    list: [["a", "b"]],
    object: [{ lat: 1, lng: 2 }],
    any: ["abc"],
  };

  it("returns the declared type for a representative call", () => {
    const wrong: string[] = [];
    for (const [name, signature] of Object.entries(SIGNATURES)) {
      const fn = FUNCTIONS[name];
      if (!fn) continue; // a lazy special form; exercised through the evaluator
      const { min } = arityOf(signature);
      const args = Array.from(
        { length: Math.max(min, signature.rest ? 1 : 0) },
        (_, index) => SAMPLES[signature.args[index] ?? signature.rest ?? "any"]![0],
      );
      try {
        fn(...args);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        // Argument rejections and honest "no answer" cases are fine; a return
        // type that does not match what was declared is not.
        if (/was expected to return/.test(message)) wrong.push(`${name}: ${message}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});

describe("a formula's own return type", () => {
  it("reads it from the function at the root", () => {
    expect(returnTypeOf("sum(1, 2)")).toBe("number");
    expect(returnTypeOf('upper("a")')).toBe("text");
    expect(returnTypeOf('isemail("a@b.co")')).toBe("bool");
    expect(returnTypeOf("today()")).toBe("date");
    expect(returnTypeOf("splitlines({{f-a}})")).toBe("list");
  });

  it("reads operators", () => {
    expect(returnTypeOf("1 * 2")).toBe("number");
    expect(returnTypeOf("1 > 2")).toBe("bool");
    // `+` concatenates as readily as it adds, so it is only certainly numeric
    // when neither side could be text.
    expect(returnTypeOf("1 + 2")).toBe("number");
    expect(returnTypeOf("{{f-a}} + 2")).toBe("any");
  });

  it("asks the branches of a conditional, and gives up when they disagree", () => {
    expect(returnTypeOf("if({{f-a}}, 1, 2)")).toBe("number");
    expect(returnTypeOf('if({{f-a}}, "yes", "no")')).toBe("text");
    expect(returnTypeOf('if({{f-a}}, 1, "no")')).toBe("any");
    expect(returnTypeOf("iferror(sum({{f-a}}), 0)")).toBe("number");
  });

  it("says 'any' for a bare field reference rather than guessing", () => {
    // Deciding a field's type is the question being asked; a formula that only
    // forwards one cannot be what answers it.
    expect(returnTypeOf("{{f-a}}")).toBe("any");
  });

  it("maps to the field kind a calculation should store", () => {
    expect(resultKindOf("sum(1, 2)")).toBe("number");
    expect(resultKindOf('upper("a")')).toBe("text");
    expect(resultKindOf("today()")).toBe("datetime");
    expect(resultKindOf("isemail({{f-a}})")).toBe("boolean");
    // No honest single kind — saying so beats defaulting to text and losing
    // the value's real shape.
    expect(resultKindOf("{{f-a}}")).toBeNull();
    expect(resultKindOf('getfield({{f-a}}, "k")')).toBeNull();
  });
});
