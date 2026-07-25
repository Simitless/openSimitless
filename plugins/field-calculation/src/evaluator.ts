/**
 * Safe formula evaluator (no eval). Port of the legacy calculation engine
 * (data/calculation, 215 functions) to an expression language:
 *
 *   concat(upper({{f-name}}), " — ", round({{f-price}} * 1.2, 2))
 *
 * Supports: numbers, "strings", {{fieldId}} references, function calls,
 * infix + - * / %, comparisons (= != > >= < <=), unary -.
 *
 * The library is assembled from this file's original set plus the grouped
 * modules in ./functions, and is open at the edges: an addon package can
 * contribute its own functions through `PluginManifest.functions`, which the
 * host hands to `registerFormulaFunctions()` at boot.
 *
 * Functions must be PURE and DETERMINISTIC. Computed values are stored and
 * recomputed when a dependency changes, and the certification digest hashes
 * the result, so a function that consults the clock or a random source
 * silently rewrites stored data. (`now`/`today`/`age` predate this rule and
 * are the documented exceptions.)
 */

import type { FormulaFunctionPlugin } from "@simitless/plugin-sdk";
import {
  fieldsUsed,
  PRECEDENCE,
  readFormulaAst,
  RIGHT_ASSOCIATIVE,
  walkFormula,
  type FormulaAst,
  type FormulaNode,
} from "./ast";
import { arr, bool, date, num, str, type FormulaFn, type Value } from "./values";
import { DATE_FUNCTIONS, isoDate, isoDateTime, isoWeek } from "./functions/dates";
import { ENCODING_FUNCTIONS } from "./functions/encoding";
import { FINANCE_FUNCTIONS } from "./functions/finance";
import { MATH_FUNCTIONS } from "./functions/math";
import { ROLLUP_FUNCTIONS } from "./functions/rollups";
import { TEXT_FUNCTIONS } from "./functions/text";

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
    if ("+-*/%=<>^&".includes(char)) {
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

/** The tree the parser builds is the same shape that gets stored — see ./ast.ts. */
type Node = FormulaNode;

function parse(tokens: Token[]): Node {
  let position = 0;
  const peek = () => tokens[position];
  const next = () => tokens[position++];

  function parsePrimary(): Node {
    const token = next();
    if (!token) throw new Error("unexpected end of formula");
    if (token.kind === "number" || token.kind === "string")
      return { kind: "literal", value: token.value };
    if (token.kind === "field") return { kind: "field", field: token.value };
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
      if (name === "null") return { kind: "literal", value: null };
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
      const right = parseExpression(
        RIGHT_ASSOCIATIVE.has(token.value) ? precedence : precedence + 1,
      );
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

const UNIT_MS: Record<string, number> = {
  second: 1000, minute: 60_000, hour: 3_600_000, day: 86_400_000, week: 604_800_000,
};

// ---------------------------------------------------------------------------
// Sentiment (tiny lexicon, EN + FR) — parity with the legacy sentiment fns.
// Scores average word polarity in [-1, 1]; negators flip the next hit.
// ---------------------------------------------------------------------------
const POSITIVE_WORDS = new Set([
  "good", "great", "excellent", "amazing", "awesome", "love", "loved", "like", "liked",
  "happy", "wonderful", "fantastic", "perfect", "best", "nice", "super", "cool",
  "beautiful", "brilliant", "delighted", "pleased", "positive", "win", "success",
  "successful", "easy", "helpful", "fast", "reliable", "recommend", "thanks", "thank",
  "bon", "bonne", "excellente", "genial", "génial", "super", "adore", "aime",
  "heureux", "heureuse", "merveilleux", "fantastique", "parfait", "parfaite",
  "meilleur", "meilleure", "beau", "belle", "bravo", "merci", "agreable", "agréable",
  "facile", "utile", "rapide", "fiable", "recommande", "reussi", "réussi",
]);
const NEGATIVE_WORDS = new Set([
  "bad", "terrible", "awful", "horrible", "hate", "hated", "dislike", "sad", "angry",
  "worst", "poor", "broken", "bug", "buggy", "slow", "fail", "failed", "failure",
  "wrong", "problem", "problems", "issue", "issues", "difficult", "hard", "annoying",
  "disappointed", "disappointing", "negative", "useless", "expensive", "ugly",
  "mauvais", "mauvaise", "terrible", "affreux", "horrible", "deteste", "déteste",
  "triste", "fache", "fâché", "pire", "casse", "cassé", "lent", "lente", "echec",
  "échec", "erreur", "probleme", "problème", "problemes", "problèmes", "difficile",
  "penible", "pénible", "decu", "déçu", "decevant", "décevant", "inutile", "cher",
  "chere", "chère", "moche", "nul", "nulle",
]);
const NEGATORS = new Set(["not", "no", "never", "ne", "pas", "jamais", "non", "n'est"]);

function sentimentScore(text: string): number {
  const words = text.toLowerCase().split(/[^\p{L}']+/u).filter(Boolean);
  let score = 0;
  let hits = 0;
  for (let index = 0; index < words.length; index++) {
    const word = words[index]!;
    let polarity = 0;
    if (POSITIVE_WORDS.has(word)) polarity = 1;
    else if (NEGATIVE_WORDS.has(word)) polarity = -1;
    if (polarity === 0) continue;
    if (index > 0 && NEGATORS.has(words[index - 1]!)) polarity = -polarity;
    score += polarity;
    hits++;
  }
  return hits === 0 ? 0 : Math.max(-1, Math.min(1, score / hits));
}

/**
 * The original library. Kept as its own map so the merge below reads as a list
 * of groups; new functions go in `./functions/*`, not here.
 */
const CORE_FUNCTIONS: Record<string, FormulaFn> = {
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
  // Sentiment (legacy formula sentiment fns): tiny EN+FR lexicon scorer.
  sentiment: (value) => sentimentScore(str(value)),
  sentimentlabel: (value) => {
    const score = sentimentScore(str(value));
    return score > 0.1 ? "positive" : score < -0.1 ? "negative" : "neutral";
  },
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
  // Dates are read in UTC throughout — see the note in ./functions/dates.ts:
  // `date()` parses a bare "2026-07-07" as UTC midnight, so a local-time getter
  // would return the previous day on any host west of Greenwich, and a stored
  // computed value would differ between deployments.
  now: () => new Date().toISOString().slice(0, 16),
  today: () => new Date().toISOString().slice(0, 10),
  year: (value) => date(value).getUTCFullYear(),
  month: (value) => date(value).getUTCMonth() + 1,
  day: (value) => date(value).getUTCDate(),
  weekday: (value) => date(value).getUTCDay(),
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

  // ---- text long tail (underscore.string ports, legacy calc names) ----
  decapitalize: (value) => {
    const text = str(value);
    return text.charAt(0).toLowerCase() + text.slice(1);
  },
  swapcase: (value) =>
    [...str(value)]
      .map((char) => (char === char.toUpperCase() ? char.toLowerCase() : char.toUpperCase()))
      .join(""),
  chars: (value) => [...str(value)],
  countchar: (value, needle) =>
    str(needle) === "" ? 0 : str(value).split(str(needle)).length - 1,
  escapehtml: (value) =>
    str(value)
      .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;").replaceAll("'", "&#39;"),
  unescapehtml: (value) =>
    str(value)
      .replaceAll("&amp;", "&").replaceAll("&lt;", "<").replaceAll("&gt;", ">")
      .replaceAll("&quot;", '"').replaceAll("&#39;", "'"),
  insertinstring: (value, index, insert) => {
    const text = str(value);
    const at = Math.max(0, Math.min(text.length, num(index)));
    return text.slice(0, at) + str(insert) + text.slice(at);
  },
  splicetext: (value, index, howMany, insert) => {
    const text = str(value);
    const at = Math.max(0, Math.min(text.length, num(index)));
    return text.slice(0, at) + str(insert ?? "") + text.slice(at + Math.max(0, num(howMany)));
  },
  isblank: (value) => str(value).trim() === "",
  splitlines: (value) => str(value).split(/\r?\n/),
  chop: (value, size) => {
    const chunk = Math.max(1, num(size));
    const text = str(value);
    const pieces: string[] = [];
    for (let i = 0; i < text.length; i += chunk) pieces.push(text.slice(i, i + chunk));
    return pieces;
  },
  clean: (value) => str(value).trim().replaceAll(/\s+/g, " "),
  pad: (value, length, padding) => {
    const text = str(value);
    const target = num(length);
    const fill = str(padding ?? " ") || " ";
    if (text.length >= target) return text;
    const total = target - text.length;
    const left = Math.floor(total / 2);
    return fill.repeat(left).slice(0, left) + text + fill.repeat(total - left).slice(0, total - left);
  },
  lpad: (value, length, padding) => str(value).padStart(num(length), str(padding ?? " ") || " "),
  rpad: (value, length, padding) => str(value).padEnd(num(length), str(padding ?? " ") || " "),
  repeat: (value, times) => str(value).repeat(Math.max(0, num(times))),
  ltrim: (value, characters) => {
    const chars = str(characters ?? "");
    if (!chars) return str(value).replace(/^\s+/, "");
    let text = str(value);
    while (text.length > 0 && chars.includes(text[0]!)) text = text.slice(1);
    return text;
  },
  rtrim: (value, characters) => {
    const chars = str(characters ?? "");
    if (!chars) return str(value).replace(/\s+$/, "");
    let text = str(value);
    while (text.length > 0 && chars.includes(text.at(-1)!)) text = text.slice(0, -1);
    return text;
  },
  surround: (value, wrapper) => str(wrapper) + str(value) + str(wrapper),
  quote: (value) => `"${str(value)}"`,
  unquote: (value) => str(value).replace(/^["']|["']$/g, ""),
  striptags: (value) => str(value).replaceAll(/<[^>]*>/g, ""),
  words: (value, delimiter) =>
    str(value).trim() === ""
      ? []
      : str(value).trim().split(delimiter === undefined ? /\s+/ : str(delimiter)),
  initials: (value) =>
    str(value)
      .split(/\s+/)
      .filter(Boolean)
      .map((word) => word[0]!.toUpperCase())
      .join(""),
  titleize: (value) =>
    str(value).replaceAll(/(?:^|\s)\S/g, (char) => char.toUpperCase()),
  camelize: (value) =>
    str(value).replaceAll(/[-_\s]+(.)?/g, (_, char: string | undefined) =>
      char ? char.toUpperCase() : "",
    ),
  underscored: (value) =>
    str(value)
      .replaceAll(/([a-z\d])([A-Z]+)/g, "$1_$2")
      .replaceAll(/[-\s]+/g, "_")
      .toLowerCase(),
  dasherize: (value) =>
    str(value)
      .replaceAll(/([a-z\d])([A-Z]+)/g, "$1-$2")
      .replaceAll(/[_\s]+/g, "-")
      .toLowerCase(),
  classify: (value) => {
    const camel = str(value).replaceAll(/[-_\s]+(.)?/g, (_, char: string | undefined) =>
      char ? char.toUpperCase() : "",
    );
    return camel.charAt(0).toUpperCase() + camel.slice(1);
  },
  humanize: (value) => {
    const text = str(value)
      .replaceAll(/([a-z\d])([A-Z]+)/g, "$1 $2")
      .replaceAll(/[-_]+/g, " ")
      .trim()
      .toLowerCase();
    return text.charAt(0).toUpperCase() + text.slice(1);
  },
  predecessor: (value) => {
    const text = str(value);
    return text === "" ? "" : text.slice(0, -1) + String.fromCharCode(text.charCodeAt(text.length - 1) - 1);
  },
  successor: (value) => {
    const text = str(value);
    return text === "" ? "" : text.slice(0, -1) + String.fromCharCode(text.charCodeAt(text.length - 1) + 1);
  },
  levenshtein: (a, b) => {
    const s = str(a), t = str(b);
    const previous = Array.from({ length: t.length + 1 }, (_, i) => i);
    for (let i = 0; i < s.length; i++) {
      let diagonal = previous[0]!;
      previous[0] = i + 1;
      for (let j = 0; j < t.length; j++) {
        const above = previous[j + 1]!;
        previous[j + 1] = Math.min(above + 1, previous[j]! + 1, diagonal + (s[i] === t[j] ? 0 : 1));
        diagonal = above;
      }
    }
    return previous[t.length]!;
  },

  // ---- numbers long tail ----
  sign: (value) => Math.sign(num(value)),
  exp: (value) => Math.exp(num(value)),
  log: (value) => Math.log(num(value)),
  log10: (value) => Math.log10(num(value)),
  log2: (value) => Math.log2(num(value)),
  trunc: (value) => Math.trunc(num(value)),
  clamp: (value, low, high) => Math.min(num(high), Math.max(num(low), num(value))),
  mod: (a, b) => (num(b) === 0 ? null : num(a) % num(b)),
  iseven: (value) => num(value) % 2 === 0,
  isodd: (value) => Math.abs(num(value) % 2) === 1,
  tonumber: (value) => {
    const parsed = Number(str(value).replace(",", "."));
    return Number.isFinite(parsed) ? parsed : null;
  },
  hypot: (...args) => Math.hypot(...args.map(num)),
  cbrt: (value) => Math.cbrt(num(value)),
  square: (value) => num(value) ** 2,
  cube: (value) => num(value) ** 3,
  ceilto: (value, step) => (num(step) === 0 ? num(value) : Math.ceil(num(value) / num(step)) * num(step)),
  floorto: (value, step) => (num(step) === 0 ? num(value) : Math.floor(num(value) / num(step)) * num(step)),

  // ---- logic / type checks ----
  xor: (a, b) => bool(a) !== bool(b),
  isnumber: (value) => typeof value === "number" && Number.isFinite(value),
  istext: (value) => typeof value === "string",
  isarray: (value) => Array.isArray(value),
  isbool: (value) => typeof value === "boolean",
  switch: (...args) => {
    const [subject, ...rest] = args;
    const pairs = rest.length % 2 === 0 ? rest : rest.slice(0, -1);
    for (let i = 0; i < pairs.length; i += 2) {
      if (str(subject) === str(pairs[i])) return pairs[i + 1] ?? null;
    }
    return rest.length % 2 === 1 ? rest.at(-1)! : null;
  },

  // ---- dates long tail ----
  hour: (value) => date(value).getUTCHours(),
  minute: (value) => date(value).getUTCMinutes(),
  second: (value) => date(value).getUTCSeconds(),
  quarter: (value) => Math.floor(date(value).getUTCMonth() / 3) + 1,
  /** Week of the year, ISO 8601 (Monday-start). See also `isoweeknumber`. */
  weeknumber: (value) => isoWeek(date(value)),
  daysinmonth: (value) => {
    const d = date(value);
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  },
  isweekend: (value) => [0, 6].includes(date(value).getUTCDay()),
  startofmonth: (value) =>
    isoDate(new Date(Date.UTC(date(value).getUTCFullYear(), date(value).getUTCMonth(), 1))),
  endofmonth: (value) =>
    isoDate(new Date(Date.UTC(date(value).getUTCFullYear(), date(value).getUTCMonth() + 1, 0))),
  timestamp: (value) => Math.floor(date(value).getTime() / 1000),
  fromtimestamp: (value) => isoDateTime(new Date(num(value) * 1000)),
  formatdate: (value, style) => {
    const d = date(value);
    if (Number.isNaN(d.getTime())) return "";
    return new Intl.DateTimeFormat("en", {
      dateStyle: (["short", "medium", "long", "full"].includes(str(style)) ? str(style) : "medium") as
        | "short" | "medium" | "long" | "full",
    }).format(d);
  },
  age: (value) => {
    const born = date(value);
    const now = new Date();
    let years = now.getUTCFullYear() - born.getUTCFullYear();
    if (
      now.getUTCMonth() < born.getUTCMonth() ||
      (now.getUTCMonth() === born.getUTCMonth() && now.getUTCDate() < born.getUTCDate())
    )
      years--;
    return years;
  },

  // ---- arrays long tail ----
  sortasc: (value) => {
    const list = arr(value);
    return list.every((item) => typeof item === "number")
      ? [...(list as number[])].sort((a, b) => a - b)
      : list.map(str).sort();
  },
  sortdesc: (value) => {
    const list = arr(value);
    return list.every((item) => typeof item === "number")
      ? [...(list as number[])].sort((a, b) => b - a)
      : list.map(str).sort().reverse();
  },
  reversearray: (value) => [...arr(value)].reverse(),
  slicearray: (value, start, end) =>
    arr(value).slice(num(start), end === undefined ? undefined : num(end)),
  nth: (value, index) => arr(value)[num(index)] ?? null,
  indexin: (value, needle) => arr(value).map(str).indexOf(str(needle)),
  without: (value, ...exclude) => {
    const excluded = new Set(exclude.map(str));
    return arr(value).filter((item) => !excluded.has(str(item)));
  },
  union: (...args) => [...new Set(args.flatMap(arr).map(str))],
  intersection: (a, b) => {
    const other = new Set(arr(b).map(str));
    return [...new Set(arr(a).map(str))].filter((item) => other.has(item));
  },
  flatten: (value) => arr(value).flatMap((item) => (Array.isArray(item) ? item : [item])),
  compact: (value) =>
    arr(value).filter((item) => item !== null && item !== undefined && str(item) !== ""),

  // ---- geodata (values are {lat,lng} objects from field-geo) ----
  distance: (a, b) => {
    const pointOf = (value: Value) => {
      const candidate = value as { lat?: unknown; lng?: unknown } | null;
      return candidate && typeof candidate.lat === "number" && typeof candidate.lng === "number"
        ? { lat: candidate.lat, lng: candidate.lng }
        : null;
    };
    const p1 = pointOf(a), p2 = pointOf(b);
    if (!p1 || !p2) return null;
    const rad = (deg: number) => (deg * Math.PI) / 180;
    const dLat = rad(p2.lat - p1.lat), dLng = rad(p2.lng - p1.lng);
    const h =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(rad(p1.lat)) * Math.cos(rad(p2.lat)) * Math.sin(dLng / 2) ** 2;
    return Math.round(2 * 6371 * Math.asin(Math.sqrt(h)) * 1000) / 1000; // km
  },
  latof: (value) => {
    const candidate = value as { lat?: unknown } | null;
    return candidate && typeof candidate.lat === "number" ? candidate.lat : null;
  },
  lngof: (value) => {
    const candidate = value as { lng?: unknown } | null;
    return candidate && typeof candidate.lng === "number" ? candidate.lng : null;
  },

  // ---- money ----
  vat: (amount, rate) => Math.round(num(amount) * num(rate)) / 100,
  withvat: (amount, rate) => Math.round(num(amount) * (100 + num(rate))) / 100,
  withoutvat: (amount, rate) =>
    num(rate) === -100 ? null : Math.round((num(amount) / (100 + num(rate))) * 100 * 100) / 10000,
  roundmoney: (value) => Math.round(num(value) * 100) / 100,
  formatmoney: (amount, code) => {
    try {
      return new Intl.NumberFormat("en", {
        style: "currency",
        currency: str(code || "EUR"),
      }).format(num(amount));
    } catch {
      return `${num(amount).toFixed(2)} ${str(code)}`;
    }
  },

  // ---- objects ----
  getfield: (value, key) => {
    const candidate = value as Record<string, Value> | null;
    return candidate && typeof candidate === "object" && !Array.isArray(candidate)
      ? (candidate[str(key)] ?? null)
      : null;
  },
  haskey: (value, key) =>
    typeof value === "object" && value !== null && !Array.isArray(value) && str(key) in value,
  keys: (value) =>
    typeof value === "object" && value !== null && !Array.isArray(value) ? Object.keys(value) : [],
};

/**
 * The whole function library, by name.
 *
 * Mutable on purpose: `registerFormulaFunctions()` writes plugin-contributed
 * functions into this same object, so there is ONE lookup path and one list —
 * the function picker and the NL→formula prompt (which reads `Object.keys`)
 * pick up addon functions with no extra wiring.
 */
export const FUNCTIONS: Record<string, FormulaFn> = {
  ...CORE_FUNCTIONS,
  ...TEXT_FUNCTIONS,
  ...MATH_FUNCTIONS,
  ...DATE_FUNCTIONS,
  ...ROLLUP_FUNCTIONS,
  ...FINANCE_FUNCTIONS,
  ...ENCODING_FUNCTIONS,
};

/** Names the evaluator handles itself; a plugin must not shadow them. */
const RESERVED_NAMES = new Set([
  "parent",
  "ref",
  "refs",
  "backlinks",
  "iferror",
  "iserror",
  "ifs",
]);

/** Help text for plugin-contributed functions, exposed to the AI prompt/UI. */
const pluginHelp = new Map<string, NonNullable<FormulaFunctionPlugin["help"]>>();

/**
 * Add functions contributed through `PluginManifest.functions`.
 *
 * Called once at boot with `registry.listFunctions()`. Collisions throw rather
 * than overwrite: silently shadowing `sum` from an addon would change every
 * existing stored value in an app the addon's author never saw.
 */
export function registerFormulaFunctions(functions: FormulaFunctionPlugin[]): void {
  for (const definition of functions) {
    const name = definition.name.toLowerCase();
    if (!/^[a-z][a-z0-9_]*$/.test(name)) {
      throw new Error(`Formula function "${definition.name}" is not a valid identifier`);
    }
    if (RESERVED_NAMES.has(name)) {
      throw new Error(`Formula function "${name}" is reserved by the evaluator`);
    }
    if (name in FUNCTIONS) {
      throw new Error(`Formula function "${name}" already exists`);
    }
    const [min, max] = definition.arity ?? [];
    FUNCTIONS[name] = (...args) => {
      if (min !== undefined && args.length < min) {
        throw new Error(`${name}() needs at least ${min} argument(s)`);
      }
      if (max !== undefined && args.length > max) {
        throw new Error(`${name}() takes at most ${max} argument(s)`);
      }
      return definition.fn(...args);
    };
    if (definition.help) pluginHelp.set(name, definition.help);
  }
}

/**
 * Every name a formula may call, including the special forms the evaluator
 * handles itself.
 *
 * `Object.keys(FUNCTIONS)` alone is NOT the list: the cross-entry accessors and
 * the error forms are lazy and never enter the map, so anything driving a
 * picker or an AI prompt from the map alone would advertise the library as
 * lacking exactly the features that make it useful on this platform.
 */
export function functionNames(): string[] {
  return [...Object.keys(FUNCTIONS), ...RESERVED_NAMES].sort();
}

/** Help entry for a function, when one was supplied by a plugin. */
export function functionHelp(name: string): FormulaFunctionPlugin["help"] {
  return pluginHelp.get(name.toLowerCase());
}

// ---------------------------------------------------------------------------
// Evaluation
// ---------------------------------------------------------------------------

/** Cross-entry data resolved by the host before evaluation. */
export interface EvalContext {
  parent?: Record<string, Value>;
  refs?: Record<string, Record<string, Value> | Record<string, Value>[]>;
  /** Records elsewhere referencing this entry, keyed by their relation field id. */
  backlinks?: Record<string, Record<string, Value>[]>;
}

interface EvalEnv {
  data: Record<string, Value>;
  ctx?: EvalContext;
}

function evaluateNode(node: Node, env: EvalEnv): Value {
  const { data } = env;
  switch (node.kind) {
    case "literal":
      return node.value;
    case "field":
      return data[node.field] ?? null;
    case "unary":
      return -num(evaluateNode(node.operand, env));
    case "binary": {
      const left = evaluateNode(node.left, env);
      const right = evaluateNode(node.right, env);
      switch (node.op) {
        case "+":
          return typeof left === "string" || typeof right === "string"
            ? str(left) + str(right)
            : num(left) + num(right);
        // `&` always concatenates, whatever the operand types — that is the
        // whole reason it exists next to `+`, which adds when both sides are
        // numbers.
        case "&": return str(left) + str(right);
        case "^": return num(left) ** num(right);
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
      // ---- lazy special forms ----
      // These CANNOT be ordinary registry entries: arguments are evaluated
      // eagerly before a function is entered, so `iferror(1/0, 0)` would blow
      // up on the way in and never reach the handler. They are the only way an
      // author can contain an error instead of letting "#ERR: …" propagate into
      // every downstream formula and into exports.
      if (node.name === "iferror" || node.name === "iserror") {
        let failed = false;
        let result: Value = null;
        try {
          result = evaluateNode(node.args[0]!, env);
          // A referenced column may already hold a stored #ERR: value; treat
          // that as an error too, or errors leak one column at a time.
          failed = typeof result === "string" && result.startsWith("#ERR:");
        } catch {
          failed = true;
        }
        if (node.name === "iserror") return failed;
        if (!failed) return result;
        return node.args[1] === undefined ? null : evaluateNode(node.args[1], env);
      }
      if (node.name === "ifs") {
        // ifs(cond1, val1, cond2, val2, …, fallback?) — only the branch that
        // wins is evaluated, so `ifs({{qty}} > 0, {{total}} / {{qty}}, 0)`
        // does not divide by zero on the way past.
        for (let i = 0; i + 1 < node.args.length; i += 2) {
          if (bool(evaluateNode(node.args[i]!, env))) return evaluateNode(node.args[i + 1]!, env);
        }
        // An odd trailing argument is the default, as in `switch`.
        return node.args.length % 2 === 1 ? evaluateNode(node.args.at(-1)!, env) : null;
      }

      // Cross-entry functions read the resolved context, not the registry.
      // Field ids are passed as strings: parent("fid"), ref("relFid","fid"),
      // refs("relFid","fid") — refs returns an array for aggregation.
      if (node.name === "parent") {
        const fieldId = str(evaluateNode(node.args[0]!, env));
        return env.ctx?.parent?.[fieldId] ?? null;
      }
      if (node.name === "backlinks") {
        // backlinks("relFieldId","fieldId") — values of fieldId on records
        // that reference this entry through relation field relFieldId.
        const relationFieldId = str(evaluateNode(node.args[0]!, env));
        const targetFieldId = str(evaluateNode(node.args[1]!, env));
        const list = env.ctx?.backlinks?.[relationFieldId] ?? [];
        return list.map((record) => record[targetFieldId] ?? null);
      }
      if (node.name === "ref" || node.name === "refs") {
        const relationFieldId = str(evaluateNode(node.args[0]!, env));
        const targetFieldId = str(evaluateNode(node.args[1]!, env));
        const resolved = env.ctx?.refs?.[relationFieldId];
        if (node.name === "ref") {
          if (!resolved || Array.isArray(resolved)) return null;
          return resolved[targetFieldId] ?? null;
        }
        const list = Array.isArray(resolved) ? resolved : resolved ? [resolved] : [];
        return list.map((record) => record[targetFieldId] ?? null);
      }
      const fn = FUNCTIONS[node.name];
      if (!fn) throw new Error(`unknown function "${node.name}"`);
      return fn(...node.args.map((arg) => evaluateNode(arg, env)));
    }
  }
}

const astCache = new Map<string, Node>();

/** Parse formula text into the tree that gets stored. Throws on a syntax error. */
export function parseFormula(text: string): FormulaNode {
  let ast = astCache.get(text);
  if (!ast) {
    ast = parse(tokenize(text));
    if (astCache.size > 1000) astCache.clear();
    astCache.set(text, ast);
  }
  return ast;
}

/** What a caller may hand to `evaluateFormula`. */
export type Formula = string | FormulaAst | FormulaNode;

/** Resolve any accepted spelling to a node, or throw with a usable message. */
function nodeOf(formula: Formula): FormulaNode {
  if (typeof formula === "string") return parseFormula(formula);
  if ("v" in formula) {
    // A stored envelope: validate rather than trust. The JSON came from a
    // database row or an API client, so its shape is not guaranteed by types.
    const validated = readFormulaAst(formula);
    if (!validated) throw new Error("stored formula is not a valid formula tree");
    return validated.root;
  }
  return formula;
}

/**
 * Evaluate a formula against entry data. Errors return an error string.
 *
 * Accepts the stored JSON tree (the canonical form) or formula text, so the
 * text editor, the node editor and older text-only configs all run through one
 * evaluator rather than one path per spelling.
 */
export function evaluateFormula(
  formula: Formula,
  data: Record<string, Value>,
  ctx?: EvalContext,
): Value {
  try {
    return evaluateNode(nodeOf(formula), { data, ctx });
  } catch (error) {
    return `#ERR: ${error instanceof Error ? error.message : String(error)}`;
  }
}

/**
 * Does a formula call any of these functions?
 *
 * Walks the tree rather than matching text. A regex over the source used to be
 * enough when text was the only spelling; now that a formula can be stored as
 * JSON, a text-only check would report `false` for every graphically-built
 * formula — so the host would skip resolving the cross-entry context and every
 * `backlinks()` would silently evaluate to an empty list.
 *
 * A formula that will not parse cannot call anything, so it answers false; it
 * is going to yield `#ERR:` on evaluation anyway.
 */
export function formulaCalls(formula: Formula, names: readonly string[]): boolean {
  const wanted = new Set(names);
  try {
    return walkFormula(nodeOf(formula)).some(
      (node) => node.kind === "call" && wanted.has(node.name),
    );
  } catch {
    return false;
  }
}

const CROSS_ENTRY_FUNCTIONS = ["parent", "ref", "refs", "backlinks"] as const;

/** True when a formula uses cross-entry functions (needs a resolved context). */
export function usesCrossEntryData(formula: Formula): boolean {
  return formulaCalls(formula, CROSS_ENTRY_FUNCTIONS);
}

/** True when a formula uses backlinks() (needs the reverse-reference resolve). */
export function usesBacklinks(formula: Formula): boolean {
  return formulaCalls(formula, ["backlinks"]);
}

/** Field ids a formula reads — its dependency set. */
export function formulaFields(formula: Formula): string[] {
  try {
    return fieldsUsed(nodeOf(formula));
  } catch {
    return [];
  }
}
