/**
 * Where a field sits on a record's form, as its maker arranged it.
 *
 * Legacy let a field be given a width from one to twelve, be set beside its
 * neighbour, and be preceded by a separator. The reboot had one layout for
 * every form: two columns, every field half the width, in order — so a notes
 * field got the same half a row as a checkbox, and a long form was one
 * undivided run of inputs.
 *
 * Two settings, read from the field's config:
 *
 * - **`width`** — `full`, `half` or `third` of the row. Three choices, not
 *   twelve: a twelfth is a number a maker has to work out, and "half" is a
 *   thing they can see. Fields flow left to right and wrap, so "beside its
 *   neighbour" is what two halves or three thirds already are.
 * - **`section`** — a heading that starts a new section *before* this field.
 *   On the field rather than a separate kind of thing between fields, so it
 *   moves with the field when fields are reordered and needs no storage of
 *   its own.
 *
 * Below `sm` every field is the full width of the screen regardless: a third
 * of a phone is not a place to type.
 */

export type FieldWidth = "full" | "half" | "third";

export const FIELD_WIDTHS: readonly FieldWidth[] = ["half", "full", "third"];

/**
 * Kinds whose value is prose, and which therefore take the whole row unless
 * the maker says otherwise. A paragraph in half a row is a column of
 * three-word lines.
 */
const WIDE_BY_DEFAULT = new Set(["textblock", "richtext"]);

export interface FieldLayout {
  width: FieldWidth;
  /** The heading to draw before this field, if it starts a section. */
  section: string | null;
}

export function fieldLayout(field: {
  kind: string;
  config: Record<string, unknown> | null | undefined;
}): FieldLayout {
  const raw = field.config?.width;
  const width: FieldWidth =
    raw === "full" || raw === "half" || raw === "third"
      ? raw
      : WIDE_BY_DEFAULT.has(field.kind)
        ? "full"
        : "half";
  const heading = field.config?.section;
  return {
    width,
    section: typeof heading === "string" && heading.trim() !== "" ? heading.trim() : null,
  };
}

/**
 * The form is a six-column grid from `sm` up — six because it divides by two
 * and by three. Written out in full: Tailwind finds class names by reading
 * the source, and a name assembled at run time is one it never generated.
 */
export const FORM_GRID = "grid grid-cols-1 gap-3 sm:grid-cols-6";

export const SPAN_CLASS: Record<FieldWidth, string> = {
  full: "sm:col-span-6",
  half: "sm:col-span-3",
  third: "sm:col-span-2",
};

/** A section heading spans the row, whatever the width of the field after it. */
export const SECTION_CLASS =
  "mt-2 border-b pb-1 text-sm font-semibold text-gray-700 first:mt-0 dark:text-gray-200 sm:col-span-6";
