/**
 * B18 — the ticked-record set, as plain functions.
 *
 * The selection lives in `EntriesArea`, above both the table and whichever
 * plugin view is drawing the records, so "ticked" has to mean the same thing
 * in all three places: the table's checkbox column, a gallery's tile, and the
 * Stats panel reading the set back. Keeping the rules here — pure and ordered
 * — is what stops them drifting apart.
 */

/**
 * Tick or untick one record.
 *
 * Ticking appends, so the set stays in the order rows were ticked rather than
 * the order they happen to be sorted in — that is the order a bulk action
 * applies in, and re-sorting the table mid-selection should not silently
 * reorder the work. Ticking something already ticked is a no-op rather than a
 * duplicate: the table's checkbox can't do that, but a view calling
 * `onToggleSelect` on its own can.
 */
export function toggleSelected(selected: string[], entryId: string, on: boolean): string[] {
  if (on) return selected.includes(entryId) ? selected : [...selected, entryId];
  return selected.filter((id) => id !== entryId);
}

/**
 * The rows statistics should describe: the ticked ones when anything is
 * ticked, everything loaded otherwise.
 *
 * A selection can name records the caller never loaded — "select all matching"
 * returns every id in the result set while the view holds one page — and those
 * cannot be counted without a second read. So the scope is the intersection,
 * and `scoped` reports whether it was narrowed at all, which lets the panel
 * say "of the 4 selected" instead of quietly under-reporting a total.
 */
export function statsScope<T extends { id: string }>(
  rows: T[],
  selected: string[],
): { rows: T[]; scoped: boolean } {
  if (selected.length === 0) return { rows, scoped: false };
  const ticked = new Set(selected);
  return { rows: rows.filter((row) => ticked.has(row.id)), scoped: true };
}
