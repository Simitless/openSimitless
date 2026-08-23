import type { FilterTree } from "@simitless/core";
import type { PluginRegistry } from "@simitless/plugin-sdk";
import { matchesFilterTree } from "../entries/evaluateFilter";
import type { FieldRow } from "../entries/validate";

/**
 * Should this step run for this record? — the conditional step, decided.
 *
 * The condition is an ordinary filter tree and it is read by the same
 * evaluator a table's `valFilt` constraint is read by, which is the whole
 * argument for spelling it this way: a maker who has built a view filter has
 * already learned this control, and there is exactly one answer in this
 * codebase to what `gt` means on a date.
 *
 * Three decisions live here rather than in the engine, because each is a
 * judgement about meaning rather than about plumbing.
 */

export interface StepVerdict {
  run: boolean;
  /** Set only when the condition could not be evaluated — a misconfiguration. */
  problem?: string;
}

/** Nothing to check: no condition, or a tree of empty groups. */
export function isAlways(when: FilterTree | undefined): boolean {
  return !when || when.conditions.length === 0;
}

export function stepVerdict(
  when: FilterTree | undefined,
  fields: FieldRow[],
  data: Record<string, unknown>,
  registry: PluginRegistry,
  zone: string,
): StepVerdict {
  // 1. An absent or empty condition means "always". The same reading an empty
  //    filter gets in a view and in a constraint — one form covers both the
  //    conditional and the unconditional step, rather than two that have to be
  //    kept in step.
  if (isAlways(when)) return { run: true };

  const { matches, errors } = matchesFilterTree(fields, when as FilterTree, data, registry, zone);

  // 2. A condition that could not be evaluated does NOT run the step. An
  //    unguarded automation writes records and posts webhooks, so "we could not
  //    check the guard" has to fail closed; the maker is told through the
  //    problem, which the engine logs. This is also what `WHERE` does with
  //    unknown, and matching it means a condition selects the same records
  //    whether it is asked of the database or of a record that is not in it
  //    yet.
  if (errors.length > 0) return { run: false, problem: errors.join("; ") };

  // 3. Otherwise the filter decides, and only `true` runs — three-valued logic
  //    collapses exactly once, inside `matchesFilterTree`.
  return { run: matches };
}
