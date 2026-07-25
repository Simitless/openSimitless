/**
 * The function catalogue — names grouped for humans, for the graphical
 * editor's picker and the text editor's autocomplete.
 *
 * Deliberately DATA ONLY, with no import of the function library: the client
 * bundle needs the list but must not pull in the implementations (the encoding
 * group uses `node:crypto`). The server-side test in `catalog.test.ts` asserts
 * this list and the registered `FUNCTIONS` map stay in lockstep, so the picker
 * cannot silently lag the library.
 *
 * Signatures are given for functions whose argument shape is not obvious from
 * the name; the picker falls back to `name(…)` otherwise. Cross-entry and
 * error forms carry signatures always, because their quoted-id arguments are
 * the thing people get wrong.
 */

export interface FunctionCategory {
  key: string;
  label: string;
  names: string[];
}

export const FUNCTION_CATEGORIES: FunctionCategory[] = [
  {
    key: "data",
    label: "Related records",
    names: ["parent", "ref", "refs", "backlinks"],
  },
  {
    key: "logic",
    label: "Logic & errors",
    names: [
      "if", "ifs", "switch", "and", "or", "not", "xor", "coalesce", "iferror", "iserror",
      "isblank", "isempty", "isnumber", "istext", "isbool", "isarray", "iseven", "isodd",
    ],
  },
  {
    key: "math",
    label: "Maths",
    names: [
      "abs", "round", "roundup", "rounddown", "mround", "ceil", "ceilto", "floor", "floorto",
      "int", "trunc", "sign", "mod", "quotient", "clamp", "sqrt", "cbrt", "square", "cube",
      "pow", "exp", "hypot", "log", "log2", "log10", "gcd", "lcm", "factorial", "combin",
      "permut", "sumsq", "tonumber",
    ],
  },
  {
    key: "trig",
    label: "Trigonometry",
    names: [
      "sin", "cos", "tan", "asin", "acos", "atan", "atan2", "sinh", "cosh", "tanh",
      "degrees", "radians", "pi", "e",
    ],
  },
  {
    key: "aggregate",
    label: "Aggregate & statistics",
    names: [
      "sum", "avg", "min", "max", "count", "counta", "countblank", "countunique", "product",
      "median", "mode", "stdev", "stdevp", "variance", "variancep", "percentile", "quartile",
      "geomean", "harmean",
    ],
  },
  {
    key: "rollup",
    label: "Rollups & lists",
    names: [
      "sumif", "countif", "averageif", "maxif", "minif", "filterby", "sortby", "maxby", "minby",
      "pluck", "groupcount", "any", "every", "none", "lookup", "cumulative", "rank", "sumproduct",
      "sequence", "rangearray", "take", "drop",
    ],
  },
  {
    key: "text",
    label: "Text",
    names: [
      "concat", "concatenate", "join", "textjoin", "upper", "lower", "capitalize", "decapitalize",
      "proper", "titleize", "swapcase", "camelize", "classify", "dasherize", "underscored",
      "humanize", "trim", "ltrim", "rtrim", "clean", "substring", "left", "right", "mid",
      "find", "search", "substitute", "replace", "replaceall", "exact", "length", "len",
      "contains", "includes", "startswith", "endswith", "indexin", "countchar", "chars", "words",
      "splitlines", "initials", "levenshtein", "pad", "lpad", "rpad", "truncate", "chop",
      "repeat", "rept", "surround", "quote", "unquote", "splicetext", "insertinstring",
      "reversetext", "slugify", "striptags", "escapehtml", "unescapehtml", "char", "code",
      "predecessor", "successor",
    ],
  },
  {
    key: "regex",
    label: "Patterns (regex)",
    names: ["regexmatch", "regexextract", "regexreplace", "regexsplit"],
  },
  {
    key: "date",
    label: "Dates & time",
    names: [
      "now", "today", "date", "datetime", "time", "datevalue", "year", "quarter", "month",
      "day", "hour", "minute", "second", "weekday", "weeknumber", "isoweeknumber", "dayofyear",
      "daysinmonth", "dayname", "monthname", "dateadd", "datediff", "formatdate", "timestamp",
      "fromtimestamp", "age", "startofday", "endofday", "startofweek", "endofweek",
      "startofmonth", "endofmonth", "startofquarter", "endofquarter", "startofyear", "endofyear",
      "edate", "eomonth", "workdays", "workday", "isworkday", "isweekend", "isleapyear",
      "isdate", "isfuture", "ispast",
    ],
  },
  {
    key: "money",
    label: "Money & finance",
    names: [
      "percent", "formatmoney", "roundmoney", "vat", "withvat", "withoutvat",
      "pmt", "fv", "pv", "rate", "nper", "ipmt", "ppmt", "npv", "irr", "xnpv",
      "sln", "syd", "ddb",
    ],
  },
  {
    key: "array",
    label: "Arrays & objects",
    names: [
      "first", "last", "nth", "unique", "compact", "flatten", "sortasc", "sortdesc",
      "reversearray", "slicearray", "union", "intersection", "without", "keys", "haskey",
      "getfield",
    ],
  },
  {
    key: "geo",
    label: "Geodata",
    names: ["distance", "bearing", "midpoint", "withinradius", "latof", "lngof"],
  },
  {
    key: "encoding",
    label: "Encoding & validation",
    names: [
      "encodeurl", "decodeurl", "base64encode", "base64decode", "md5", "sha1", "sha256",
      "jsonparse", "jsonstringify", "isjson", "isemail", "isurl", "isphone", "tobase",
      "frombase", "bitand", "bitor", "bitxor", "bitshiftleft", "bitshiftright",
    ],
  },
  {
    key: "language",
    label: "Language",
    names: ["sentiment", "sentimentlabel"],
  },
];

/** Signatures where the argument shape is not guessable from the name. */
export const FUNCTION_SIGNATURES: Record<string, string> = {
  parent: 'parent("fieldId")',
  ref: 'ref("relationFieldId", "fieldId")',
  refs: 'refs("relationFieldId", "fieldId")',
  backlinks: 'backlinks("relationFieldId", "fieldId")',
  if: "if(condition, then, else)",
  ifs: "ifs(cond1, value1, cond2, value2, …, default)",
  iferror: "iferror(value, fallback)",
  iserror: "iserror(value)",
  switch: "switch(subject, match1, value1, …, default)",
  coalesce: "coalesce(a, b, …)",
  round: "round(value, digits)",
  clamp: "clamp(value, low, high)",
  substring: "substring(text, start, length) — 0-based",
  mid: "mid(text, start, length) — 1-based, as in Excel",
  find: 'find(needle, haystack, from) — case-sensitive, 1-based',
  search: 'search(needle, haystack, from) — case-insensitive',
  substitute: 'substitute(text, old, new, occurrence)',
  replace: "replace(text, start, count, new) — 1-based",
  sumif: 'sumif(list, ">", 100) or sumif(list, ">100")',
  countif: 'countif(list, "paid")',
  averageif: 'averageif(list, ">", 100)',
  filterby: 'filterby(list, ">", 100)',
  sortby: 'sortby(list, key, "desc")',
  lookup: "lookup(needle, keys, values)",
  percentile: "percentile(values, 0.9)",
  quartile: "quartile(values, 0–4)",
  dateadd: 'dateadd(date, amount, "day"|"week"|"hour"…)',
  datediff: 'datediff(from, to, "day")',
  date: "date(year, month, day)",
  datetime: "datetime(year, month, day, hour, minute)",
  time: "time(hours, minutes, seconds)",
  workdays: "workdays(from, to, holidays)",
  workday: "workday(from, n, holidays)",
  startofweek: "startofweek(date, 1=Mon|0=Sun)",
  edate: "edate(date, months)",
  eomonth: "eomonth(date, months)",
  formatdate: 'formatdate(date, "short"|"medium"|"long"|"full")',
  pmt: "pmt(rate, nper, pv, fv, type)",
  fv: "fv(rate, nper, pmt, pv, type)",
  pv: "pv(rate, nper, pmt, fv, type)",
  nper: "nper(rate, pmt, pv, fv, type)",
  rate: "rate(nper, pmt, pv, fv, type, guess)",
  ipmt: "ipmt(rate, period, nper, pv, fv, type)",
  ppmt: "ppmt(rate, period, nper, pv, fv, type)",
  npv: "npv(rate, flow1, flow2, …)",
  irr: "irr(cashflows)",
  xnpv: "xnpv(rate, cashflows, dates)",
  sln: "sln(cost, salvage, life)",
  syd: "syd(cost, salvage, life, period)",
  ddb: "ddb(cost, salvage, life, period, factor)",
  vat: "vat(amount, ratePercent)",
  withvat: "withvat(amount, ratePercent)",
  withoutvat: "withoutvat(amountInclVat, ratePercent)",
  regexextract: "regexextract(text, pattern, group)",
  regexreplace: "regexreplace(text, pattern, replacement)",
  getfield: 'getfield(object, "key")',
  distance: "distance(pointA, pointB) — km",
  withinradius: "withinradius(pointA, pointB, km)",
  tobase: "tobase(number, radix 2–36)",
  frombase: 'frombase("ff", 16)',
  pad: "pad(text, length, padding)",
  truncate: "truncate(text, maxLength)",
  levenshtein: "levenshtein(a, b) — edit distance",
  sequence: "sequence(count, start, step)",
  rangearray: "rangearray(from, to, step)",
};

/** Signature for the picker: the curated one, or a generic fallback. */
export function signatureOf(name: string): string {
  return FUNCTION_SIGNATURES[name] ?? `${name}(…)`;
}

/** Every catalogued name, for coverage checks and autocomplete. */
export function catalogNames(): string[] {
  return FUNCTION_CATEGORIES.flatMap((category) => category.names);
}
