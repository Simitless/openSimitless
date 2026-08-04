import { OBJECT_KIND } from "@simitless/core";
import type { Condition, FieldError, FieldRow, PluginRegistry } from "@simitless/plugin-sdk";
import { validateEntryData as sharedValidateEntryData } from "@simitless/plugin-sdk";

export type { Condition, FieldError, FieldRow };
export { conditionHolds, requiredNow } from "@simitless/plugin-sdk";

/**
 * Entry-payload validation — the logic now lives in the plugin SDK
 * (`validateEntry.ts`) so the browser can run the SAME checks for immediate
 * feedback instead of waiting for this server's 422 (legacy validated every
 * input locally and again at save). This wrapper pins the server's two
 * choices: containers are `OBJECT_KIND` children, and unknown keys in a
 * payload are refused (a full payload, unlike a client-side draft, has no
 * excuse for them).
 */
export function validateEntryData(
  fields: FieldRow[],
  data: Record<string, unknown>,
  registry: PluginRegistry,
): FieldError[] {
  return sharedValidateEntryData(fields, data, registry, { containerKinds: [OBJECT_KIND] });
}
