import { OBJECT_KIND } from "@simitless/core";
import type { Condition, FieldError, FieldRow, PluginRegistry } from "@simitless/plugin-sdk";
import { validateEntryData as sharedValidateEntryData } from "@simitless/plugin-sdk";
import { constraintErrors, type WriteRules } from "./constraints";

export type { Condition, FieldError, FieldRow };
export { conditionHolds, requiredNow } from "@simitless/plugin-sdk";

/**
 * Entry-payload validation — the per-field logic lives in the plugin SDK
 * (`validateEntry.ts`) so the browser can run the SAME checks for immediate
 * feedback instead of waiting for this server's 422 (legacy validated every
 * input locally and again at save). This wrapper pins the server's two
 * choices: containers are `OBJECT_KIND` children, and unknown keys in a
 * payload are refused (a full payload, unlike a client-side draft, has no
 * excuse for them).
 *
 * It also adds the check the browser cannot do for itself: the table's
 * cross-field rules (valFilt). `rules` is a required argument rather than an
 * option — see `constraints.ts` for why a constraint that only some of the
 * eleven write paths enforce is not a constraint.
 */
export function validateEntryData(
  fields: FieldRow[],
  data: Record<string, unknown>,
  registry: PluginRegistry,
  rules: WriteRules,
): FieldError[] {
  const errors = sharedValidateEntryData(fields, data, registry, {
    containerKinds: [OBJECT_KIND],
  });
  // Field errors first, and the rules only when the values themselves are
  // sound: a rule reading a value the field already rejected would report a
  // second, more confusing complaint about the same cell.
  if (errors.length > 0) return errors;
  return constraintErrors(fields, data, rules, registry);
}
