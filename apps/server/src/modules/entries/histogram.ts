/**
 * M40 P3 — equal-width bins for the 2-D histogram.
 *
 * The heatmap that shipped with M40 P2 charts two *categorical* fields:
 * status × channel, one cell per combination that exists. A histogram asks
 * the other question — how are two NUMERIC fields distributed? — and that
 * needs bins, which is the part with decisions in it.
 *
 * **The edges live here, not in SQL.** The query bins by arithmetic on
 * `(value - min) / width`, and the axis labels are rendered from the same
 * `min` and `width` this function returns. Computing edges in a SQL CTE and
 * labels in JavaScript would give two implementations of one truth, and
 * they would drift the first time somebody changed a rounding rule — so the
 * pure function is the authority and the query is handed its numbers.
 */

export interface HistogramAxis {
  /** Lower edge of the first bin (the data's own minimum). */
  min: number;
  /** Width of every bin. Zero when every value is identical — see below. */
  width: number;
  /** How many bins there actually are (1 in the degenerate case). */
  count: number;
  /** Human labels, one per bin, in bin order. */
  labels: string[];
}

/** Bin counts a dashboard card can actually show; 20×20 = the 400-cell ceiling. */
export const MIN_BINS = 2;
export const MAX_BINS = 20;
export const DEFAULT_BINS = 10;

export function clampBins(raw: unknown): number {
  // `Number(null)` and `Number("")` are both 0 — finite, and so they would
  // sail past the guard below and clamp to MIN_BINS. An absent bin count is
  // not a request for two bins, it is a request for the default.
  if (raw === null || raw === undefined || raw === "") return DEFAULT_BINS;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return DEFAULT_BINS;
  return Math.min(Math.max(Math.trunc(parsed), MIN_BINS), MAX_BINS);
}

/**
 * Round a bin edge to something a human reads without wincing. Bin edges
 * are arithmetic on floats, so 0.1-wide bins otherwise label themselves
 * "0.30000000000000004". Three decimals is past the precision anyone reads
 * off a dashboard axis, and trailing zeroes are dropped.
 */
function edgeLabel(value: number): string {
  return String(Math.round(value * 1000) / 1000);
}

/**
 * Equal-width bins over [min, max].
 *
 * The degenerate case is the one that matters: when every value is the same
 * — one row, or a column of identical numbers — the range is zero. Dividing
 * by it would be a crash or a NaN axis, so it collapses to a SINGLE bin
 * holding everything, which is also the honest picture of that data.
 */
export function histogramAxis(min: number, max: number, bins: number): HistogramAxis {
  const count = clampBins(bins);
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
    return { min, width: 0, count: 1, labels: [edgeLabel(min)] };
  }
  const width = (max - min) / count;
  const labels = Array.from({ length: count }, (_, index) => {
    const low = min + width * index;
    // The last bin's upper edge is the data's max exactly, rather than
    // min + width*count, which floating-point addition can drift past it.
    const high = index === count - 1 ? max : low + width;
    return `${edgeLabel(low)} – ${edgeLabel(high)}`;
  });
  return { min, width, count, labels };
}

/**
 * Which bin a value falls in.
 *
 * The clamp is the classic histogram off-by-one: `floor((max - min) /
 * width)` is exactly `count`, one past the last bin, so the single largest
 * record would land in a bin that does not exist and vanish from its own
 * chart. Values below the minimum cannot occur (the bounds come from the
 * same rows) but are clamped anyway — a NaN or a stale bound must not
 * produce a negative index.
 *
 * Mirrors the SQL in `routes/dashboards.ts`; the e2e asserts the two agree
 * on real rows, which is what keeps this honest.
 */
export function binIndexOf(value: number, axis: HistogramAxis): number {
  // Math.max(NaN, 0) is NaN, so the clamp below cannot sanitise a NaN on its
  // own — it has to be caught before the arithmetic.
  if (!Number.isFinite(value)) return 0;
  if (axis.width <= 0) return 0;
  const raw = Math.floor((value - axis.min) / axis.width);
  return Math.min(Math.max(raw, 0), axis.count - 1);
}

/** A counted (x bin, y bin) pair, as the grouping query returns it. */
export interface HistogramCount {
  x: number;
  y: number;
  value: number;
}

/** A cell in the shape the heatmap renderer already reads. */
export interface HistogramCell {
  key: string;
  key2: string;
  value: number;
}

/**
 * The sparse counts, filled out into the **complete** grid in bin order.
 *
 * Density is not cosmetic here, it is what makes the chart correct. The
 * renderer (`heatmapData`) builds each axis in first-seen order, so with
 * sparse rows a y bin that first appears late lands late on the axis: bins
 * 3 and 5 in the first column, then bin 1 in the second, gives a y axis
 * reading 3, 5, 1. A histogram whose axis is out of order is worse than no
 * histogram. Emitting every cell fixes the order *and* the gaps — an empty
 * bin between two full ones is information about the distribution, and
 * dropping it would draw two adjacent bars that are not adjacent.
 *
 * The zero fill is why these cells count rows rather than aggregating a
 * third field: a bin with no records honestly holds zero *records*, but its
 * average of anything is undefined, and this shape has nowhere to say so.
 * 20×20 is the ceiling, so the full grid is at most 400 cells — the same
 * bound the two-field grouping already draws.
 */
export function histogramGrid(
  xAxis: HistogramAxis,
  yAxis: HistogramAxis,
  counts: HistogramCount[],
): HistogramCell[] {
  const byCell = new Map<string, number>();
  for (const count of counts) byCell.set(`${count.x}:${count.y}`, count.value);
  const cells: HistogramCell[] = [];
  for (let x = 0; x < xAxis.count; x += 1) {
    for (let y = 0; y < yAxis.count; y += 1) {
      cells.push({
        key: xAxis.labels[x] ?? "",
        key2: yAxis.labels[y] ?? "",
        value: byCell.get(`${x}:${y}`) ?? 0,
      });
    }
  }
  return cells;
}
