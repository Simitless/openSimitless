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

import { addressSlug } from "./addresses";

export type FieldWidth = "full" | "half" | "third";

export const FIELD_WIDTHS: readonly FieldWidth[] = ["half", "full", "third"];

/**
 * Kinds whose value is prose (or a table of its own), and which therefore take the whole row unless
 * the maker says otherwise. A paragraph in half a row is a column of
 * three-word lines.
 */
const WIDE_BY_DEFAULT = new Set(["textblock", "richtext", "plan", "lines"]);

/** Kinds whose value is a table: on a record's page it goes under its name. */
export const TABLE_KINDS = new Set(["plan", "lines"]);

export interface FieldLayout {
  width: FieldWidth;
  /** The heading to draw before this field, if it starts a section. */
  section: string | null;
  /** The title of the tab that starts at this field, if one does. */
  tab: string | null;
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
  return { width, section: title(field.config?.section), tab: title(field.config?.tab) };
}

function title(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

/**
 * A form's fields, split into the part that is always on screen and its tabs.
 *
 * **`tab`** works like `section`: it is set on a field and starts there. The
 * fields before the first one that starts a tab are the form's lead — the
 * name, the status, whatever identifies the record — and stay above the tab
 * strip whichever tab is open. Each tab then runs to the next field that
 * starts one.
 *
 * A long form is the reason: forty fields in sections is a page to scroll,
 * and in tabs it is four short pages somebody can move between. Legacy had
 * tabs; they are the same idea, hung on the same hook as sections so that
 * neither needs anything stored beyond the field's own config.
 */
export function formTabs<F extends { kind: string; config: Record<string, unknown> }>(
  fields: readonly F[],
): { lead: F[]; tabs: { title: string; fields: F[] }[] } {
  const lead: F[] = [];
  const tabs: { title: string; fields: F[] }[] = [];
  for (const field of fields) {
    const starts = fieldLayout(field).tab;
    if (starts) tabs.push({ title: starts, fields: [field] });
    else if (tabs.length === 0) lead.push(field);
    else tabs[tabs.length - 1]?.fields.push(field);
  }
  return { lead, tabs };
}

/**
 * What each tab is called in an address (`?tab=payment-terms`), in tab order.
 *
 * The title, made a path-safe word the way a table's name is
 * (`addressSlug`), so the address can be read, said aloud and typed. Not the
 * tab's place: `?tab=2` names something else the day a maker puts a tab in
 * front of it, and a link that silently opens the wrong tab is worse than one
 * that opens the first.
 *
 * Two tabs whose titles come to the same word are told apart the way two
 * tables are, `notes` and `notes-2` in order. A title with nothing in it to
 * make a word of — an emoji, a dash — is named by its place after all; there
 * is nothing else to call it, and a tab with no name could not be linked to.
 */
export function tabSlugs(tabs: readonly { title: string }[]): string[] {
  const taken = new Set<string>();
  return tabs.map((tab, index) => {
    const base = addressSlug(tab.title) || `tab-${index + 1}`;
    let slug = base;
    for (let n = 2; taken.has(slug); n += 1) slug = `${base}-${n}`;
    taken.add(slug);
    return slug;
  });
}

/**
 * Which tab a name from an address opens. One that names none — the tab was
 * renamed since the link was made, or the form has no tabs yet because its
 * fields are still loading — opens the first rather than nothing.
 *
 * The name is put through the same folding as the titles were, so `Payment`
 * typed by hand finds `payment`.
 */
export function tabNamed(slugs: readonly string[], name: string | null | undefined): number {
  if (!name) return 0;
  const exact = slugs.indexOf(name);
  if (exact >= 0) return exact;
  const folded = slugs.indexOf(addressSlug(name));
  return folded >= 0 ? folded : 0;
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
