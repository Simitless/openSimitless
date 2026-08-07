import { isFilterGroup, type FilterNode, type FilterTree } from "@simitless/core";
import type { PluginRegistry } from "@simitless/plugin-sdk";
import { leafTest, truthAnd, truthOr, type Truth } from "./filterOps";
import type { FieldRow } from "./validate";

/**
 * Does THIS record match that filter? — asked in memory, of a record that may
 * not be in the database yet.
 *
 * The mirror of `translateFilterTree`, and deliberately the same shape: walk
 * the tree, combine children with all/any, dispatch each leaf. The leaf is
 * where the meaning lives and neither file owns it — both call into
 * `filterOps.ts`, which carries one entry per operator with the SQL and the
 * in-memory spelling side by side, and the long note explaining why a second
 * implementation of "what `eq` means" would be a silent bug rather than a loud
 * one.
 *
 * The combiners are three-valued, like SQL's. `WHERE a AND b` with `b` unknown
 * drops the row, and so does `WHERE NOT (a AND b)` — collapsing unknown to
 * false one level too early gets the negations backwards. Unknown collapses
 * exactly once, in {@link matchesFilterTree}, where `WHERE` collapses it.
 */
export function evaluateFilterTree(
  fields: FieldRow[],
  tree: FilterTree,
  data: Record<string, unknown>,
  registry: PluginRegistry,
  requestZone = "UTC",
): { truth: Truth; errors: string[] } {
  const errors: string[] = [];
  const fieldsById = new Map(fields.map((field) => [field.id, field]));

  const walk = (node: FilterNode): Truth | undefined => {
    if (isFilterGroup(node)) {
      const children = node.conditions
        .map(walk)
        .filter((truth): truth is Truth => truth !== undefined);
      // An empty group contributes nothing, exactly as it contributes no SQL —
      // a tree of empty groups matches everything rather than nothing.
      if (children.length === 0) return undefined;
      return node.match === "any" ? truthOr(children) : truthAnd(children);
    }
    const { truth, error } = leafTest(node, fieldsById, registry, requestZone, data);
    if (error) errors.push(error);
    return truth;
  };

  // `?? true` would be wrong here and the difference is the whole point of
  // three-valued logic: `undefined` is "the tree said nothing", which matches
  // everything, while `null` is "unknown", which matches nothing. `??` cannot
  // tell them apart.
  const truth = walk(tree);
  return { truth: truth === undefined ? true : truth, errors };
}

/**
 * The same question, answered the way `WHERE` answers it: unknown is not a
 * match.
 *
 * A filter that could not be translated is reported through `errors` and
 * treated as absent, matching what the query does with an untranslatable leaf —
 * it contributes no condition, so it narrows nothing.
 */
export function matchesFilterTree(
  fields: FieldRow[],
  tree: FilterTree,
  data: Record<string, unknown>,
  registry: PluginRegistry,
  requestZone = "UTC",
): { matches: boolean; errors: string[] } {
  const { truth, errors } = evaluateFilterTree(fields, tree, data, registry, requestZone);
  return { matches: truth === true, errors };
}
