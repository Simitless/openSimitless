import type { AggregateResult } from "@simitless/plugin-sdk/client";

/**
 * The pure half of the pivot: turning the aggregation endpoint's flat group
 * rows into a crosstab with subtotals, without ever putting a sum through
 * float arithmetic.
 *
 * The server sums in exact decimal and answers decimal STRINGS. Every number
 * this module adds — subtotals, the grand total, column totals — is added as
 * decimal strings too, digit by digit over scaled integers (BigInt), so a
 * ledger that balances in the database still balances on screen. The one
 * classic counter-example: 0.1 + 0.2 through floats is 0.30000000000000004,
 * and a bookkeeper reading that stops trusting every other number on the
 * page.
 */

/** Add two decimal strings exactly. Null means "no value", not zero. */
export function addDecimal(a: string | null, b: string | null): string | null {
  if (a === null) return b;
  if (b === null) return a;
  const scaleOf = (value: string) => value.split(".")[1]?.length ?? 0;
  const scale = Math.max(scaleOf(a), scaleOf(b));
  const toScaled = (value: string): bigint => {
    const negative = value.startsWith("-");
    const [whole = "0", frac = ""] = (negative ? value.slice(1) : value).split(".");
    const digits = whole + frac.padEnd(scale, "0");
    const scaled = BigInt(digits || "0");
    return negative ? -scaled : scaled;
  };
  const sum = toScaled(a) + toScaled(b);
  if (scale === 0) return sum.toString();
  const negative = sum < 0n;
  const abs = (negative ? -sum : sum).toString().padStart(scale + 1, "0");
  const whole = abs.slice(0, -scale);
  const frac = abs.slice(-scale).replace(/0+$/, "");
  return `${negative ? "-" : ""}${whole}${frac ? `.${frac}` : ""}`;
}

export interface PivotConfig {
  rows: { fieldId: string; bucket?: "day" | "month" | "year"; rollup?: boolean }[];
  column?: { fieldId: string; bucket?: "day" | "month" | "year" };
  measures: { fieldId: string; fn: "sum" | "avg" | "min" | "max" }[];
}

export interface PivotCell {
  /** Keyed `<fieldId>:<fn>`, plus "count". Decimal strings. */
  values: Record<string, string | null>;
}

export interface PivotRow {
  /** One label per row dimension; trailing nulls on subtotal rows. */
  labels: (string | null)[];
  /** 0 = leaf; 1 = subtotal over the last dimension; rows.length = grand total. */
  depth: number;
  /** Tree mode: how deep this node sits in the rolled-up hierarchy. */
  indent?: number;
  /** One cell per column label (single "" column when no column dimension). */
  cells: Record<string, PivotCell>;
}

export interface PivotTable {
  /** Column labels in first-seen order; [""] when no column dimension. */
  columns: string[];
  rows: PivotRow[];
}

const NONE = "—";
const label = (value: string | null): string => value ?? NONE;

const cellKeys = (config: PivotConfig): string[] => [
  "count",
  ...config.measures.map((measure) => `${measure.fieldId}:${measure.fn}`),
];

/**
 * Merge a group's numbers into a cell. Counts and sums accumulate exactly;
 * avg/min/max cannot be recombined from group values (an average of
 * averages is wrong whenever group sizes differ), so subtotal cells carry
 * null there and the table shows a dash — an honest blank beats a wrong
 * number.
 */
function accumulate(
  into: PivotCell,
  keys: string[],
  count: number,
  measures: Record<string, string | null>,
  exact: boolean,
): void {
  into.values.count = addDecimal(into.values.count ?? null, String(count));
  for (const key of keys) {
    if (key === "count") continue;
    const value = measures[key] ?? null;
    if (!exact && !key.endsWith(":sum")) {
      into.values[key] = null;
      continue;
    }
    into.values[key] = addDecimal(into.values[key] ?? null, value);
  }
}

/**
 * Assemble the crosstab. Groups arrive ordered by their full key (the
 * server's ORDER BY), so leaves of one prefix are adjacent and subtotals can
 * be emitted on prefix change without a second pass.
 */
export function buildPivot(config: PivotConfig, result: AggregateResult): PivotTable {
  const keys = cellKeys(config);
  const emptyCell = (): PivotCell => ({ values: {} });
  const rowDims = config.rows.map((dimension) => dimension.fieldId);
  const columnDim = config.column?.fieldId;

  const columns: string[] = [];
  const seenColumns = new Set<string>();
  interface Node {
    labels: (string | null)[];
    cells: Map<string, PivotCell>;
  }
  const leaves: Node[] = [];
  const leafIndex = new Map<string, Node>();
  const cellFor = (node: Node, column: string): PivotCell => {
    let cell = node.cells.get(column);
    if (!cell) {
      cell = emptyCell();
      node.cells.set(column, cell);
    }
    return cell;
  };

  for (const group of result.groups) {
    const rowLabels = rowDims.map((fieldId) => group.key[fieldId] ?? null);
    const column = columnDim ? label(group.key[columnDim] ?? null) : "";
    if (columnDim && !seenColumns.has(column)) {
      seenColumns.add(column);
      columns.push(column);
    }
    const id = JSON.stringify(rowLabels);
    let leaf = leafIndex.get(id);
    if (!leaf) {
      leaf = { labels: rowLabels, cells: new Map() };
      leafIndex.set(id, leaf);
      leaves.push(leaf);
    }
    // A leaf row sees each (row, column) group exactly once, so its own cells
    // are the server's numbers verbatim — avg/min/max included.
    accumulate(cellFor(leaf, column), keys, group.count, group.measures, true);
    if (columnDim) accumulate(cellFor(leaf, "__total"), keys, group.count, group.measures, false);
  }
  if (!columnDim) columns.push("");
  const columnList = columnDim ? [...columns, "__total"] : columns;

  // Subtotals per first-dimension prefix (only meaningful with 2+ row dims),
  // and one grand total.
  const rows: PivotRow[] = [];
  const grand: Node = { labels: rowDims.map(() => null), cells: new Map() };
  let prefix: string | null = null;
  let prefixNode: Node | null = null;
  const flushPrefix = () => {
    if (prefixNode && rowDims.length > 1)
      rows.push({
        labels: prefixNode.labels,
        depth: 1,
        cells: Object.fromEntries(prefixNode.cells),
      });
    prefixNode = null;
  };

  for (const leaf of leaves) {
    const head = JSON.stringify(leaf.labels[0] ?? null);
    if (head !== prefix) {
      flushPrefix();
      prefix = head;
      prefixNode = {
        labels: [leaf.labels[0] ?? null, ...rowDims.slice(1).map(() => null)],
        cells: new Map(),
      };
    }
    rows.push({ labels: leaf.labels, depth: 0, cells: Object.fromEntries(leaf.cells) });
    for (const [column, cell] of leaf.cells) {
      if (prefixNode) mergeSums(cellFor(prefixNode, column), cell, keys);
      mergeSums(cellFor(grand, column), cell, keys);
    }
  }
  flushPrefix();
  rows.push({
    labels: grand.labels,
    depth: rowDims.length,
    cells: Object.fromEntries(grand.cells),
  });
  return { columns: columnList, rows };
}

/** Fold one cell's counts and sums into another; non-sums go dash. */
function mergeSums(into: PivotCell, from: PivotCell, keys: string[]): void {
  for (const key of keys) {
    const value = from.values[key] ?? null;
    if (key === "count" || key.endsWith(":sum")) {
      into.values[key] = addDecimal(into.values[key] ?? null, value);
    } else {
      into.values[key] = null;
    }
  }
}

/**
 * Substitute relation ids for their labels in every group key the refs cover,
 * so the flat pivot reads "6110 Salaries" instead of `rec_01k2…`. Ids with no
 * label (deleted target, unreadable table) stay raw — visible beats wrong.
 */
export function labelledGroups(result: AggregateResult): AggregateResult {
  const refs = result.refs;
  if (!refs) return result;
  return {
    ...result,
    groups: result.groups.map((group) => ({
      ...group,
      key: Object.fromEntries(
        Object.entries(group.key).map(([fieldId, value]) => [
          fieldId,
          value !== null ? (refs[fieldId]?.labels[value] ?? value) : null,
        ]),
      ),
    })),
  };
}

/**
 * The chart-of-accounts reading: one row dimension whose keys are records of
 * a self-referential table, rolled up their hierarchy. Every ancestor row's
 * sums are the exact decimal fold of its own postings and every descendant's
 * — an account that is both posted to and a parent contributes both.
 *
 * Column dimension and measures behave exactly as in `buildPivot`; the
 * difference is the row axis, which is a tree walked depth-first with
 * children sorted by label.
 */
export function buildTreePivot(config: PivotConfig, result: AggregateResult): PivotTable {
  const dim = config.rows[0];
  const refs = dim ? result.refs?.[dim.fieldId] : undefined;
  const parentOf = refs?.parentOf;
  if (!dim || !parentOf) return buildPivot(config, labelledGroups(result));

  const keys = ["count", ...config.measures.map((measure) => `${measure.fieldId}:${measure.fn}`)];
  const columnDim = config.column?.fieldId;
  const columnRefs = columnDim ? result.refs?.[columnDim] : undefined;

  const columns: string[] = [];
  const seenColumns = new Set<string>();
  const emptyCell = (): PivotCell => ({ values: {} });

  // One node per id that appears as a group key or as an ancestor.
  interface Node {
    id: string | null;
    own: Map<string, PivotCell>;
    total: Map<string, PivotCell>;
    children: Node[];
  }
  const nodes = new Map<string | null, Node>();
  const nodeFor = (id: string | null): Node => {
    let node = nodes.get(id);
    if (!node) {
      node = { id, own: new Map(), total: new Map(), children: [] };
      nodes.set(id, node);
    }
    return node;
  };
  const cellIn = (map: Map<string, PivotCell>, column: string): PivotCell => {
    let cell = map.get(column);
    if (!cell) {
      cell = emptyCell();
      map.set(column, cell);
    }
    return cell;
  };

  for (const group of result.groups) {
    const id = group.key[dim.fieldId] ?? null;
    const rawColumn = columnDim ? (group.key[columnDim] ?? null) : "";
    const column =
      rawColumn === ""
        ? ""
        : rawColumn === null
          ? NONE
          : (columnRefs?.labels[rawColumn] ?? rawColumn);
    if (columnDim && !seenColumns.has(column)) {
      seenColumns.add(column);
      columns.push(column);
    }
    const node = nodeFor(id);
    // Own cells keep the server's numbers verbatim (avg/min/max included) —
    // each (node, column) group arrives exactly once.
    const cell = cellIn(node.own, column);
    cell.values.count = addDecimal(cell.values.count ?? null, String(group.count));
    for (const key of keys) {
      if (key === "count") continue;
      cell.values[key] = addDecimal(cell.values[key] ?? null, group.measures[key] ?? null);
    }
    if (columnDim) mergeSums(cellIn(node.own, "__total"), cell, keys);
  }
  if (!columnDim) columns.push("");
  const columnList = columnDim ? [...columns, "__total"] : columns;

  // Materialise ancestors and attach children; a visited guard makes a data
  // cycle a truncation rather than a hang.
  for (const id of [...nodes.keys()]) {
    let current = id;
    const seen = new Set<string | null>();
    while (current !== null && !seen.has(current)) {
      seen.add(current);
      const parent = parentOf[current] ?? null;
      const parentNode = parent === null ? null : nodeFor(parent);
      const currentNode = nodeFor(current);
      if (parentNode && !parentNode.children.includes(currentNode))
        parentNode.children.push(currentNode);
      current = parent;
    }
  }
  const roots = [...nodes.values()].filter(
    (node) => node.id === null || (parentOf[node.id] ?? null) === null,
  );

  const labelOf = (id: string | null): string => (id === null ? NONE : (refs?.labels[id] ?? id));

  // Totals fold bottom-up: own postings plus every child's total, exactly.
  const totalsOf = (node: Node, visited = new Set<Node>()): Map<string, PivotCell> => {
    if (node.total.size > 0 || visited.has(node)) return node.total;
    visited.add(node);
    for (const [column, cell] of node.own) mergeSums(cellIn(node.total, column), cell, keys);
    for (const child of node.children) {
      for (const [column, cell] of totalsOf(child, visited))
        mergeSums(cellIn(node.total, column), cell, keys);
    }
    // A node that aggregates nothing but its own single group per column may
    // keep the exact avg/min/max the server computed.
    if (node.children.length === 0) {
      node.total = new Map(node.own);
    }
    return node.total;
  };

  const rows: PivotRow[] = [];
  const emit = (node: Node, indent: number, visited = new Set<Node>()) => {
    if (visited.has(node)) return;
    visited.add(node);
    rows.push({
      labels: [labelOf(node.id)],
      depth: node.children.length > 0 ? 1 : 0,
      indent,
      cells: Object.fromEntries(totalsOf(node)),
    });
    for (const child of [...node.children].sort((a, b) =>
      labelOf(a.id).localeCompare(labelOf(b.id)),
    ))
      emit(child, indent + 1, visited);
  };
  for (const root of [...roots].sort((a, b) => labelOf(a.id).localeCompare(labelOf(b.id))))
    emit(root, 0);

  const grand: Map<string, PivotCell> = new Map();
  for (const root of roots)
    for (const [column, cell] of totalsOf(root)) mergeSums(cellIn(grand, column), cell, keys);
  rows.push({ labels: [null], depth: 1, indent: 0, cells: Object.fromEntries(grand) });

  return { columns: columnList, rows };
}
