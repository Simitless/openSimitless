/**
 * ReDoS-safe evaluation of user-authored regular expressions.
 *
 * Two call sites feed this: a field's `config.pattern` constraint, and the
 * `regexmatch`/`regexextract`/`regexreplace`/`regexsplit` formula functions.
 * Both are authored by a schema editor and then run against user-supplied
 * values on EVERY write — including the unauthenticated guest-submit path.
 * `new RegExp(pattern).test(value)` runs synchronously on the event loop, so a
 * catastrophic-backtracking pattern (e.g. `(a+)+$`) plus a crafted value
 * freezes the whole server. Node has no way to time-bound a synchronous regex,
 * so we defend by (1) bounding pattern and input length and (2) refusing to
 * execute patterns whose shape is a classic ReDoS construct.
 *
 * It lives in the SDK rather than in the server so there is exactly ONE copy of
 * this security control — a second, drifting copy in the formula plugin would
 * be worse than none, because it would look guarded.
 */

const MAX_PATTERN_LENGTH = 1000;
const MAX_VALUE_LENGTH = 10_000;

/**
 * Conservative detector for the catastrophic-backtracking shapes that cause
 * ReDoS: a quantifier applied to something that already contains a quantifier
 * (nested quantifiers, `(a+)+`, `(.*)*`, `(\d+)*`…) or a quantified group with
 * an alternation (`(a|a)*`). Not exhaustive, but it rejects the forms that
 * actually blow up exponentially while allowing ordinary anchored patterns.
 */
export function isRiskyRegex(source: string): boolean {
  if (source.length > MAX_PATTERN_LENGTH) return true;
  // A quantifier (* + or {n,}) immediately followed — possibly across a closing
  // group/class — by another quantifier: nested/adjacent unbounded repetition.
  if (/(?:[+*]|\{\d+,\d*\})[)\]]?[+*]/.test(source)) return true;
  // A group containing an alternation and then quantified: (a|a)+, (ab|a)*.
  if (/\([^)]*\|[^)]*\)\s*[*+]/.test(source)) return true;
  return false;
}

/**
 * Test `value` against a user-authored `pattern`. Returns true (constraint
 * satisfied) — never throwing and never running — when the pattern is invalid,
 * risky, or the inputs exceed the safety bounds, so a bad pattern can neither
 * crash nor DoS the request; it simply doesn't constrain.
 */
export function safePatternTest(pattern: string, value: string): boolean {
  if (pattern.length > MAX_PATTERN_LENGTH || value.length > MAX_VALUE_LENGTH) return true;
  if (isRiskyRegex(pattern)) return true;
  try {
    return new RegExp(pattern).test(value);
  } catch {
    // An invalid stored pattern must not block saves — treat as satisfied.
    return true;
  }
}

/**
 * Compile a user-authored pattern for callers that need the `RegExp` itself
 * (extract/replace/split, not just a boolean). Returns `null` — never a
 * `RegExp` and never a throw — when the pattern is invalid, risky or oversized,
 * so every caller has to decide explicitly what "no usable pattern" means for
 * it. `safeRegexInputLimit` is the value length those callers must respect.
 */
export function compileSafeRegex(pattern: string, flags = ""): RegExp | null {
  if (pattern.length > MAX_PATTERN_LENGTH) return null;
  if (isRiskyRegex(pattern)) return null;
  try {
    return new RegExp(pattern, flags);
  } catch {
    return null;
  }
}

export const safeRegexInputLimit = MAX_VALUE_LENGTH;
