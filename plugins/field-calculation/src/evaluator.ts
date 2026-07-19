/**
 * Safe formula evaluator (no eval). Port of the legacy calculation engine
 * (data/calculation, 215 functions) to an expression language:
 *
 *   concat(upper({{f-name}}), " — ", round({{f-price}} * 1.2, 2))
 *
 * Supports: numbers, "strings", {{fieldId}} references, function calls,
 * infix + - * / %, comparisons (= != > >= < <=), unary -.
 * The function library covers the most-used legacy functions; the rest
 * are additive (registry map below).
 */

type Value = unknown;

// ---------------------------------------------------------------------------
// Tokenizer
// ---------------------------------------------------------------------------

type Token =
  | { kind: "number"; value: number }
  | { kind: "string"; value: string }
  | { kind: "field"; value: string }
  | { kind: "ident"; value: string }
  | { kind: "op"; value: string }
  | { kind: "lparen" }
  | { kind: "rparen" }
  | { kind: "comma" };

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;
  while (index < input.length) {
    const char = input[index]!;
    if (/\s/.test(char)) {
      index++;
      continue;
    }
    if (input.startsWith("{{", index)) {
      const end = input.indexOf("}}", index);
      if (end === -1) throw new Error("unterminated {{field}} reference");
      tokens.push({ kind: "field", value: input.slice(index + 2, end).trim() });
      index = end + 2;
      continue;
    }
    if (char === '"' || char === "'") {
      let text = "";
      index++;
      while (index < input.length && input[index] !== char) {
        text += input[index] === "\\" ? input[++index] : input[index];
        index++;
      }
      if (index >= input.length) throw new Error("unterminated string");
      index++;
      tokens.push({ kind: "string", value: text });
      continue;
    }
    if (/[0-9]/.test(char) || (char === "." && /[0-9]/.test(input[index + 1] ?? ""))) {
      const match = input.slice(index).match(/^\d*\.?\d+/);
      tokens.push({ kind: "number", value: Number(match![0]) });
      index += match![0].length;
      continue;
    }
    if (/[a-zA-Z_]/.test(char)) {
      const match = input.slice(index).match(/^[a-zA-Z_][a-zA-Z0-9_]*/);
      tokens.push({ kind: "ident", value: match![0] });
      index += match![0].length;
      continue;
    }
    const two = input.slice(index, index + 2);
    if (["!=", ">=", "<="].includes(two)) {
      tokens.push({ kind: "op", value: two });
      index += 2;
      continue;
    }
    if ("+-*/%=<>".includes(char)) {
      tokens.push({ kind: "op", value: char });
      index++;
      continue;
    }
    if (char === "(") {
      tokens.push({ kind: "lparen" });
      index++;
      continue;
    }
    if (char === ")") {
      tokens.push({ kind: "rparen" });
      index++;
      continue;
    }
    if (char === ",") {
      tokens.push({ kind: "comma" });
      index++;
      continue;
    }
    throw new Error(`unexpected character "${char}"`);
  }
  return tokens;
}

// ---------------------------------------------------------------------------
// Parser (Pratt) → AST
// ---------------------------------------------------------------------------

type Node =
  | { kind: "literal"; value: Value }
  | { kind: "field"; id: string }
  | { kind: "call"; name: string; args: Node[] }
  | { kind: "binary"; op: string; left: Node; right: Node }
  | { kind: "unary"; op: string; operand: Node };

const PRECEDENCE: Record<string, number> = {
  "=": 1, "!=": 1, ">": 2, ">=": 2, "<": 2, "<=": 2,
  "+": 3, "-": 3, "*": 4, "/": 4, "%": 4,
};

function parse(tokens: Token[]): Node {
  let position = 0;
  const peek = () => tokens[position];
  const next = () => tokens[position++];

  function parsePrimary(): Node {
    const token = next();
    if (!token) throw new Error("unexpected end of formula");
    if (token.kind === "number" || token.kind === "string")
      return { kind: "literal", value: token.value };
    if (token.kind === "field") return { kind: "field", id: token.value };
    if (token.kind === "op" && token.value === "-")
      return { kind: "unary", op: "-", operand: parsePrimary() };
    if (token.kind === "lparen") {
      const inner = parseExpression(0);
      if (peek()?.kind !== "rparen") throw new Error("expected )");
      next();
      return inner;
    }
    if (token.kind === "ident") {
      const name = token.value;
      if (name === "true") return { kind: "literal", value: true };
      if (name === "false") return { kind: "literal", value: false };
      if (peek()?.kind !== "lparen") throw new Error(`unknown identifier "${name}"`);
      next(); // (
      const args: Node[] = [];
      if (peek()?.kind !== "rparen") {
        for (;;) {
          args.push(parseExpression(0));
          const separator = peek();
          if (separator?.kind === "comma") {
            next();
            continue;
          }
          break;
        }
      }
      if (peek()?.kind !== "rparen") throw new Error(`expected ) after ${name}(…`);
      next();
      return { kind: "call", name: name.toLowerCase(), args };
    }
    throw new Error("unexpected token");
  }

  function parseExpression(minPrecedence: number): Node {
    let left = parsePrimary();
    for (;;) {
      const token = peek();
      if (token?.kind !== "op") break;
      const precedence = PRECEDENCE[token.value];
      if (precedence === undefined || precedence < minPrecedence) break;
      next();
      const right = parseExpression(precedence + 1);
      left = { kind: "binary", op: token.value, left, right };
    }
    return left;
  }

  const root = parseExpression(0);
  if (position < tokens.length) throw new Error("unexpected trailing tokens");
  return root;
}

// ---------------------------------------------------------------------------
// Function library
// ---------------------------------------------------------------------------

const num = (value: Value): number => {
  const parsed = typeof value === "number" ? value : Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};
const str = (value: Value): string =>
  value === undefined || value === null ? "" : Array.isArray(value) ? value.join(", ") : String(value);
const bool = (value: Value): boolean => Boolean(value) && value !== "" && value !== 0;
const arr = (value: Value): Value[] => (Array.isArray(value) ? value : value == null ? [] : [value]);
const date = (value: Value): Date => {
  const parsed = new Date(typeof value === "string" || typeof value === "number" ? value : NaN);
  return Number.isNaN(parsed.getTime()) ? new Date(0) : parsed;
};

const UNIT_MS: Record<string, number> = {
  second: 1000, minute: 60_000, hour: 3_600_000, day: 86_400_000, week: 604_800_000,
};

export const FUNCTIONS: Record<string, (...args: Value[]) => Value> = {
  // text
  concat: (...args) => args.map(str).join(""),
  join: (separator, ...args) => args.flatMap(arr).map(str).join(str(separator)),
  upper: (value) => str(value).toUpperCase(),
  lower: (value) => str(value).toLowerCase(),
  capitalize: (value) => {
    const text = str(value);
    return text.charAt(0).toUpperCase() + text.slice(1);
  },
  trim: (value) => str(value).trim(),
  length: (value) => (Array.isArray(value) ? value.length : str(value).length),
  replaceall: (value, find, replacement) => str(value).replaceAll(str(find), str(replacement)),
  includes: (value, needle) => str(value).includes(str(needle)),
  startswith: (value, prefix) => str(value).startsWith(str(prefix)),
  endswith: (value, suffix) => str(value).endsWith(str(suffix)),
  truncate: (value, max) => {
    const text = str(value);
    return text.length > num(max) ? `${text.slice(0, num(max))}…` : text;
  },
  reversetext: (value) => [...str(value)].reverse().join(""),
  slugify: (value) =>
    str(value).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
  // numbers
  abs: (value) => Math.abs(num(value)),
  round: (value, digits) => {
    const factor = 10 ** num(digits ?? 0);
    return Math.round(num(value) * factor) / factor;
  },
  ceil: (value) => Math.ceil(num(value)),
  floor: (value) => Math.floor(num(value)),
  sqrt: (value) => Math.sqrt(num(value)),
  pow: (base, exponent) => num(base) ** num(exponent),
  min: (...args) => Math.min(...args.flatMap(arr).map(num)),
  max: (...args) => Math.max(...args.flatMap(arr).map(num)),
  sum: (...args) => args.flatMap(arr).reduce<number>((total, value) => total + num(value), 0),
  avg: (...args) => {
    const values = args.flatMap(arr).map(num);
    return values.length === 0 ? 0 : values.reduce((a, b) => a + b, 0) / values.length;
  },
  percent: (value, percentage) => (num(value) * num(percentage)) / 100,
  // logic
  if: (condition, then, otherwise) => (bool(condition) ? then : (otherwise ?? null)),
  and: (...args) => args.every(bool),
  or: (...args) => args.some(bool),
  not: (value) => !bool(value),
  isempty: (value) =>
    value === undefined || value === null || str(value) === "" || (Array.isArray(value) && value.length === 0),
  coalesce: (...args) =>
    args.find((value) => value !== undefined && value !== null && str(value) !== "") ?? null,
  // dates
  now: () => new Date().toISOString().slice(0, 16),
  today: () => new Date().toISOString().slice(0, 10),
  year: (value) => date(value).getFullYear(),
  month: (value) => date(value).getMonth() + 1,
  day: (value) => date(value).getDate(),
  weekday: (value) => date(value).getDay(),
  dateadd: (value, amount, unit) => {
    const ms = UNIT_MS[str(unit || "day")] ?? UNIT_MS.day!;
    const result = new Date(date(value).getTime() + num(amount) * ms);
    return result.toISOString().slice(0, str(value).length > 10 ? 16 : 10);
  },
  datediff: (a, b, unit) => {
    const ms = UNIT_MS[str(unit || "day")] ?? UNIT_MS.day!;
    return Math.round((date(b).getTime() - date(a).getTime()) / ms);
  },
  // arrays
  count: (value) => arr(value).length,
  first: (value) => arr(value)[0] ?? null,
  last: (value) => arr(value).at(-1) ?? null,
  contains: (value, needle) => arr(value).map(str).includes(str(needle)),
  unique: (value) => [...new Set(arr(value).map(str))],
};

// ---------------------------------------------------------------------------
// Evaluation
// ---------------------------------------------------------------------------

function evaluateNode(node: Node, data: Record<string, Value>): Value {
  switch (node.kind) {
    case "literal":
      return node.value;
    case "field":
      return data[node.id] ?? null;
    case "unary":
      return -num(evaluateNode(node.operand, data));
    case "binary": {
      const left = evaluateNode(node.left, data);
      const right = evaluateNode(node.right, data);
      switch (node.op) {
        case "+":
          return typeof left === "string" || typeof right === "string"
            ? str(left) + str(right)
            : num(left) + num(right);
        case "-": return num(left) - num(right);
        case "*": return num(left) * num(right);
        case "/": return num(right) === 0 ? null : num(left) / num(right);
        case "%": return num(right) === 0 ? null : num(left) % num(right);
        case "=": return str(left) === str(right);
        case "!=": return str(left) !== str(right);
        case ">": return num(left) > num(right);
        case ">=": return num(left) >= num(right);
        case "<": return num(left) < num(right);
        case "<=": return num(left) <= num(right);
        default: throw new Error(`unknown operator ${node.op}`);
      }
    }
    case "call": {
      const fn = FUNCTIONS[node.name];
      if (!fn) throw new Error(`unknown function "${node.name}"`);
      return fn(...node.args.map((arg) => evaluateNode(arg, data)));
    }
  }
}

const astCache = new Map<string, Node>();

/** Evaluate a formula against entry data. Errors return an error string. */
export function evaluateFormula(formula: string, data: Record<string, Value>): Value {
  try {
    let ast = astCache.get(formula);
    if (!ast) {
      ast = parse(tokenize(formula));
      if (astCache.size > 1000) astCache.clear();
      astCache.set(formula, ast);
    }
    return evaluateNode(ast, data);
  } catch (error) {
    return `#ERR: ${error instanceof Error ? error.message : String(error)}`;
  }
}
