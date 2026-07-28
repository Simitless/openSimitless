/**
 * What type a formula produces, worked out without running it.
 *
 * This is the piece `docs/DESIGN-FIELD-TYPES.md` §3b said was missing. A
 * calculation field's stored value is *reference-derived*: its shape depends on
 * the formula, not on the field's own config. Until every function declared a
 * return type there was nothing to derive it from, so the design left an open
 * choice — teach the catalogue return types, or make the maker declare the
 * result kind by hand. With `signatures.ts` in place the first option is now
 * the cheap one.
 *
 * The analysis is deliberately shallow: it reads the root of the expression and
 * stops. `sum(…)` is a number whatever is inside it; `if(…)` is only knowable
 * if both branches agree, so it asks them and gives up when they differ. No
 * attempt is made to infer through field references — a `{{f-price}}` is
 * whatever that field holds, which is exactly the question the caller is trying
 * to answer.
 */

import { parseFormula, readFormulaAst, type FormulaAst, type FormulaNode } from "./ast";
import { signatureFor, type FormulaType } from "./signatures";

/** Comparison and logical operators always yield a boolean. */
const BOOLEAN_OPS = new Set(["=", "!=", ">", ">=", "<", "<="]);

/**
 * The type a node evaluates to, or `"any"` when it cannot be known.
 *
 * `"any"` is a real answer here, not a failure: `getfield(blob, "x")` genuinely
 * has no static type, and saying so is more useful than guessing "text" and
 * being wrong for half the rows.
 */
export function returnTypeOfNode(node: FormulaNode): FormulaType {
  switch (node.kind) {
    case "literal":
      return typeof node.value === "number"
        ? "number"
        : typeof node.value === "boolean"
          ? "bool"
          : "text";
    case "field":
      // The whole point of the exercise is to learn a field's type; a formula
      // that only forwards one cannot be the thing that decides it.
      return "any";
    case "unary":
      return node.op === "!" ? "bool" : "number";
    case "binary":
      if (BOOLEAN_OPS.has(node.op)) return "bool";
      // `+` is the ambiguous one: it concatenates as readily as it adds, and
      // `values.ts` coerces rather than complaining, so a `+` is only certainly
      // numeric when neither side could be text.
      if (node.op === "+") {
        const left = returnTypeOfNode(node.left);
        const right = returnTypeOfNode(node.right);
        return left === "number" && right === "number" ? "number" : "any";
      }
      return "number";
    case "call": {
      // The branching forms return one of their arms, so look at the arms.
      if (node.name === "if") return unify(node.args.slice(1).map(returnTypeOfNode));
      if (node.name === "iferror") return unify(node.args.map(returnTypeOfNode));
      if (node.name === "ifs" || node.name === "switch") {
        // Every second argument is a result; a trailing odd one is the default.
        const results = node.args.filter((_, index) => index % 2 === 1).map(returnTypeOfNode);
        if (node.args.length % 2 === 1) results.push(returnTypeOfNode(node.args.at(-1)!));
        return unify(results);
      }
      const declared = signatureFor(node.name)?.returns;
      return declared ?? "any";
    }
  }
}

/** One type if every branch agrees, otherwise `"any"`. */
function unify(types: FormulaType[]): FormulaType {
  const present = types.filter((type) => type !== "any");
  if (present.length === 0) return "any";
  return present.every((type) => type === present[0]) ? present[0]! : "any";
}

/** The type a stored or written formula produces. `"any"` when unknowable. */
export function returnTypeOf(formula: string | FormulaAst | FormulaNode): FormulaType {
  const node =
    typeof formula === "string"
      ? parseFormula(formula)
      : "v" in formula
        ? readFormulaAst(formula)?.root
        : formula;
  return node ? returnTypeOfNode(node) : "any";
}

/**
 * The field kind a formula's result should be stored and displayed as.
 *
 * This is the mapping a calculation field would pin into its config as
 * `resultKind` (design §3b), so a lookup or rollup pointing at it knows what it
 * is getting, and so the conversion matrix and the data-quality check have a
 * declared type to check against. Kept separate from `returnTypeOf` because the
 * type vocabulary belongs to the formula language while the kind names belong
 * to the field registry, and the two should be free to move apart.
 */
export function resultKindOf(formula: string | FormulaAst | FormulaNode): string | null {
  switch (returnTypeOf(formula)) {
    case "number":
      return "number";
    case "text":
      return "text";
    case "bool":
      return "boolean";
    case "date":
      return "datetime";
    case "list":
      return "tags";
    // `object` and `any` have no honest single kind. Returning null says so,
    // rather than defaulting to text and quietly making every unknown result a
    // string — which is how a value's real shape gets lost.
    default:
      return null;
  }
}
