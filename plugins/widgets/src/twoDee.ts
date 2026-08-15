/**
 * M40 P2 — the data shaping behind the two-dimensional graph types.
 *
 * A heatmap and a sankey both consume the same server rows — `{key, key2,
 * value}` from the stats endpoint's two-field grouping — but ECharts wants
 * them in very different shapes, and both shapes have a subtlety worth
 * keeping out of the render path so it can be unit-tested:
 *
 * - a heatmap needs a *dense* axis pair: every distinct key on x, every
 *   distinct key2 on y, cells addressed by index. The server sends only the
 *   combinations that exist; the grid must not collapse when a column is
 *   sparse.
 * - a sankey needs *globally unique node names*, and the two dimensions can
 *   honestly collide ("yes" flowing into "yes" when both fields are
 *   booleans). ECharts treats identical names as one node, which turns a
 *   collision into a self-loop — and a cycle makes the layout throw, taking
 *   the whole dashboard card with it.
 */

export interface TwoDeeRow {
  key: string;
  key2: string;
  value: number;
}

export interface HeatmapData {
  /** Distinct first-dimension values, in first-seen (server key-sorted) order. */
  xKeys: string[];
  /** Distinct second-dimension values, same ordering rule. */
  yKeys: string[];
  /** [xIndex, yIndex, value] triples, the shape ECharts' heatmap series takes. */
  cells: [number, number, number][];
  max: number;
}

export function heatmapData(rows: TwoDeeRow[]): HeatmapData {
  const xKeys: string[] = [];
  const yKeys: string[] = [];
  const xIndex = new Map<string, number>();
  const yIndex = new Map<string, number>();
  const cells: [number, number, number][] = [];
  let max = 0;
  for (const row of rows) {
    let x = xIndex.get(row.key);
    if (x === undefined) {
      x = xKeys.length;
      xIndex.set(row.key, x);
      xKeys.push(row.key);
    }
    let y = yIndex.get(row.key2);
    if (y === undefined) {
      y = yKeys.length;
      yIndex.set(row.key2, y);
      yKeys.push(row.key2);
    }
    cells.push([x, y, row.value]);
    if (row.value > max) max = row.value;
  }
  return { xKeys, yKeys, cells, max };
}

/**
 * The invisible suffix that keeps a right-side node distinct from a
 * left-side node with the same label. A zero-width space rather than a
 * visible prefix: the chart should say "yes", not "key2: yes", and ECharts
 * keys links by name so the uniqueness has to live *in* the name.
 */
const RIGHT = "​";

export interface SankeyData {
  nodes: { name: string }[];
  links: { source: string; target: string; value: number }[];
}

export function sankeyData(rows: TwoDeeRow[]): SankeyData {
  const nodes: { name: string }[] = [];
  const seen = new Set<string>();
  const links: { source: string; target: string; value: number }[] = [];
  for (const row of rows) {
    const source = row.key;
    const target = row.key2 + RIGHT;
    for (const name of [source, target]) {
      if (!seen.has(name)) {
        seen.add(name);
        nodes.push({ name });
      }
    }
    links.push({ source, target, value: row.value });
  }
  return { nodes, links };
}
