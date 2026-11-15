import { slugsFor } from "./addresses";

/**
 * A list as somebody left it — searched, sorted, grouped, on page three — in
 * the address, so that it survives a reload and can be sent to a colleague.
 *
 * Legacy kept `search`, `sort`, `skip` and `limit` in the query string. The
 * reboot kept all of it in component state: reload and the list was back to
 * its first page, unsorted, and "look at the overdue ones" could only be said
 * by saving a perspective first. A perspective is still the way to *keep* a
 * view; this is the way to point at one.
 *
 * ```
 * /w/acme/a/crm/t/projects?q=harbour&sort=-due-date,name&group=status&page=3
 * ```
 *
 * Fields are written by name (`due-date`), like the rest of the address
 * (addresses.ts), and accepted by name or by id. A name that no longer
 * matches a field is dropped rather than guessed at.
 *
 * ## A parameter overrides the perspective; its absence does not
 *
 * A saved perspective brings its own sort, grouping and page size. The
 * address is read *on top of* that: `sort=name` replaces the perspective's
 * sort, and no `sort` at all leaves it alone. So "no sort" has to be sayable
 * when the perspective has one — that is the empty parameter, `sort=`, and it
 * is only written when there is something for it to override.
 */

export interface SortKey {
  fieldId: string;
  dir: 1 | -1;
}

/** What the address says. A missing key says nothing; see the note above. */
export interface ListAddress {
  q?: string;
  sort?: SortKey[];
  group?: string;
  /** 1-based, as a person counts pages. */
  page?: number;
  size?: number;
}

/** What the list would be with nothing in the address: the perspective's view. */
export interface ListBaseline {
  sort: SortKey[];
  group: string;
  size: number | undefined;
}

type Field = { id: string; name: string };

const KEYS = ["q", "sort", "group", "page", "size"] as const;

function names(fields: readonly Field[]) {
  const toSlug = slugsFor(fields);
  const toId = new Map<string, string>();
  for (const [id, slug] of toSlug) toId.set(slug, id);
  return {
    /** A field's name in the address — its id, when the name has nothing to slug. */
    write: (fieldId: string) => toSlug.get(fieldId) ?? fieldId,
    /** A field from the address, by name or id. Undefined if it is neither. */
    read: (ref: string) =>
      toId.get(ref) ?? (fields.some((field) => field.id === ref) ? ref : undefined),
  };
}

function positiveInt(value: string | null): number | undefined {
  if (value === null || !/^\d{1,6}$/.test(value)) return undefined;
  const parsed = Number(value);
  return parsed > 0 ? parsed : undefined;
}

export function readListAddress(search: string, fields: readonly Field[]): ListAddress {
  const params = new URLSearchParams(search);
  const { read } = names(fields);
  const out: ListAddress = {};

  const q = params.get("q");
  if (q) out.q = q;

  const sort = params.get("sort");
  if (sort !== null) {
    out.sort = sort
      .split(",")
      .filter(Boolean)
      .flatMap((part): SortKey[] => {
        const descending = part.startsWith("-");
        const fieldId = read(descending ? part.slice(1) : part);
        return fieldId ? [{ fieldId, dir: descending ? -1 : 1 }] : [];
      });
  }

  const group = params.get("group");
  if (group !== null) out.group = group === "" ? "" : (read(group) ?? "");

  const page = positiveInt(params.get("page"));
  if (page !== undefined) out.page = page;
  const size = positiveInt(params.get("size"));
  if (size !== undefined) out.size = size;
  return out;
}

function sameSort(a: readonly SortKey[], b: readonly SortKey[]): boolean {
  return (
    a.length === b.length &&
    a.every((key, i) => key.fieldId === b[i]?.fieldId && key.dir === b[i]?.dir)
  );
}

/**
 * The query string for a list in this state, leaving every other parameter
 * (`ppv`, `edit`, `entry`…) exactly as it was.
 *
 * Only what differs from the baseline is written, so an untouched list has an
 * untouched address.
 */
export function writeListAddress(
  search: string,
  state: { q: string; sort: SortKey[]; group: string; page: number; size: number | undefined },
  baseline: ListBaseline,
  fields: readonly Field[],
): string {
  const params = new URLSearchParams(search);
  for (const key of KEYS) params.delete(key);
  const { write } = names(fields);

  if (state.q) params.set("q", state.q);
  if (!sameSort(state.sort, baseline.sort)) {
    params.set(
      "sort",
      state.sort.map((key) => `${key.dir === -1 ? "-" : ""}${write(key.fieldId)}`).join(","),
    );
  }
  if (state.group !== baseline.group) params.set("group", state.group ? write(state.group) : "");
  if (state.page > 1) params.set("page", String(state.page));
  if (state.size !== undefined && state.size !== baseline.size) {
    params.set("size", String(state.size));
  }

  const text = params.toString();
  return text ? `?${text}` : "";
}

/** The query string with the list's own parameters removed — a fresh view. */
export function clearListAddress(search: string): string {
  const params = new URLSearchParams(search);
  for (const key of KEYS) params.delete(key);
  const text = params.toString();
  return text ? `?${text}` : "";
}
