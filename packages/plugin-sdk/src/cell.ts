import type { FieldValue } from "./index.js";

/**
 * A field's value with its kind attached — what a record's `data` carries on
 * the wire, one entry per field id.
 *
 * DESIGN-FIELD-TYPES.md §10 Q2 settled that this **replaces** the raw value
 * rather than sitting beside it: two representations of the same thing is how
 * drift starts, and pre-launch is when the expensive choice is still cheap.
 *
 * ## Why the tag is worth carrying
 *
 * §2 compiled the alternative and found it does not work. The kind lives on the
 * field row and the value lives in `data[fieldId]`; they are different objects,
 * and TypeScript cannot connect a runtime string lookup between them. Pair
 * them and narrowing works exactly as hoped — `switch (cell.kind)` narrows
 * `cell.value` — for us and for a consumer's generated client alike.
 *
 * §6 then found the same thing from the other end: without a tag the API
 * document's value union has to be `anyOf`, because 56 kinds share only 22
 * distinct JSON shapes and a `oneOf` would reject every value the API serves.
 * A `kind` on the wire is what turns 56 named component schemas from a
 * catalogue into a tagged union a generator can switch on.
 *
 * ## Storage keeps raw values
 *
 * This is the *wire* and application shape, not the stored one. Storage stays
 * keyed by short `storage_key` with the bare value, because DESIGN-STORAGE.md
 * §4 measured what repeating a key in every JSONB row costs — 144 MB against
 * 74 MB for the same 500k rows — and repeating a `kind` in every cell of every
 * row would give that back and more. `modules/entries/wire.ts` is where the
 * two meet.
 */
export interface ValidCell<K extends string = string, V = FieldValue> {
  kind: K;
  value: V;
  /** Absent on a good cell; present and true on {@link InvalidCell}. */
  invalid?: undefined;
}

/**
 * A value that did not parse against its kind, carried rather than thrown.
 *
 * §10 Q4: "migrate where possible, surface where not" — and surfacing means a
 * read must return something the UI can render. A row written before a field
 * was converted, a CSV import that slipped through an older build, a value
 * hand-posted through the API: one bad cell degrades itself and nothing else.
 * The request still succeeds, the export still renders, the other 999 rows are
 * unaffected. Same lesson as the numeric-cast 500 fixed in #137.
 *
 * `raw` keeps what was actually stored, so the value is recoverable and P2's
 * data-quality report has something to show the maker.
 */
export interface InvalidCell<K extends string = string> {
  kind: K;
  value: null;
  invalid: true;
  /** What was stored, untouched. */
  raw: unknown;
  /** Why it did not parse, in one line — the field-level message. */
  error: string;
}

export type Cell<K extends string = string, V = FieldValue> = ValidCell<K, V> | InvalidCell<K>;

/** A record's values on the wire: field id → cell. */
export type CellMap = Record<string, Cell>;

export function cell<K extends string, V>(kind: K, value: V): ValidCell<K, V> {
  return { kind, value };
}

export function invalidCell<K extends string>(
  kind: K,
  raw: unknown,
  error: string,
): InvalidCell<K> {
  return { kind, value: null, invalid: true, raw, error };
}

export function isCell(value: unknown): value is Cell {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    typeof (value as { kind?: unknown }).kind === "string" &&
    "value" in value
  );
}

/**
 * The value inside a cell, or the input unchanged when it is not one.
 *
 * The write path takes both: a client that reads a record and PUTs it back
 * sends cells, while an integration, a CSV import or a `curl` sends the bare
 * value, and refusing either would break one of them. An invalid cell unwraps
 * to its `raw`, so echoing a record back never destroys the value that could
 * not be parsed — which would turn a display problem into data loss.
 */
export function cellValue(input: unknown): FieldValue {
  if (!isCell(input)) return input;
  return input.invalid ? input.raw : input.value;
}

/** `cellValue` over a whole record's data map. */
export function cellValues(data: Record<string, unknown>): Record<string, FieldValue> {
  const out: Record<string, FieldValue> = {};
  for (const [fieldId, input] of Object.entries(data)) out[fieldId] = cellValue(input);
  return out;
}
