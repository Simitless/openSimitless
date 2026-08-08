import type { FieldRow } from "./validate";

/**
 * B15 — finding a record by a code somebody scanned or typed.
 *
 * Legacy called this direct access (`?dt=`), and it is the whole workflow for
 * an inventory or asset app: point the scanner at the label, get the record.
 * The list already supports search and filters, so what this adds is not a way
 * to *find* — it is the absence of one: no field to choose, no operator, no
 * result list. A code goes in and a record opens.
 *
 * ## Which fields count as a code
 *
 * Not a new config key, because the schema already says. A field is a code if
 * it is one of the identifier kinds — a barcode, or one of the generated
 * identifiers — or if the maker marked it `unique`, which is a promise that at
 * most one record carries any given value and therefore exactly the promise
 * "open the record with this code" depends on.
 *
 * That last one is the reason this is derived rather than configured: a maker
 * who has already declared their SKU unique should not have to declare it
 * scannable as well, and a maker who has not declared anything unique has no
 * field this could work on however many boxes they tick.
 */

/** Kinds that exist to hold an identifier. */
const CODE_KINDS = new Set(["barcode", "identitext", "identicode"]);

export function isCodeField(field: FieldRow): boolean {
  if (CODE_KINDS.has(field.kind)) return true;
  return (field.config as { unique?: unknown } | null)?.unique === true;
}

/**
 * The fields a lookup will match against, in the order they are tried.
 *
 * Identifier kinds first, then merely-unique ones: a barcode field is what the
 * scanner is pointed at, and a unique email that happens to equal a scanned
 * string is a coincidence rather than the answer. Order only matters when a
 * code appears in two fields at once, which is rare and worth being
 * deterministic about anyway.
 */
export function codeFields(fields: FieldRow[]): FieldRow[] {
  const identifiers = fields.filter((field) => CODE_KINDS.has(field.kind));
  const unique = fields.filter(
    (field) =>
      !CODE_KINDS.has(field.kind) && (field.config as { unique?: unknown } | null)?.unique === true,
  );
  return [...identifiers, ...unique];
}
