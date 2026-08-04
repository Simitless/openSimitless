/**
 * Client-side entry validation — the immediate feedback half of the pair.
 *
 * Runs the SAME `validateEntryData` the server runs at save (it moved into
 * the plugin SDK for exactly this), against a registry of the field plugins'
 * shared halves — the isomorphic zod schemas + `validate` hooks. Legacy
 * checked every input locally and again on the server; this restores the
 * local half without a second implementation that could drift. The server's
 * check remains the authority: nothing here replaces the 422 path, it just
 * means the user rarely has to see it.
 *
 * Three field kinds are deliberately absent from this registry:
 *  - richtext (its shared half pulls sanitize-html; the TipTap editor
 *    constrains input anyway, and the server sanitizes),
 *  - calculation and enrichment (computed server-side; nobody types their
 *    values into a form).
 * A kind the registry doesn't know is simply not validated locally — the
 * shared function treats it as an unknown-kind error only on the server's
 * full-payload call, never here (see `ignoreUnknownKinds` handling below).
 */

import fieldBarcode from "@simitless/field-barcode";
import fieldBoolean from "@simitless/field-boolean";
import fieldColor from "@simitless/field-color";
import fieldDatetime from "@simitless/field-datetime";
import fieldDuration from "@simitless/field-duration";
import fieldEmail from "@simitless/field-email";
import fieldFiles from "@simitless/field-files";
import fieldGeo from "@simitless/field-geo";
import fieldIdentifier from "@simitless/field-identifier";
import fieldMoney from "@simitless/field-money";
import fieldNumber from "@simitless/field-number";
import fieldOrder from "@simitless/field-order";
import fieldPostal from "@simitless/field-postal";
import fieldRating from "@simitless/field-rating";
import fieldRelation from "@simitless/field-relation";
import fieldSelect from "@simitless/field-select";
import fieldSlider from "@simitless/field-slider";
import fieldTags from "@simitless/field-tags";
import fieldText from "@simitless/field-text";
import fieldTextblock from "@simitless/field-textblock";
import fieldTimezone from "@simitless/field-timezone";
import fieldUrl from "@simitless/field-url";
import fieldUser from "@simitless/field-user";
import fieldVotes from "@simitless/field-votes";
import fieldWeb from "@simitless/field-web";
import {
  type FieldRow,
  PluginRegistry,
  requiredNow,
  validateEntryData,
} from "@simitless/plugin-sdk";

const registry = new PluginRegistry();
for (const plugin of [
  fieldText,
  fieldTextblock,
  fieldNumber,
  fieldMoney,
  fieldSlider,
  fieldRating,
  fieldSelect,
  fieldTags,
  fieldBoolean,
  fieldDatetime,
  fieldDuration,
  fieldEmail,
  fieldUrl,
  fieldPostal,
  fieldColor,
  fieldVotes,
  fieldOrder,
  fieldIdentifier,
  fieldUser,
  fieldRelation,
  fieldGeo,
  fieldTimezone,
  fieldBarcode,
  fieldFiles,
  fieldWeb,
]) {
  registry.register(plugin);
}

export interface LocalFieldError {
  fieldId: string;
  message: string;
}

/**
 * Value-level problems in a draft, for as-you-type feedback.
 *
 * Deliberately NOT the whole save-time answer: `required` is excluded here
 * (a blank form would open as a wall of red — legacy flagged missing
 * required values at save, not on open) and kinds this registry skips are
 * silently fine. Both are the server's to enforce; see `missingRequired`
 * for the save-click half.
 */
export function draftValueErrors(
  fields: { id: string; kind: string; name: string; config: Record<string, unknown> }[],
  data: Record<string, unknown>,
): LocalFieldError[] {
  // Only fields that HOLD a value: an empty field can only be a `required`
  // problem, which is the save-click check's business, so excluding them
  // here excludes required errors structurally rather than by matching
  // message strings.
  const withValues = (fields as FieldRow[]).filter((field) => {
    if (registry.getFieldType(field.kind) === undefined) return false;
    const value = data[field.id];
    return value !== undefined && value !== null && value !== "";
  });
  return validateEntryData(withValues, data, registry, { ignoreUnknownKeys: true })
    .filter((error): error is LocalFieldError => typeof error.fieldId === "string")
    .map((error) => ({ fieldId: error.fieldId as string, message: error.message }));
}

/** The required fields a save would refuse right now — checked on the click. */
export function missingRequired(
  fields: { id: string; kind: string; name: string; config: Record<string, unknown> }[],
  data: Record<string, unknown>,
): LocalFieldError[] {
  const out: LocalFieldError[] = [];
  for (const field of fields) {
    if (field.kind === "object" || field.kind === "page") continue;
    const value = data[field.id];
    const empty =
      value === undefined ||
      value === null ||
      value === "" ||
      (Array.isArray(value) && value.length === 0);
    if (empty && requiredNow(field.config, data)) {
      out.push({ fieldId: field.id, message: `"${field.name}" is required` });
    }
  }
  return out;
}

/** One field's value-level problem, for the inline cell editor's pre-commit check. */
export function singleValueError(
  field: { id: string; kind: string; name: string; config: Record<string, unknown> },
  value: unknown,
): string | null {
  if (value === undefined || value === null || value === "") return null;
  const errors = draftValueErrors([field], { [field.id]: value });
  return errors[0]?.message ?? null;
}
