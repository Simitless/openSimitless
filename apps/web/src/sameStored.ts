/**
 * Is what the form holds for a field the same as what is stored?
 *
 * Asked when somebody leaves a record whose shared rich-text field changed
 * while they had it open, to decide whether there is anything left to store
 * (EntryFormPanel, B98). The answer has to survive the round trip through
 * the server: the stored value went through the sanitiser, which is free to
 * spell the same markup another way — `<br />` for `<br>`, a quote style, an
 * entity for a character. Compared as strings those are different, and every
 * participant would "store" an unchanged document on their way out.
 *
 * So two strings of markup are compared as the documents they parse to.
 * Anything else is compared as data.
 */
function canonical(value: string): string {
  if (!value.includes("<") || typeof DOMParser === "undefined") return value.trim();
  return new DOMParser().parseFromString(value, "text/html").body.innerHTML.trim();
}

const blank = (value: unknown) => value === undefined || value === null || value === "";

export function sameStored(stored: unknown, held: unknown): boolean {
  if (blank(stored) && blank(held)) return true;
  if (typeof stored === "string" && typeof held === "string") {
    return canonical(stored) === canonical(held);
  }
  return JSON.stringify(stored ?? null) === JSON.stringify(held ?? null);
}
