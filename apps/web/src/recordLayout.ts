import type { FilterTree } from "./api";

/**
 * B178 — how a table's records are laid out when one is read: blocks, in up to
 * three columns and a strip across the top.
 *
 * Kept in the table's own config (`recordLayout`), so it is exported, copied
 * and put back with the table. No layout is the page every record has had:
 * fields, then the rest beneath, in one column.
 *
 * What is stored is a wish and not a promise. A field may since have been
 * deleted, a table closed to this reader, or the file written by hand, so it is
 * read through `readLayout`, which drops what it cannot use and never throws.
 */

export const BLOCK_KINDS = [
  "fields",
  "numbers",
  "related",
  "nested",
  "timeline",
  "comments",
  "history",
  "links",
] as const;
export type BlockKind = (typeof BLOCK_KINDS)[number];
export type ColumnWidth = "narrow" | "wide";

export interface RecordBlock {
  kind: BlockKind;
  /** 0 is the strip across the top; 1 to 3 are the columns. */
  column: number;
  title?: string;
  /**
   * `fields`, `numbers`: which fields, in this order. A `fields` block without
   * them takes every field no other block names, so a field added next year
   * has somewhere to appear. `related`: the columns of the list.
   */
  fieldIds?: string[];
  /** `related`: the other table. `nested`: the table inside this one. */
  typeId?: string;
  /** `related`: the field there that points here. */
  fieldId?: string;
  /** `related`: which of them. */
  filter?: FilterTree;
  /** `related`: in which order. */
  sort?: { fieldId: string; dir: 1 | -1 };
  /**
   * `related`: what a new one takes from this record, by its own field. It is
   * how a quote becomes an invoice: the lines, the customer, the terms.
   */
  copies?: Record<string, string>;
  /** Starts folded, and asks for nothing until it is opened. */
  closed?: boolean;
}

export interface RecordLayout {
  columns: ColumnWidth[];
  blocks: RecordBlock[];
}

interface Node {
  id: string;
  parentId: string | null;
  kind: string;
  name: string;
  config?: Record<string, unknown> | null;
}

const RELATIONS = new Set(["objectselect", "objectsuggest", "multiselect"]);
const MAX_BLOCKS = 40;

/** The fields elsewhere in the app that point at this table. */
export function relationsTo(typeId: string, nodes: Node[]): { table: Node; field: Node }[] {
  return nodes.flatMap((field) => {
    if (!RELATIONS.has(field.kind) || field.config?.targetTypeId !== typeId) return [];
    const table = nodes.find((node) => node.id === field.parentId);
    return table ? [{ table, field }] : [];
  });
}

const textOf = (value: unknown) => (typeof value === "string" && value !== "" ? value : undefined);

/** The stored layout as far as it still makes sense, or null when there is none. */
export function readLayout(stored: unknown, typeId: string, nodes: Node[]): RecordLayout | null {
  const raw = stored as { columns?: unknown; blocks?: unknown } | null | undefined;
  if (!raw || !Array.isArray(raw.blocks)) return null;
  const columns = (Array.isArray(raw.columns) ? raw.columns : [])
    .filter((width): width is ColumnWidth => width === "narrow" || width === "wide")
    .slice(0, 3);
  if (columns.length === 0) columns.push("wide");
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const blocks: RecordBlock[] = [];
  for (const item of raw.blocks.slice(0, MAX_BLOCKS) as Record<string, unknown>[]) {
    const kind = BLOCK_KINDS.find((known) => known === item?.kind);
    if (!kind) continue;
    const column = Number.isInteger(item.column) ? (item.column as number) : 1;
    const block: RecordBlock = { kind, column: Math.min(Math.max(column, 0), columns.length) };
    const title = textOf(item.title);
    if (title) block.title = title;
    if (item.closed === true) block.closed = true;
    const owner = kind === "related" ? textOf(item.typeId) : typeId;
    if (Array.isArray(item.fieldIds)) {
      const ids = item.fieldIds.filter(
        (id): id is string => typeof id === "string" && byId.get(id)?.parentId === owner,
      );
      // A list emptied by deletions is not "every field there is".
      if (ids.length === 0 && item.fieldIds.length > 0 && kind !== "related") continue;
      if (ids.length > 0) block.fieldIds = ids;
    }
    if (kind === "numbers" && !block.fieldIds) continue;
    if (kind === "nested") {
      const nested = byId.get(textOf(item.typeId) ?? "");
      if (nested?.parentId !== typeId) continue;
      block.typeId = nested.id;
    }
    if (kind === "related") {
      const field = byId.get(textOf(item.fieldId) ?? "");
      if (!field || field.parentId !== owner || field.config?.targetTypeId !== typeId) continue;
      block.typeId = owner;
      block.fieldId = field.id;
      const filter = item.filter as FilterTree | undefined;
      if (Array.isArray(filter?.conditions) && filter.conditions.length > 0) block.filter = filter;
      const sort = item.sort as RecordBlock["sort"];
      if (sort && byId.get(sort.fieldId)?.parentId === owner)
        block.sort = { fieldId: sort.fieldId, dir: sort.dir === -1 ? -1 : 1 };
      const copies = Object.entries((item.copies ?? {}) as Record<string, unknown>).filter(
        (pair): pair is [string, string] => {
          const [to, from] = [byId.get(pair[0]), byId.get(textOf(pair[1]) ?? "")];
          return to?.parentId === owner && from?.parentId === typeId && copiesInto(to, from);
        },
      );
      if (copies.length > 0) block.copies = Object.fromEntries(copies);
    }
    blocks.push(block);
  }
  return { columns, blocks };
}

/** What a `fields` block shows: the ones it names, or those no block names. */
export function fieldsOfBlock<F extends { id: string }>(
  block: RecordBlock,
  layout: RecordLayout,
  fields: F[],
): F[] {
  if (block.fieldIds) {
    const byId = new Map(fields.map((field) => [field.id, field]));
    return block.fieldIds.flatMap((id) => byId.get(id) ?? []);
  }
  const named = new Set(
    layout.blocks
      .filter((other) => other.kind === "fields" || other.kind === "numbers")
      .flatMap((other) => other.fieldIds ?? []),
  );
  return fields.filter((field) => !named.has(field.id));
}

/** Whether a value of one field can be put in another as it is. */
export const copiesInto = (to: Pick<Node, "kind" | "config">, from: typeof to) =>
  to.kind === from.kind &&
  to.kind !== "calculation" &&
  // A link to a customer is not one to a supplier.
  to.config?.targetTypeId === from.config?.targetTypeId;

/** Kinds whose stored value is the very thing an "is" filter names. */
const CHOICES = new Set(["buttonselect", "dropdownselect", "toggle"]);

/**
 * What a record added from a `related` block starts with: the link, what it
 * copies, and what the block's own filter asks for. Something added under "To do" that then
 * appears somewhere else looks lost.
 */
export function startingValues(
  block: RecordBlock,
  entryId: string,
  fields: Pick<Node, "id" | "kind">[],
  record: Record<string, unknown> = {},
): Record<string, unknown> {
  const kindOf = (id: string) => fields.find((field) => field.id === id)?.kind ?? "";
  const values: Record<string, unknown> = {};
  for (const [to, from] of Object.entries(block.copies ?? {}))
    if (record[from] !== undefined && record[from] !== null) values[to] = record[from];
  if (block.filter?.match === "all")
    for (const one of block.filter.conditions)
      if (!("conditions" in one) && one.op === "eq" && CHOICES.has(kindOf(one.fieldId)))
        values[one.fieldId] = one.value;
  if (block.fieldId)
    values[block.fieldId] = kindOf(block.fieldId) === "multiselect" ? [entryId] : entryId;
  return values;
}

/** Kinds worth reading at a glance, in the strip across the top. */
const AT_A_GLANCE = new Set(["calculation", "money"]);

/**
 * What a maker starts from: the record on the left, what points at it in the
 * middle, and what was said about it on the right.
 */
export function suggestLayout(typeId: string, nodes: Node[]): RecordLayout {
  const own = nodes.filter((node) => node.parentId === typeId && node.config?.hidden !== true);
  const numbers = own.filter((node) => AT_A_GLANCE.has(node.kind)).slice(0, 4);
  return {
    columns: ["narrow", "wide", "narrow"],
    blocks: [
      ...(numbers.length > 0
        ? [{ kind: "numbers" as const, column: 0, fieldIds: numbers.map((node) => node.id) }]
        : []),
      { kind: "fields", column: 1 },
      ...relationsTo(typeId, nodes)
        .slice(0, 6)
        .map(({ table, field }) => ({
          kind: "related" as const,
          column: 2,
          typeId: table.id,
          fieldId: field.id,
        })),
      ...own
        .filter((node) => node.kind === "object")
        .map((node) => ({ kind: "nested" as const, column: 2, typeId: node.id })),
      { kind: "timeline", column: 3 },
      { kind: "comments", column: 3 },
    ],
  };
}

/** Move a block among those of its column: that is the order a reader sees. */
export function moveBlock(blocks: RecordBlock[], index: number, by: 1 | -1): RecordBlock[] {
  const moved = blocks[index];
  if (!moved) return blocks;
  for (let other = index + by; other >= 0 && other < blocks.length; other += by) {
    if (blocks[other]?.column !== moved.column) continue;
    const next = [...blocks];
    next[index] = blocks[other] as RecordBlock;
    next[other] = moved;
    return next;
  }
  return blocks;
}
