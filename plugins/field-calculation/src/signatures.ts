/**
 * What every formula function accepts and what it yields.
 *
 * The library was ported from a pre-TypeScript engine, so until now the only
 * record of a function's shape was its implementation and, for about a quarter
 * of them, a prose signature written for the picker. That left three holes:
 * an author calling `left("abc")` got `""` instead of "left() needs 2
 * arguments"; `round("abc")` returned 0, a wrong answer wearing the costume of
 * a right one; and nothing could say what a formula *returns*, which is what a
 * calculation field needs in order to declare its own type
 * (docs/DESIGN-FIELD-TYPES.md §3b).
 *
 * This table closes all three. It is deliberately a compact DSL rather than
 * nested objects: 285 entries have to stay readable, and a reviewer should be
 * able to check a line against the function's documentation without decoding
 * punctuation.
 *
 *     "text, number? -> text"     a required text, an optional number
 *     "...numlist -> number"      variadic; each argument a number or a list
 *     "-> date"                   takes nothing
 *
 * A malformed entry throws at module load, so a typo here fails the build
 * rather than degrading one function at runtime.
 *
 * ## What "checking" means, and what it deliberately does not
 *
 * Formulas are authored by people who are not programmers, so the engine
 * coerces rather than type-errors: `sum("3", 4)` is 7, and that is a feature,
 * not an accident (see `values.ts`). Type checking here does NOT undo that. It
 * separates two things that were previously the same:
 *
 * - **coercible** — `"3"` for a number, `"2026-01-01"` for a date, a blank
 *   cell for anything. Passes, exactly as before.
 * - **not coercible** — `"abc"` for a number, `{}` for text. Today these
 *   silently become `0` and `"[object Object]"`. They now say so.
 *
 * Blank is always allowed, everywhere. An empty cell is not a type error; it
 * is the normal state of a row someone has not finished filling in.
 */

/**
 * The type vocabulary. Small on purpose — these are the distinctions the
 * evaluator can actually enforce against JSONB values, not a type system.
 */
export type FormulaType =
  /** A number, or text that reads as one. Blank counts. */
  | "number"
  /**
   * A number, or a list of them. The statistical functions accept both
   * `median(1,2,3)` and `median(backlinks(…))`, and on this platform the list
   * form is the common one.
   */
  | "numlist"
  /** Text, or anything with an unambiguous text spelling. Rejects objects. */
  | "text"
  /** Truthiness. Everything has some, so nothing is rejected. */
  | "bool"
  /** A date: an ISO string, a timestamp, or anything `Date` parses. */
  | "date"
  /** A list. A scalar is treated as a one-element list, so nothing is rejected. */
  | "list"
  /** A plain object — `{lat,lng}` from field-geo, a parsed JSON blob. */
  | "object"
  /** Unconstrained, either because the function inspects the raw value
   *  (`isnumber`, `isdate`) or because it genuinely passes anything through
   *  (`if`, `coalesce`). */
  | "any";

const TYPES = new Set<string>([
  "number",
  "numlist",
  "text",
  "bool",
  "date",
  "list",
  "object",
  "any",
]);

/** A function's parsed shape. */
export interface FormulaSignature {
  /** Positional parameters, in order. */
  args: readonly FormulaType[];
  /** How many trailing entries of `args` may be omitted. */
  optional: number;
  /** The type of the variadic tail, when there is one. */
  rest?: FormulaType;
  /** What the function yields. `null` is always additionally possible. */
  returns: FormulaType;
  /** The spelling this was parsed from, for error messages and the picker. */
  spec: string;
}

function asType(token: string, spec: string): FormulaType {
  if (!TYPES.has(token)) throw new Error(`unknown type "${token}" in signature "${spec}"`);
  return token as FormulaType;
}

/** Parse one `"a, b? -> c"` spelling. Throws on anything malformed. */
export function parseSignature(spec: string): FormulaSignature {
  const halves = spec.split("->");
  if (halves.length !== 2) throw new Error(`signature "${spec}" needs exactly one "->"`);
  const returns = asType(halves[1]!.trim(), spec);
  const tokens = halves[0]!
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

  const args: FormulaType[] = [];
  let optional = 0;
  let rest: FormulaType | undefined;
  for (const token of tokens) {
    if (rest !== undefined) throw new Error(`"${spec}": nothing may follow a "..." parameter`);
    if (token.startsWith("...")) {
      rest = asType(token.slice(3), spec);
      continue;
    }
    if (token.endsWith("?")) {
      args.push(asType(token.slice(0, -1), spec));
      optional++;
      continue;
    }
    if (optional > 0) throw new Error(`"${spec}": a required parameter follows an optional one`);
    args.push(asType(token, spec));
  }
  return { args, optional, rest, returns, spec };
}

/**
 * Every function's shape, grouped as the library is.
 *
 * Two conventions worth knowing while reading:
 *
 * - **`date` in, text out.** Date functions return ISO strings, not `Date`
 *   objects, because that is what gets stored. `-> date` therefore means "an
 *   ISO date or datetime string".
 * - **`numlist` marks the statistical shape.** Wherever you see it, both
 *   `f(1,2,3)` and `f(someList)` are intended.
 */
const SPECS: Record<string, string> = {
  // ---- text ----
  concat: "...any -> text",
  concatenate: "...any -> text",
  join: "text, ...any -> text",
  textjoin: "text, ...any -> text",
  upper: "text -> text",
  lower: "text -> text",
  proper: "text -> text",
  capitalize: "text -> text",
  decapitalize: "text -> text",
  swapcase: "text -> text",
  titleize: "text -> text",
  camelize: "text -> text",
  classify: "text -> text",
  underscored: "text -> text",
  dasherize: "text -> text",
  humanize: "text -> text",
  slugify: "text -> text",
  trim: "text -> text",
  clean: "text -> text",
  ltrim: "text, text? -> text",
  rtrim: "text, text? -> text",
  length: "any -> number",
  len: "any -> number",
  replaceall: "text, text, text -> text",
  includes: "text, text -> bool",
  startswith: "text, text -> bool",
  endswith: "text, text -> bool",
  truncate: "text, number -> text",
  reversetext: "text -> text",
  sentiment: "text -> number",
  sentimentlabel: "text -> text",
  chars: "text -> list",
  countchar: "text, text -> number",
  escapehtml: "text -> text",
  unescapehtml: "text -> text",
  striptags: "text -> text",
  insertinstring: "text, number, text -> text",
  splicetext: "text, number, number, text? -> text",
  isblank: "any -> bool",
  splitlines: "text -> list",
  chop: "text, number -> list",
  pad: "text, number, text? -> text",
  lpad: "text, number, text? -> text",
  rpad: "text, number, text? -> text",
  repeat: "text, number -> text",
  rept: "text, number -> text",
  surround: "text, text -> text",
  quote: "text -> text",
  unquote: "text -> text",
  words: "text, text? -> list",
  initials: "text -> text",
  predecessor: "text -> text",
  successor: "text -> text",
  levenshtein: "text, text -> number",

  // ---- substrings (0-based platform names, 1-based Excel names) ----
  substring: "text, number, number? -> text",
  left: "text, number? -> text",
  right: "text, number? -> text",
  mid: "text, number, number? -> text",
  find: "text, text, number? -> number",
  search: "text, text, number? -> number",
  substitute: "text, text, text, number? -> text",
  replace: "text, number, number, text -> text",
  exact: "text, text -> bool",

  // ---- regex (ReDoS-guarded; an unsafe pattern yields "no match") ----
  regexmatch: "text, text -> bool",
  regexextract: "text, text, number? -> text",
  regexreplace: "text, text, text -> text",
  regexsplit: "text, text -> list",

  // ---- character codes ----
  char: "number -> text",
  code: "text -> number",

  // ---- arithmetic ----
  abs: "number -> number",
  sign: "number -> number",
  round: "number, number? -> number",
  roundup: "number, number? -> number",
  rounddown: "number, number? -> number",
  ceil: "number -> number",
  floor: "number -> number",
  ceilto: "number, number -> number",
  floorto: "number, number -> number",
  mround: "number, number -> number",
  int: "number -> number",
  trunc: "number -> number",
  sqrt: "number -> number",
  cbrt: "number -> number",
  square: "number -> number",
  cube: "number -> number",
  pow: "number, number -> number",
  exp: "number -> number",
  log: "number -> number",
  log10: "number -> number",
  log2: "number -> number",
  mod: "number, number -> number",
  quotient: "number, number -> number",
  clamp: "number, number, number -> number",
  percent: "number, number -> number",
  hypot: "...numlist -> number",
  tonumber: "any -> number",
  iseven: "number -> bool",
  isodd: "number -> bool",
  gcd: "...numlist -> number",
  lcm: "...numlist -> number",
  factorial: "number -> number",
  combin: "number, number -> number",
  permut: "number, number -> number",

  // ---- trigonometry (radians, Excel convention) ----
  sin: "number -> number",
  cos: "number -> number",
  tan: "number -> number",
  asin: "number -> number",
  acos: "number -> number",
  atan: "number -> number",
  atan2: "number, number -> number",
  sinh: "number -> number",
  cosh: "number -> number",
  tanh: "number -> number",
  degrees: "number -> number",
  radians: "number -> number",
  pi: "-> number",
  e: "-> number",

  // ---- statistics (each takes loose numbers OR one list) ----
  sum: "...numlist -> number",
  sumsq: "...numlist -> number",
  product: "...numlist -> number",
  avg: "...numlist -> number",
  min: "...numlist -> number",
  max: "...numlist -> number",
  median: "...numlist -> number",
  stdev: "...numlist -> number",
  stdevp: "...numlist -> number",
  variance: "...numlist -> number",
  variancep: "...numlist -> number",
  geomean: "...numlist -> number",
  harmean: "...numlist -> number",
  /** `mode` is the odd one: it works on text too, so it returns `any`. */
  mode: "...any -> any",
  percentile: "numlist, number -> number",
  quartile: "numlist, number -> number",
  counta: "...any -> number",
  countblank: "...any -> number",
  countunique: "...any -> number",

  // ---- logic ----
  if: "any, any, any? -> any",
  and: "...any -> bool",
  or: "...any -> bool",
  not: "any -> bool",
  xor: "any, any -> bool",
  switch: "any, ...any -> any",
  isempty: "any -> bool",
  coalesce: "...any -> any",
  isnumber: "any -> bool",
  istext: "any -> bool",
  isarray: "any -> bool",
  isbool: "any -> bool",

  // ---- dates (in: anything Date parses; out: ISO strings) ----
  now: "-> date",
  today: "-> date",
  date: "number, number, number -> date",
  datetime: "number, number, number, number?, number? -> date",
  time: "number, number, number? -> text",
  datevalue: "any -> date",
  year: "date -> number",
  month: "date -> number",
  day: "date -> number",
  hour: "date -> number",
  minute: "date -> number",
  second: "date -> number",
  weekday: "date -> number",
  quarter: "date -> number",
  weeknumber: "date -> number",
  isoweeknumber: "date -> number",
  dayofyear: "date -> number",
  daysinmonth: "date -> number",
  age: "date -> number",
  timestamp: "date -> number",
  fromtimestamp: "number -> date",
  dateadd: "date, number, text? -> date",
  datediff: "date, date, text? -> number",
  edate: "date, number -> date",
  eomonth: "date, number -> date",
  startofday: "date -> date",
  endofday: "date -> date",
  startofweek: "date, number? -> date",
  endofweek: "date, number? -> date",
  startofmonth: "date -> date",
  endofmonth: "date -> date",
  startofquarter: "date -> date",
  endofquarter: "date -> date",
  startofyear: "date -> date",
  endofyear: "date -> date",
  workdays: "date, date, any? -> number",
  workday: "date, number, any? -> date",
  isworkday: "date, any? -> bool",
  isweekend: "date -> bool",
  dayname: "date, text? -> text",
  monthname: "date, text? -> text",
  formatdate: "date, text? -> text",
  /** `isleapyear` accepts a year number as well as a date, hence `any`. */
  isleapyear: "any -> bool",
  isdate: "any -> bool",
  isfuture: "date, date? -> bool",
  ispast: "date, date? -> bool",

  // ---- lists ----
  count: "list -> number",
  first: "list -> any",
  last: "list -> any",
  nth: "list, number -> any",
  contains: "list, any -> bool",
  indexin: "list, any -> number",
  unique: "list -> list",
  union: "...list -> list",
  intersection: "list, list -> list",
  without: "list, ...any -> list",
  flatten: "list -> list",
  compact: "list -> list",
  sortasc: "list -> list",
  sortdesc: "list -> list",
  reversearray: "list -> list",
  slicearray: "list, number, number? -> list",
  take: "list, number -> list",
  drop: "list, number -> list",
  sequence: "number, number?, number? -> list",
  rangearray: "number, number, number? -> list",

  // ---- rollups over related records ----
  // `key` is optional throughout: the shared `field()` helper has an explicit
  // "no key given" branch that returns the item itself, so `sortby(list)` over
  // a list of scalars is intended rather than tolerated.
  pluck: "list, text? -> list",
  sumif: "list, any, any? -> number",
  countif: "list, any, any? -> number",
  averageif: "list, any, any? -> number",
  maxif: "list, any, any? -> number",
  minif: "list, any, any? -> number",
  filterby: "list, any, any? -> list",
  sortby: "list, text?, text? -> list",
  maxby: "list, text? -> any",
  minby: "list, text? -> any",
  groupcount: "list -> object",
  any: "list, any?, any? -> bool",
  every: "list, any?, any? -> bool",
  none: "list, any?, any? -> bool",
  sumproduct: "numlist, numlist -> number",
  lookup: "any, list, list -> any",
  cumulative: "numlist -> list",
  rank: "number, numlist, text? -> number",

  // ---- encoding and hashing ----
  encodeurl: "text -> text",
  decodeurl: "text -> text",
  base64encode: "text -> text",
  base64decode: "text -> text",
  md5: "text -> text",
  sha1: "text -> text",
  sha256: "text -> text",
  jsonparse: "text -> any",
  jsonstringify: "any, number? -> text",
  isjson: "any -> bool",
  isemail: "text -> bool",
  isurl: "text -> bool",
  isphone: "text -> bool",
  tobase: "number, number -> text",
  frombase: "text, number -> number",
  bitand: "number, number -> number",
  bitor: "number, number -> number",
  bitxor: "number, number -> number",
  bitshiftleft: "number, number -> number",
  bitshiftright: "number, number -> number",

  // ---- geo (values are {lat,lng} objects from field-geo) ----
  // These take `any`, not `object`, and the distinction is deliberate: each one
  // already validates the point itself and answers `null` when handed something
  // that is not one. Declaring `object` would turn "this cell has no location
  // yet" into an error, which is the opposite of what a half-filled row needs.
  // The human signature in catalog.ts still says `distance(pointA, pointB)`.
  distance: "any, any -> number",
  bearing: "any, any -> number",
  midpoint: "any, any -> object",
  withinradius: "any, any, number -> bool",
  latof: "any -> number",
  lngof: "any -> number",

  // ---- money ----
  vat: "number, number -> number",
  withvat: "number, number -> number",
  withoutvat: "number, number -> number",
  roundmoney: "number -> number",
  formatmoney: "number, text? -> text",

  // ---- objects (same reasoning as geo: they answer null, they do not reject) ----
  getfield: "any, text -> any",
  haskey: "any, text -> bool",
  keys: "any -> list",

  // ---- finance (fv/type default to 0, as in Excel) ----
  pmt: "number, number, number, number?, number? -> number",
  fv: "number, number, number, number?, number? -> number",
  pv: "number, number, number, number?, number? -> number",
  nper: "number, number, number, number?, number? -> number",
  rate: "number, number, number, number?, number?, number? -> number",
  ipmt: "number, number, number, number, number?, number? -> number",
  ppmt: "number, number, number, number, number?, number? -> number",
  npv: "number, ...numlist -> number",
  irr: "numlist, number? -> number",
  xnpv: "number, list, list -> number",
  sln: "number, number, number -> number",
  syd: "number, number, number, number -> number",
  ddb: "number, number, number, number, number? -> number",

  // ---- special forms, handled by the evaluator rather than the registry ----
  // Their arguments are NOT evaluated eagerly, which is the whole point of
  // `iferror`; the shapes are recorded here so arity is still enforced and the
  // picker and return-type inference see one complete library.
  parent: "text -> any",
  ref: "text, text -> any",
  refs: "text, text -> list",
  backlinks: "text, text -> list",
  ifs: "...any -> any",
  iferror: "any, any? -> any",
  iserror: "any -> bool",
};

/** Every signature, parsed once. A malformed spelling throws here, at import. */
export const SIGNATURES: Readonly<Record<string, FormulaSignature>> = Object.freeze(
  Object.fromEntries(
    Object.entries(SPECS).map(([name, spec]) => [name, parseSignature(spec)] as const),
  ),
);

/** The declared shape of a function, or undefined for an unknown name. */
export function signatureFor(name: string): FormulaSignature | undefined {
  return SIGNATURES[name.toLowerCase()];
}

/** Smallest and largest argument counts a signature accepts. */
export function arityOf(signature: FormulaSignature): { min: number; max: number } {
  return {
    min: signature.args.length - signature.optional,
    max: signature.rest === undefined ? signature.args.length : Number.POSITIVE_INFINITY,
  };
}

/** The declared type of the nth argument, following the variadic tail past the end. */
export function argTypeAt(signature: FormulaSignature, index: number): FormulaType {
  return signature.args[index] ?? signature.rest ?? "any";
}
