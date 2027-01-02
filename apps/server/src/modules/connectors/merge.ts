import { createHash } from "node:crypto";
import type { RemoteColumn } from "@simitless/plugin-sdk";
import { z } from "zod";
import { stableStringify } from "../certify";

/**
 * B173 — two copies of a record, each changed by its own people, and what to
 * write where so that they agree again. Pure: no service, no database.
 *
 * ## Why two digests per field and not one
 *
 * The obvious memory is "the value they agreed on". It does not survive
 * contact with a service that stores things its own way: a number rounded to
 * two decimals, a trailing space taken off, an unticked box left out of the
 * answer. Compared with one agreed value, one side is then "changed" on every
 * run, and the two correct each other for ever. So what is remembered is what
 * *each side* held, and a side has changed when it differs from itself.
 */

export type Direction = "both" | "in" | "out";

export const twoWaySchema = z.object({
  fields: z
    .array(
      z.object({
        fieldId: z.string().min(1),
        /** The column's name in the service. */
        column: z.string().trim().min(1).max(200),
        /** `in`: only read from the service. `out`: only written to it. */
        direction: z.enum(["both", "in", "out"]),
      }),
    )
    .min(1)
    .max(200),
  /** Whose value stands when both sides changed the same field. */
  prefer: z.enum(["here", "there"]),
});

export type TwoWayConfig = z.infer<typeof twoWaySchema>;
export type FieldPair = TwoWayConfig["fields"][number];

/** Kinds a service can be sent: the value means the same thing outside this platform. */
export const SENDABLE = new Set([
  "barcode",
  "buttonselect",
  "categoriestags",
  "checkbox",
  "color",
  "date",
  "datetime",
  "dropdownselect",
  "duration",
  "email",
  "identicode",
  "identitext",
  "money",
  "multinamedselect",
  "namedselect",
  "number",
  "order",
  "parcel",
  "postal",
  "rating",
  "slider",
  "tags",
  "tel",
  "text",
  "textblock",
  "time",
  "timezone",
  "toggle",
  "url",
  "valueselect",
  "valuesuggest",
]);

/** Links to records of another table, which has to be kept in step too (recordLinks.ts). */
const LINKS = new Set(["multiselect", "objectselect", "objectsuggest"]);

export const isLinkKind = (kind: string) => LINKS.has(kind);

/** Worked out here, so a service can be told it and never sets it. */
const WORKED_OUT = new Set(["calculation"]);

/** Which ways a field of this kind can go. Empty: not at all. */
export function directionsOf(kind: string): Direction[] {
  if (WORKED_OUT.has(kind)) return ["out"];
  return SENDABLE.has(kind) || LINKS.has(kind) ? ["both", "in", "out"] : [];
}

/**
 * A chosen column the service no longer has, or will not have written. A
 * service that drops an unknown column from its answer without a word would
 * otherwise empty the field here on every record.
 */
export function columnError(
  pairs: FieldPair[],
  columns: RemoteColumn[],
  /** Ids of the fields that hold links. */
  links: Set<string> = new Set(),
): string | null {
  const byName = new Map(columns.map((column) => [column.name, column]));
  for (const pair of pairs) {
    const column = byName.get(pair.column);
    if (!column) return `the service has no column "${pair.column}"`;
    if (!column.writable && pair.direction !== "in")
      return `the service does not let "${pair.column}" be written; it can only be brought in`;
    if (links.has(pair.fieldId) && !column.links)
      return `"${pair.column}" does not hold links in the service`;
    if (!links.has(pair.fieldId) && column.links)
      return `"${pair.column}" holds links in the service, and needs a field that links to records`;
  }
  return null;
}

/** What is wrong with a connector's `twoWay` setting, or null. */
export function twoWayError(
  config: Record<string, unknown>,
  fields: { id: string; name: string; kind: string }[],
  supported: boolean,
): string | null {
  if (!supported) return "this kind of connector can only be read from";
  const parsed = twoWaySchema.safeParse(config.twoWay);
  if (!parsed.success) return `twoWay: ${parsed.error.issues[0]?.message ?? "not valid"}`;
  const pairs = parsed.data.fields;
  for (const pair of pairs) {
    const field = fields.find((candidate) => candidate.id === pair.fieldId);
    if (!field) return "twoWay names a field that is not in this table";
    if (!directionsOf(field.kind).includes(pair.direction))
      return `"${field.name}" cannot be kept in step that way`;
  }
  if (new Set(pairs.map((pair) => pair.fieldId)).size < pairs.length)
    return "a field can be kept in step with one column only";
  if (new Set(pairs.map((pair) => pair.column)).size < pairs.length)
    return "a column can be kept in step with one field only";
  // Written and read back: it is how a record is found again on either side.
  const match = pairs.find((pair) => pair.fieldId === config.matchFieldId);
  if (match?.direction !== "both")
    return "records need a field to be matched on, kept in step both ways";
  if (fields.some((field) => field.id === match.fieldId && isLinkKind(field.kind)))
    return "records cannot be matched on a link";
  return null;
}

const isBlank = (value: unknown) =>
  value === undefined ||
  value === null ||
  value === "" ||
  (Array.isArray(value) && value.length === 0);

/**
 * A value's digest. Every way of being blank is the same one, and so is a box
 * left unticked: some services leave `false` out of the answer.
 */
export function digestOf(value: unknown): string {
  if (isBlank(value) || value === false) return "";
  return createHash("sha256").update(stableStringify(value)).digest("base64url").slice(0, 22);
}

export type Agreed = Record<string, [here: string, there: string]>;

export interface MergeInput {
  pairs: FieldPair[];
  prefer: TwoWayConfig["prefer"];
  /** What each side held when they last agreed; a field not in it never has. */
  agreed: Agreed;
  /** By field id. */
  here: Record<string, unknown>;
  /** By column. */
  there: Record<string, unknown>;
  /** A service's value as the field would store it. */
  asStored(fieldId: string, value: unknown): unknown;
}

export interface Merge {
  /** Field id → value to write here; `null` empties. */
  toHere: Record<string, unknown>;
  /** Column → value to write there; `null` empties. */
  toThere: Record<string, unknown>;
  /** Fields both sides had changed, to different values. */
  conflicts: string[];
}

export function mergeRecord(input: MergeInput): Merge {
  const merge: Merge = { toHere: {}, toThere: {}, conflicts: [] };
  for (const pair of input.pairs) {
    const here = input.here[pair.fieldId];
    const there = input.there[pair.column];
    const take = () => {
      merge.toHere[pair.fieldId] = isBlank(there) ? null : there;
    };
    const send = () => {
      merge.toThere[pair.column] = isBlank(here) ? null : here;
    };
    const known = input.agreed[pair.fieldId];
    const hereChanged = !known || known[0] !== digestOf(here);
    const thereChanged = !known || known[1] !== digestOf(there);
    if (!hereChanged && !thereChanged) continue;
    // The same value on both sides is agreement, however each came by it.
    if (digestOf(input.asStored(pair.fieldId, there)) === digestOf(here)) continue;
    // Never compared before, a blank is nothing said, not a deletion.
    const silent = (value: unknown) => !known && digestOf(value) === "";
    if (pair.direction === "in") {
      // Changed here only, it stays: a field that only comes in is still the
      // user's to correct, until the service says something new.
      if (thereChanged && !silent(there)) take();
      continue;
    }
    if (pair.direction === "out") {
      if (hereChanged && !silent(here)) send();
      continue;
    }
    if (hereChanged && thereChanged) {
      if (silent(there)) send();
      else if (silent(here)) take();
      else {
        merge.conflicts.push(pair.fieldId);
        if (input.prefer === "here") send();
        else take();
      }
    } else if (hereChanged) send();
    else take();
  }
  return merge;
}

/**
 * What to remember after a run, from the values the run was decided on, with
 * those it wrote as each side stored them.
 *
 * Not simply "both sides as they are now". The answer to an update holds the
 * whole record, so it may carry somebody's edit from a second ago in a column
 * this run never looked at. Remembered as agreed, that edit would never be
 * brought over. A field in `failed` keeps its old memory, so it is tried
 * again next time.
 */
export function agreedAfter(
  pairs: FieldPair[],
  before: Agreed,
  read: { here: Record<string, unknown>; there: Record<string, unknown> },
  wrote: { here: Record<string, unknown>; there: Record<string, unknown> },
  failed: Set<string>,
): Agreed {
  const agreed: Agreed = {};
  for (const { fieldId, column } of pairs) {
    const known = before[fieldId];
    if (failed.has(fieldId)) {
      if (known) agreed[fieldId] = known;
      continue;
    }
    agreed[fieldId] = [
      digestOf(fieldId in wrote.here ? wrote.here[fieldId] : read.here[fieldId]),
      digestOf(column in wrote.there ? wrote.there[column] : read.there[column]),
    ];
  }
  return agreed;
}

/**
 * What to remember of a record just made from the other side's. A value only
 * the new one has — a default its own side filled in — was never compared, and
 * is left out so that the next run brings it over.
 */
export function agreedOfNew(
  pairs: FieldPair[],
  here: Record<string, unknown>,
  there: Record<string, unknown>,
  made: "here" | "there",
): Agreed {
  const agreed: Agreed = {};
  for (const { fieldId, column } of pairs) {
    const digests: [string, string] = [digestOf(here[fieldId]), digestOf(there[column])];
    const [source, copy] = made === "here" ? [digests[1], digests[0]] : digests;
    if (source === "" && copy !== "") continue;
    agreed[fieldId] = digests;
  }
  return agreed;
}

export interface Meeting<Here, There> {
  /** Not linked yet, and the same by the match field. */
  pairs: { here: Here; there: There }[];
  onlyHere: Here[];
  onlyThere: There[];
  /**
   * How many records were left out: those here with no match value, and those
   * whose match value several share, where nobody can say which is which.
   */
  unclear: number;
}

/**
 * Pair up records that have never been linked, by their match value.
 *
 * A record with no match value is not sent out: if the run stops between the
 * service saving it and the link being written, the next run finds it again
 * by that value and by nothing else.
 */
export function meet<Here, There>(
  here: Here[],
  there: There[],
  keyHere: (record: Here) => string,
  keyThere: (record: There) => string,
  /** Match values of records already linked: a second one with the same is not new. */
  taken: { here: Set<string>; there: Set<string> },
): Meeting<Here, There> {
  const group = <R>(records: R[], key: (record: R) => string) => {
    const by = new Map<string, R[]>();
    for (const record of records) {
      const value = key(record);
      by.set(value, [...(by.get(value) ?? []), record]);
    }
    return by;
  };
  const hereBy = group(here, keyHere);
  const thereBy = group(there, keyThere);
  const out: Meeting<Here, There> = { pairs: [], onlyHere: [], onlyThere: [], unclear: 0 };
  for (const value of new Set([...hereBy.keys(), ...thereBy.keys()])) {
    const ours = hereBy.get(value) ?? [];
    const theirs = thereBy.get(value) ?? [];
    if (value === "") {
      out.onlyThere.push(...theirs);
      out.unclear += ours.length;
    } else if (
      ours.length > 1 ||
      theirs.length > 1 ||
      taken.here.has(value) ||
      taken.there.has(value)
    )
      out.unclear += ours.length + theirs.length;
    else if (ours[0] && theirs[0]) out.pairs.push({ here: ours[0], there: theirs[0] });
    else if (ours[0]) out.onlyHere.push(ours[0]);
    else if (theirs[0]) out.onlyThere.push(theirs[0]);
  }
  return out;
}
