/**
 * The formula AST — the **canonical stored form** of a calculation.
 *
 * A formula is stored as JSON, not as text. Text is a *projection*: the parser
 * turns text into this tree and `printFormula` turns the tree back into text,
 * losslessly. That means a text editor, a graphical node editor and the NL→AI
 * generator are three views of ONE artefact and cannot drift apart — which is
 * the whole reason for storing the tree rather than the string.
 *
 * ### What changed from the legacy platform
 *
 * Legacy stored `type.formula` as a FLAT array of nodes referring to each other
 * by id (`{id, op, elem:[childIds], root:true}`). This is a nested tree
 * instead, because:
 *
 * - a flat array can hold orphans, dangling child ids and two roots; a tree
 *   cannot represent any of those, so a whole class of corruption is gone;
 * - rendering legacy's form needed a `findWhere` over the array per node;
 * - a tree diffs meaningfully in config history — a flat array reorders.
 *
 * Node `id`s are kept (optional) because the editor needs stable handles for
 * selection, undo and the per-node evaluation trace. They are **not** generated
 * by the parser: minting ids would make text→AST non-deterministic, and the
 * certification digest hashes this structure.
 *
 * Operators stay as `binary`/`unary` nodes rather than being desugared into
 * `add(…)`/`mult(…)` calls the way legacy did. Desugaring would make
 * `print(parse("1 + 2"))` return `"add(1, 2)"` — a round-trip that silently
 * rewrites what the author typed.
 */

/** Literal values the language can express. `null` is not writable in text. */
export type FormulaLiteral = string | number | boolean | null;

export type FormulaNode =
  | { kind: "literal"; value: FormulaLiteral; id?: string }
  | { kind: "field"; id?: string; field: string }
  | { kind: "call"; name: string; args: FormulaNode[]; id?: string }
  | { kind: "binary"; op: string; left: FormulaNode; right: FormulaNode; id?: string }
  | { kind: "unary"; op: string; operand: FormulaNode; id?: string };

/** Bumped only for a breaking shape change; readers must reject what they don't know. */
export const FORMULA_AST_VERSION = 1;

/** The stored envelope. Versioned so the shape can evolve without guesswork. */
export interface FormulaAst {
  v: number;
  root: FormulaNode;
}

/**
 * Binding power, in Excel's order: `^` beats `*` beats `+` beats `&` beats the
 * comparisons. `&` is string concatenation.
 */
export const PRECEDENCE: Record<string, number> = {
  "=": 1, "!=": 1, ">": 2, ">=": 2, "<": 2, "<=": 2,
  "&": 3, "+": 4, "-": 4, "*": 5, "/": 5, "%": 5, "^": 6,
};

/** `^` is right-associative: 2^3^2 is 2^(3^2), as in Excel and maths. */
export const RIGHT_ASSOCIATIVE = new Set(["^"]);

/**
 * Bounds on a stored tree.
 *
 * Evaluation, printing and validation are all recursive, so an attacker-supplied
 * JSON tree 100k levels deep would blow the stack. Text formulas are bounded in
 * practice by their length; JSON has no such natural limit, so it needs an
 * explicit one. These are far above any hand-authored formula.
 */
const MAX_DEPTH = 64;
const MAX_NODES = 2000;

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

class FormulaAstError extends Error {}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function checkId(raw: Record<string, unknown>, at: string): string | undefined {
  const id = raw.id;
  if (id === undefined) return undefined;
  if (typeof id !== "string" || id.length === 0 || id.length > 64) {
    throw new FormulaAstError(`${at}: node id must be a short string`);
  }
  return id;
}

/**
 * Validate one node, returning a NEW object built key by key.
 *
 * Rebuilding rather than casting is deliberate: the input is JSON from a client
 * or a database row, and copying only the keys we understand drops anything
 * else it carried — including a `__proto__` or `constructor` key, which is why
 * this never spreads the input.
 */
function checkNode(raw: unknown, depth: number, counter: { n: number }, at: string): FormulaNode {
  if (depth > MAX_DEPTH) throw new FormulaAstError(`formula nests deeper than ${MAX_DEPTH} levels`);
  if (++counter.n > MAX_NODES) throw new FormulaAstError(`formula has more than ${MAX_NODES} nodes`);
  if (!isRecord(raw)) throw new FormulaAstError(`${at}: expected a node object`);
  const id = checkId(raw, at);

  switch (raw.kind) {
    case "literal": {
      const value = raw.value;
      if (
        value !== null &&
        typeof value !== "string" &&
        typeof value !== "boolean" &&
        !(typeof value === "number" && Number.isFinite(value))
      ) {
        throw new FormulaAstError(`${at}: literal must be a string, finite number, boolean or null`);
      }
      return { kind: "literal", value: value as FormulaLiteral, ...(id ? { id } : {}) };
    }
    case "field": {
      if (typeof raw.field !== "string" || raw.field === "") {
        throw new FormulaAstError(`${at}: field node needs a field id`);
      }
      return { kind: "field", field: raw.field, ...(id ? { id } : {}) };
    }
    case "call": {
      if (typeof raw.name !== "string" || !/^[a-z][a-z0-9_]*$/i.test(raw.name)) {
        throw new FormulaAstError(`${at}: call node needs a valid function name`);
      }
      if (!Array.isArray(raw.args)) throw new FormulaAstError(`${at}: call node needs args`);
      return {
        kind: "call",
        name: raw.name.toLowerCase(),
        args: raw.args.map((arg, index) =>
          checkNode(arg, depth + 1, counter, `${at} > ${raw.name}[${index}]`),
        ),
        ...(id ? { id } : {}),
      };
    }
    case "binary": {
      if (typeof raw.op !== "string" || PRECEDENCE[raw.op] === undefined) {
        throw new FormulaAstError(`${at}: unknown operator "${String(raw.op)}"`);
      }
      return {
        kind: "binary",
        op: raw.op,
        left: checkNode(raw.left, depth + 1, counter, `${at} > left`),
        right: checkNode(raw.right, depth + 1, counter, `${at} > right`),
        ...(id ? { id } : {}),
      };
    }
    case "unary": {
      if (raw.op !== "-") throw new FormulaAstError(`${at}: only unary "-" is supported`);
      return {
        kind: "unary",
        op: "-",
        operand: checkNode(raw.operand, depth + 1, counter, `${at} > operand`),
        ...(id ? { id } : {}),
      };
    }
    default:
      throw new FormulaAstError(`${at}: unknown node kind "${String(raw.kind)}"`);
  }
}

/**
 * Validate stored JSON into a `FormulaAst`, throwing with a located message.
 *
 * Callers on the write path should let this throw (a malformed formula must not
 * be saved); callers on the read path should use `readFormulaAst`, which
 * returns null instead, so one bad row cannot break a whole table's render.
 */
export function validateFormulaAst(value: unknown): FormulaAst {
  if (!isRecord(value)) throw new FormulaAstError("formula must be an object");
  const version = value.v;
  if (version !== FORMULA_AST_VERSION) {
    throw new FormulaAstError(
      `unsupported formula version ${String(version)} (this build reads ${FORMULA_AST_VERSION})`,
    );
  }
  return { v: FORMULA_AST_VERSION, root: checkNode(value.root, 0, { n: 0 }, "formula") };
}

/** Non-throwing form, for read paths. */
export function readFormulaAst(value: unknown): FormulaAst | null {
  try {
    return validateFormulaAst(value);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Printing (AST → text)
// ---------------------------------------------------------------------------

/** Nodes that never need wrapping when they appear as an operand. */
const isAtomic = (node: FormulaNode): boolean =>
  node.kind === "literal" || node.kind === "field" || node.kind === "call";

function printLiteral(value: FormulaLiteral): string {
  if (typeof value === "string") return JSON.stringify(value);
  return String(value); // number, true, false, null — all keywords the parser reads back
}

/**
 * Print a node as text, adding parentheses **only** where dropping them would
 * change the parse. `printFormula(parseFormula(t))` is therefore text that
 * re-parses to the identical tree — the property test in `ast.test.ts` is what
 * guarantees the two editors stay two views of one formula.
 */
export function printFormula(node: FormulaNode): string {
  switch (node.kind) {
    case "literal":
      return printLiteral(node.value);
    case "field":
      return `{{${node.field}}}`;
    case "call":
      return `${node.name}(${node.args.map((arg) => printFormula(arg)).join(", ")})`;
    case "unary":
      return isAtomic(node.operand) ? `-${printFormula(node.operand)}` : `-(${printFormula(node.operand)})`;
    case "binary": {
      const precedence = PRECEDENCE[node.op] ?? 0;
      const rightAssociative = RIGHT_ASSOCIATIVE.has(node.op);
      // A child of equal precedence needs parentheses on the side the operator
      // does NOT associate towards: `1 - (2 - 3)`, `(2 ^ 3) ^ 2`.
      const wrap = (child: FormulaNode, isLeft: boolean): string => {
        const text = printFormula(child);
        if (child.kind !== "binary") return text;
        const childPrecedence = PRECEDENCE[child.op] ?? 0;
        if (childPrecedence > precedence) return text;
        if (childPrecedence === precedence && isLeft !== rightAssociative) return text;
        return `(${text})`;
      };
      return `${wrap(node.left, true)} ${node.op} ${wrap(node.right, false)}`;
    }
  }
}

/** Convenience: envelope → text. */
export const printFormulaAst = (ast: FormulaAst): string => printFormula(ast.root);

// ---------------------------------------------------------------------------
// Walking
// ---------------------------------------------------------------------------

/** Direct children of a node, in argument order — for editors and traces. */
export function childrenOf(node: FormulaNode): FormulaNode[] {
  switch (node.kind) {
    case "call":
      return node.args;
    case "binary":
      return [node.left, node.right];
    case "unary":
      return [node.operand];
    default:
      return [];
  }
}

/** Every node, depth-first, parents before children. */
export function walkFormula(node: FormulaNode): FormulaNode[] {
  return [node, ...childrenOf(node).flatMap((child) => walkFormula(child))];
}

/** Field ids a formula reads — the dependency set, without evaluating it. */
export function fieldsUsed(node: FormulaNode): string[] {
  return [
    ...new Set(
      walkFormula(node)
        .filter((child): child is Extract<FormulaNode, { kind: "field" }> => child.kind === "field")
        .map((child) => child.field),
    ),
  ];
}
