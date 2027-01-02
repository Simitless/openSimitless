import type {
  FieldLike,
  WidgetAggregate,
  WidgetConfigEditorProps,
  WidgetContext,
  WidgetFilter,
  WidgetPlugin,
  WidgetProps,
  WidgetSeriesRequest,
  WidgetSeriesResult,
  WidgetStatsResult,
} from "@simitless/plugin-sdk/client";
import { DayOperandInput, defineClientPlugin } from "@simitless/plugin-sdk/client";
import type { EChartsCoreOption } from "echarts/core";
import { useEffect, useRef, useState } from "react";
import EChart from "./EChart";
import { heatmapData, sankeyData, type TwoDeeRow } from "./twoDee";

/**
 * Dashboard widgets (M44 Phase 2): `stat` and `graph`, the two the platform
 * has always had, as the first plugins on `WidgetPlugin` — a markdown,
 * iframe or pivot widget is another package on the same contract.
 */

const AGGREGATES: WidgetAggregate[] = ["count", "sum", "avg", "min", "max"];
const NUMERIC_KINDS = ["number", "money", "slider", "rating", "duration", "cumulvote", "order"];
/** Fields an x/y chart accepts on x: any numeric, or a date/datetime. */
const X_KINDS = [...NUMERIC_KINDS, "voting", "indexselect", "identicode", "date", "datetime"];
const MAX_SERIES = 10;
/** Chart types that can draw multi-series x/y points. */
export const XY_TYPES = ["line", "area", "bar", "scatter"] as const;

export const GRAPH_TYPES = [
  "bar",
  "hbar",
  "line",
  "area",
  "pie",
  "donut",
  "rose",
  "funnel",
  "treemap",
  "gauge",
  "heatmap",
  "sankey",
  "histogram",
] as const;

/** M40 P2 — the types that need a second grouping dimension. */
export const TWO_DEE_TYPES = new Set(["heatmap", "sankey"]);

/**
 * M40 P3 — the histogram is its own type rather than a mode of the heatmap.
 *
 * It consumes the same `{key, key2, value}` cells and draws with the same
 * series, but it asks a different question (how are two *measurements*
 * distributed, rather than which *categories* co-occur) and takes different
 * configuration — two numeric fields and a bin count, no aggregate, no
 * grouping. Hiding that behind "heatmap, but the fields are numbers" would
 * make the chart silently change meaning when somebody swapped a field.
 */
export const HISTOGRAM = "histogram";

/** Bin counts offered in the editor; the ends match the server's 2..20. */
const BIN_CHOICES = [2, 5, 10, 20];
const DEFAULT_BINS = 10;

/**
 * M40 P2 — per-widget size presets. The chart's height is the plugin's half
 * of the preset; `xl` additionally spans the dashboard grid's full row,
 * which is the host's half (the grid is its layout, not the widget's — see
 * `dashboardRender.tsx`). One knob, read twice, rather than two knobs that
 * can disagree.
 */
function chartHeight(config: Record<string, unknown>): number {
  switch (config.size) {
    case "s":
      return 140;
    case "l":
      return 320;
    case "xl":
      return 360;
    default:
      return 220;
  }
}

const COLORS = ["#2563eb", "#16a34a", "#f59e0b", "#dc2626", "#7c3aed", "#0891b2", "#be185d"];

/**
 * M40 P2 — the zoom/export toolbox. Every chart can save itself as an image;
 * only a chart with axes has anything to zoom, and offering dataZoom on a
 * pie draws dead buttons. `restore` rides with zoom because it is the undo —
 * a zoom you cannot leave is a trap, not a tool.
 */
function toolboxFor(cartesian: boolean) {
  return {
    right: 4,
    feature: cartesian
      ? { dataZoom: { yAxisIndex: "none" }, restore: {}, saveAsImage: {} }
      : { saveAsImage: {} },
  };
}

/** Every graph type renders from the same grouped stats rows (M40). */
function chartOption(
  data: { key: string; key2?: string; value: number }[],
  graphType?: string,
): EChartsCoreOption {
  const keys = data.map((row) => row.key);
  const values = data.map((row) => row.value);
  const named = data.map((row) => ({ name: row.key, value: row.value }));
  const base = { color: COLORS, backgroundColor: "transparent", tooltip: {} };
  const grid = { left: 44, right: 16, top: 24, bottom: 28 };

  switch (graphType) {
    case "pie":
    case "donut":
    case "rose":
      return {
        ...base,
        toolbox: toolboxFor(false),
        series: [
          {
            type: "pie",
            radius: graphType === "donut" ? ["40%", "70%"] : "70%",
            ...(graphType === "rose" ? { roseType: "radius" } : {}),
            data: named,
            label: { fontSize: 11 },
          },
        ],
      };
    case "funnel":
      return {
        ...base,
        toolbox: toolboxFor(false),
        series: [{ type: "funnel", data: named, label: { fontSize: 11 } }],
      };
    case "treemap":
      return {
        ...base,
        toolbox: toolboxFor(false),
        series: [{ type: "treemap", data: named, breadcrumb: { show: false } }],
      };
    case "gauge": {
      const total = Math.round(values.reduce((sum, value) => sum + value, 0) * 100) / 100;
      return {
        ...base,
        toolbox: toolboxFor(false),
        series: [
          {
            type: "gauge",
            progress: { show: true },
            max: Math.max(total, 1),
            data: [{ value: total }],
            detail: { fontSize: 18 },
            axisLabel: { show: false },
          },
        ],
      };
    }
    // M40 P2 — the two-dimensional types, from `{key, key2, value}` cells.
    // M40 P3 — a histogram is the same picture of pre-binned numbers, so it
    // draws through the same branch; only the axis keys differ (bin ranges
    // rather than category values).
    case "heatmap":
    case HISTOGRAM: {
      const map = heatmapData(data as TwoDeeRow[]);
      return {
        ...base,
        toolbox: toolboxFor(true),
        grid: { ...grid, bottom: 44 },
        xAxis: { type: "category", data: map.xKeys, axisLabel: { fontSize: 11 } },
        yAxis: { type: "category", data: map.yKeys, axisLabel: { fontSize: 11 } },
        visualMap: {
          min: 0,
          max: Math.max(map.max, 1),
          calculable: true,
          orient: "horizontal",
          left: "center",
          bottom: 0,
          itemHeight: 80,
          textStyle: { fontSize: 10 },
        },
        series: [
          {
            type: "heatmap",
            data: map.cells,
            // A 20×20 histogram is 400 cells; printing a number in each one
            // paints the chart grey. The threshold is where a label still
            // has room to be read rather than where it stops fitting.
            label: { show: map.cells.length <= 120, fontSize: 10 },
          },
        ],
      };
    }
    case "sankey": {
      const flow = sankeyData(data as TwoDeeRow[]);
      return {
        ...base,
        toolbox: toolboxFor(false),
        series: [
          {
            type: "sankey",
            data: flow.nodes,
            links: flow.links,
            label: { fontSize: 11 },
            lineStyle: { color: "gradient", curveness: 0.5 },
          },
        ],
      };
    }
    case "hbar":
      return {
        ...base,
        toolbox: toolboxFor(true),
        grid: { ...grid, left: 80 },
        xAxis: { type: "value", axisLabel: { fontSize: 11 } },
        yAxis: { type: "category", data: keys, axisLabel: { fontSize: 11 } },
        series: [{ type: "bar", data: values }],
      };
    case "line":
    case "area":
      return {
        ...base,
        toolbox: toolboxFor(true),
        grid,
        xAxis: { type: "category", data: keys, axisLabel: { fontSize: 11 } },
        yAxis: { type: "value", axisLabel: { fontSize: 11 } },
        series: [
          {
            type: "line",
            smooth: true,
            ...(graphType === "area" ? { areaStyle: {} } : {}),
            data: values,
          },
        ],
      };
    default:
      return {
        ...base,
        toolbox: toolboxFor(true),
        grid,
        xAxis: { type: "category", data: keys, axisLabel: { fontSize: 11 } },
        yAxis: { type: "value", axisLabel: { fontSize: 11 } },
        series: [{ type: "bar", data: values }],
      };
  }
}

/**
 * Fetches `context.stats(request)` on mount and whenever the request
 * changes. A plain `useState`/`useEffect` hook rather than react-query —
 * the SDK's convention for a host capability call (see
 * `FieldInputContext.searchEntries`), which keeps the widgets package's only
 * dependency beyond the SDK the one it actually needs (echarts).
 *
 * Guards against a slow, stale response landing after a newer request: a
 * generation counter, bumped on every effect run, drops any result whose
 * generation doesn't match the latest by the time it resolves.
 */
function useStats(
  context: WidgetContext,
  request: Parameters<WidgetContext["stats"]>[0] | undefined,
): { result?: WidgetStatsResult; failed: boolean } {
  const [result, setResult] = useState<WidgetStatsResult | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const generation = useRef(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: deps compared by value (JSON.stringify), not reference — request is a fresh object every render
  useEffect(() => {
    setResult(undefined);
    setFailed(false);
    if (!request) return;
    const mine = ++generation.current;
    context.stats(request).then(
      (value) => {
        if (generation.current === mine) setResult(value);
      },
      // A refusal is an ordinary outcome now that the endpoint enforces the
      // read controls: a widget can name a field, or a whole table, this
      // viewer may not read. Without this the rejection is unhandled and the
      // card sits on its loading ellipsis forever, which reads as a hang.
      () => {
        if (generation.current === mine) setFailed(true);
      },
    );
  }, [JSON.stringify(request)]);

  return { result, failed };
}

function numericFields(fields: FieldLike[]): FieldLike[] {
  // A formula may give text, and then there is nothing to add up; most give a number.
  return fields.filter((field) => [...NUMERIC_KINDS, "calculation"].includes(field.kind));
}

/**
 * B31 — multi-series x/y chart (legacy graph mechanics): raw points, one
 * series per y field, x numeric or time.
 */
function xyChartOption(result: WidgetSeriesResult, graphType?: string): EChartsCoreOption {
  const type = graphType === "bar" ? "bar" : graphType === "scatter" ? "scatter" : "line";
  return {
    color: COLORS,
    backgroundColor: "transparent",
    toolbox: toolboxFor(true),
    tooltip: { trigger: type === "scatter" ? "item" : "axis" },
    legend: result.series.length > 1 ? { top: 0, textStyle: { fontSize: 11 } } : undefined,
    grid: { left: 44, right: 16, top: result.series.length > 1 ? 32 : 24, bottom: 28 },
    xAxis: { type: result.xKind === "time" ? "time" : "value", axisLabel: { fontSize: 11 } },
    yAxis: { type: "value", axisLabel: { fontSize: 11 } },
    series: result.series.map((one) => ({
      name: one.label,
      type,
      ...(type === "line" ? { smooth: true, symbolSize: 4 } : {}),
      ...(graphType === "area" ? { areaStyle: {} } : {}),
      // B35: a `datetime` x arrives as an instant and plots as one. A `date`
      // arrives as "YYYY-MM-DD", which a time axis parses as UTC midnight and
      // then draws on the viewer's clock — the legacy off-by-one, which puts
      // every point on the previous day west of UTC. A zone-less date belongs
      // on the day it names, so it is read as local midnight instead.
      data:
        result.xKind === "time"
          ? one.points.map(([x, y]) => [
              typeof x === "string" && x.length === 10 ? `${x}T00:00` : x,
              y,
            ])
          : one.points,
    })),
  };
}

/** Same host-capability convention as useStats, for the series endpoint. */
function useSeries(
  context: WidgetContext,
  request: WidgetSeriesRequest | undefined,
): WidgetSeriesResult | undefined {
  const [result, setResult] = useState<WidgetSeriesResult | undefined>(undefined);
  const generation = useRef(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: deps compared by value (JSON.stringify), not reference — request is a fresh object every render
  useEffect(() => {
    setResult(undefined);
    if (!request) return;
    const mine = ++generation.current;
    context.series(request).then((value) => {
      if (generation.current === mine) setResult(value);
    });
  }, [JSON.stringify(request)]);

  return result;
}

/** The widget's stored filters (flat {fieldId, op, value} rows). */
function filtersOf(config: Record<string, unknown>): WidgetFilter[] {
  return Array.isArray(config.filters) ? (config.filters as WidgetFilter[]) : [];
}

const OPS_BY_FAMILY: Record<string, string[]> = {
  numeric: ["eq", "neq", "gt", "gte", "lt", "lte", "empty", "notEmpty"],
  text: ["eq", "neq", "contains", "empty", "notEmpty"],
  // A date used to be offered text's list: `contains`, which the server
  // refuses for one, and no way to say before or after (B161).
  day: ["eq", "neq", "gt", "gte", "lt", "lte", "empty", "notEmpty"],
};

/** Rounded down to a day, a month or a year before they group. */
const DATE_KINDS = ["date", "datetime"];
const DAY_KINDS = ["date", "datetime", "startend"];

function opsFor(field: FieldLike | undefined): string[] {
  if (!field) return OPS_BY_FAMILY.text!;
  if (DAY_KINDS.includes(field.kind)) return OPS_BY_FAMILY.day!;
  return [...NUMERIC_KINDS, "calculation"].includes(field.kind)
    ? OPS_BY_FAMILY.numeric!
    : OPS_BY_FAMILY.text!;
}

/**
 * B31 — per-widget filters (legacy: every graph was a saved search). A flat
 * AND list, deliberately simpler than the entries area's nested tree: a
 * widget scopes itself ("status = active"), it doesn't express algebra.
 */
function FiltersEditor({ config, onChange, fields }: WidgetConfigEditorProps) {
  const filters = filtersOf(config);
  const set = (next: WidgetFilter[]) =>
    onChange({ ...config, filters: next.length > 0 ? next : undefined });
  return (
    <div className="basis-full space-y-1">
      {filters.map((filter, index) => {
        const field = fields.find((candidate) => candidate.id === filter.fieldId);
        const needsValue = filter.op !== "empty" && filter.op !== "notEmpty";
        return (
          <div key={index} className="flex items-center gap-1 text-sm">
            <select
              className="rounded border px-1.5 py-0.5"
              value={filter.fieldId}
              onChange={(event) => {
                const nextField = fields.find((candidate) => candidate.id === event.target.value);
                set(
                  filters.map((candidate, i) =>
                    i === index
                      ? {
                          fieldId: event.target.value,
                          op: opsFor(nextField)[0] ?? "eq",
                          value: "",
                        }
                      : candidate,
                  ),
                );
              }}
            >
              {fields.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.name}
                </option>
              ))}
            </select>
            <select
              className="rounded border px-1.5 py-0.5"
              value={filter.op}
              onChange={(event) =>
                set(
                  filters.map((candidate, i) =>
                    i === index ? { ...candidate, op: event.target.value } : candidate,
                  ),
                )
              }
            >
              {opsFor(field).map((op) => (
                <option key={op} value={op}>
                  {op}
                </option>
              ))}
            </select>
            {needsValue && field && DAY_KINDS.includes(field.kind) && (
              <DayOperandInput
                className="rounded border px-1.5 py-0.5"
                value={filter.value}
                onChange={(value) =>
                  set(
                    filters.map((candidate, i) =>
                      i === index ? { ...candidate, value } : candidate,
                    ),
                  )
                }
              />
            )}
            {needsValue && !(field && DAY_KINDS.includes(field.kind)) && (
              <input
                className="w-28 rounded border px-1.5 py-0.5"
                value={
                  filter.value === undefined || filter.value === null ? "" : String(filter.value)
                }
                onChange={(event) => {
                  const raw = event.target.value;
                  // Numeric fields compare numerically server-side — the
                  // value's JSON type decides, so parse when it parses.
                  const numeric = field && NUMERIC_KINDS.includes(field.kind);
                  const value =
                    numeric && raw !== "" && Number.isFinite(Number(raw)) ? Number(raw) : raw;
                  set(
                    filters.map((candidate, i) =>
                      i === index ? { ...candidate, value } : candidate,
                    ),
                  );
                }}
              />
            )}
            <button
              type="button"
              className="text-gray-500 dark:text-gray-400 hover:text-red-600 dark:text-red-400"
              title="Remove this filter"
              onClick={() => set(filters.filter((_, i) => i !== index))}
            >
              ×
            </button>
          </div>
        );
      })}
      <button
        type="button"
        className="text-sm text-blue-600 hover:underline"
        data-testid="widget-add-filter"
        onClick={() => {
          const first = fields[0];
          if (first)
            set([...filters, { fieldId: first.id, op: opsFor(first)[0] ?? "eq", value: "" }]);
        }}
      >
        + filter
      </button>
    </div>
  );
}

function AggFieldEditor({
  config,
  onChange,
  fields,
}: WidgetConfigEditorProps & { children?: never }) {
  const agg = (config.agg as WidgetAggregate | undefined) ?? "count";
  return (
    <>
      <select
        className="rounded border px-2 py-1"
        data-testid="widget-agg"
        value={agg}
        onChange={(event) => onChange({ ...config, agg: event.target.value, fieldId: undefined })}
      >
        {AGGREGATES.map((candidate) => (
          <option key={candidate} value={candidate}>
            {candidate}
          </option>
        ))}
      </select>
      {agg !== "count" && (
        <select
          className="rounded border px-2 py-1"
          data-testid="widget-field"
          value={typeof config.fieldId === "string" ? config.fieldId : ""}
          onChange={(event) => onChange({ ...config, fieldId: event.target.value || undefined })}
        >
          <option value="">field…</option>
          {numericFields(fields).map((field) => (
            <option key={field.id} value={field.id}>
              {field.name}
            </option>
          ))}
        </select>
      )}
    </>
  );
}

/**
 * 246000 is a number to count the digits of. Grouped as the reader writes
 * numbers, and with the currency of the field it adds up, where it has one.
 */
function amountText(value: number, fields: FieldLike[] | undefined, fieldId: string | undefined) {
  const field = fields?.find((candidate) => candidate.id === fieldId);
  const named = field?.config.currency;
  const currency =
    typeof named === "string" && named ? named : field?.kind === "money" ? "EUR" : undefined;
  return new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 2,
    // To the cent below a thousand; above it, nobody reads them.
    ...(currency && { style: "currency", currency }),
    ...(currency && Math.abs(value) >= 1000 && { maximumFractionDigits: 0 }),
  }).format(value);
}

const stat: WidgetPlugin = {
  kind: "stat",
  name: "Stat",
  icon: "🔢",
  needsType: true,
  ConfigEditor: (props) => (
    <>
      <AggFieldEditor {...props} />
      <FiltersEditor {...props} />
    </>
  ),
  Widget({ typeId, config, fields, context }: WidgetProps) {
    const agg = (config.agg as WidgetAggregate | undefined) ?? "count";
    const filters = filtersOf(config);
    const fieldId = typeof config.fieldId === "string" ? config.fieldId : undefined;
    const { result, failed } = useStats(
      context,
      typeId
        ? { typeId, agg, fieldId, filters: filters.length > 0 ? filters : undefined }
        : undefined,
    );
    const value = result && "value" in result ? result.value : undefined;
    if (failed) return <p className="text-gray-500 dark:text-gray-400">No access to this data.</p>;
    return (
      <p className="text-3xl font-bold tabular-nums">
        {value === undefined
          ? "…"
          : amountText(value, fields, agg === "count" ? undefined : fieldId)}
      </p>
    );
  },
};

/** B31 x/y editor: one x field, up to ten numeric y fields as the series. */
function XySeriesEditor({ config, onChange, fields }: WidgetConfigEditorProps) {
  const xFields = fields.filter((field) => X_KINDS.includes(field.kind));
  const yFields = Array.isArray(config.yFieldIds) ? (config.yFieldIds as string[]) : [];
  const candidates = numericFields(fields).filter((field) => !yFields.includes(field.id));
  return (
    <>
      <select
        className="rounded border px-2 py-1"
        data-testid="widget-xfield"
        value={typeof config.xFieldId === "string" ? config.xFieldId : ""}
        onChange={(event) => onChange({ ...config, xFieldId: event.target.value || undefined })}
      >
        <option value="">x axis…</option>
        {xFields.map((field) => (
          <option key={field.id} value={field.id}>
            {field.name}
          </option>
        ))}
      </select>
      <span className="flex flex-wrap items-center gap-1">
        {yFields.map((id) => {
          const field = fields.find((candidate) => candidate.id === id);
          return (
            <span
              key={id}
              className="flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-sm"
            >
              {field?.name ?? id}
              <button
                type="button"
                className="text-gray-500 dark:text-gray-400 hover:text-red-600 dark:text-red-400"
                onClick={() =>
                  onChange({
                    ...config,
                    yFieldIds: yFields.filter((candidate) => candidate !== id),
                  })
                }
              >
                ×
              </button>
            </span>
          );
        })}
        {yFields.length < MAX_SERIES && candidates.length > 0 && (
          <select
            className="rounded border px-2 py-1"
            data-testid="widget-add-series"
            value=""
            onChange={(event) => {
              if (event.target.value)
                onChange({ ...config, yFieldIds: [...yFields, event.target.value] });
            }}
          >
            <option value="">+ series…</option>
            {candidates.map((field) => (
              <option key={field.id} value={field.id}>
                {field.name}
              </option>
            ))}
          </select>
        )}
      </span>
      <select
        className="rounded border px-2 py-1"
        data-testid="widget-graphtype"
        value={typeof config.graphType === "string" ? config.graphType : "line"}
        onChange={(event) => onChange({ ...config, graphType: event.target.value })}
      >
        {XY_TYPES.map((candidate) => (
          <option key={candidate} value={candidate}>
            {candidate}
          </option>
        ))}
      </select>
    </>
  );
}

/**
 * M40 P3 — the histogram's own controls: two numeric axes and a bin count.
 *
 * No aggregate and no "group by": the cells are counts of records, and the
 * axes are the fields themselves rather than something to group on. The bin
 * count is a select rather than a number input so the stored value is always
 * one the server accepts — an out-of-range number typed into a box would be
 * clamped silently, which reads as the control not working.
 */
function HistogramEditor({ config, onChange, fields }: WidgetConfigEditorProps) {
  const numeric = numericFields(fields);
  return (
    <>
      <select
        className="rounded border px-2 py-1"
        data-testid="widget-binx"
        value={typeof config.binXFieldId === "string" ? config.binXFieldId : ""}
        onChange={(event) => onChange({ ...config, binXFieldId: event.target.value || undefined })}
      >
        <option value="">x axis…</option>
        {numeric.map((field) => (
          <option key={field.id} value={field.id}>
            {field.name}
          </option>
        ))}
      </select>
      <select
        className="rounded border px-2 py-1"
        data-testid="widget-biny"
        value={typeof config.binYFieldId === "string" ? config.binYFieldId : ""}
        onChange={(event) => onChange({ ...config, binYFieldId: event.target.value || undefined })}
      >
        <option value="">y axis…</option>
        {numeric
          .filter((field) => field.id !== config.binXFieldId)
          .map((field) => (
            <option key={field.id} value={field.id}>
              {field.name}
            </option>
          ))}
      </select>
      <select
        className="rounded border px-2 py-1"
        data-testid="widget-bins"
        title="Bins per axis"
        value={typeof config.bins === "number" ? config.bins : DEFAULT_BINS}
        onChange={(event) => onChange({ ...config, bins: Number(event.target.value) })}
      >
        {BIN_CHOICES.map((count) => (
          <option key={count} value={count}>
            {count} bins
          </option>
        ))}
      </select>
    </>
  );
}

const graph: WidgetPlugin = {
  kind: "graph",
  name: "Graph",
  icon: "📈",
  needsType: true,
  ConfigEditor(props: WidgetConfigEditorProps) {
    const { config, onChange, fields } = props;
    const mode = config.mode === "xy" ? "xy" : "grouped";
    return (
      <>
        <select
          className="rounded border px-2 py-1"
          data-testid="widget-mode"
          value={mode}
          onChange={(event) =>
            onChange({
              ...config,
              mode: event.target.value === "xy" ? "xy" : undefined,
              graphType: undefined,
            })
          }
        >
          <option value="grouped">grouped</option>
          <option value="xy">x / y series</option>
        </select>
        {mode === "xy" ? (
          <XySeriesEditor {...props} />
        ) : (
          <>
            {/* M40 P3 — a histogram counts records into bins of its own two
                numeric axes, so an aggregate and a group-by are not controls
                it has. Leaving them visible would offer knobs the request
                does not carry. */}
            {config.graphType !== HISTOGRAM && (
              <>
                <AggFieldEditor {...props} />
                <select
                  className="rounded border px-2 py-1"
                  data-testid="widget-groupby"
                  value={typeof config.groupByFieldId === "string" ? config.groupByFieldId : ""}
                  onChange={(event) =>
                    onChange({ ...config, groupByFieldId: event.target.value || undefined })
                  }
                >
                  <option value="">group by…</option>
                  {fields.map((field) => (
                    <option key={field.id} value={field.id}>
                      {field.name}
                    </option>
                  ))}
                </select>
                {/* B35 P3 — only a date has a granularity to choose. Grouping
                    a text column "by month" is not a thing, and offering it would
                    be a control that does nothing on most fields. */}
                {DATE_KINDS.includes(
                  fields.find((field) => field.id === config.groupByFieldId)?.kind ?? "",
                ) && (
                  <select
                    className="rounded border px-2 py-1"
                    data-testid="widget-groupunit"
                    title="Group dates by"
                    value={typeof config.groupUnit === "string" ? config.groupUnit : "day"}
                    onChange={(event) => onChange({ ...config, groupUnit: event.target.value })}
                  >
                    <option value="day">per day</option>
                    <option value="month">per month</option>
                    <option value="year">per year</option>
                  </select>
                )}
              </>
            )}
            <select
              className="rounded border px-2 py-1"
              data-testid="widget-graphtype"
              value={typeof config.graphType === "string" ? config.graphType : "bar"}
              onChange={(event) => onChange({ ...config, graphType: event.target.value })}
            >
              {GRAPH_TYPES.map((candidate) => (
                <option key={candidate} value={candidate}>
                  {candidate}
                </option>
              ))}
            </select>
            {/* M40 P2 — a heatmap or sankey is a chart of two dimensions, so
                the second field appears exactly when a type that reads it is
                chosen. The sort select disappears for the same reason it is
                ignored server-side: a grid's axes have one honest order. */}
            {TWO_DEE_TYPES.has(String(config.graphType)) && (
              <>
                <select
                  className="rounded border px-2 py-1"
                  data-testid="widget-groupby2"
                  value={typeof config.groupBy2FieldId === "string" ? config.groupBy2FieldId : ""}
                  onChange={(event) =>
                    onChange({ ...config, groupBy2FieldId: event.target.value || undefined })
                  }
                >
                  <option value="">then by…</option>
                  {fields
                    .filter((field) => field.id !== config.groupByFieldId)
                    .map((field) => (
                      <option key={field.id} value={field.id}>
                        {field.name}
                      </option>
                    ))}
                </select>
                {DATE_KINDS.includes(
                  fields.find((field) => field.id === config.groupBy2FieldId)?.kind ?? "",
                ) && (
                  <select
                    className="rounded border px-2 py-1"
                    data-testid="widget-groupunit2"
                    title="Group dates by"
                    value={typeof config.groupUnit2 === "string" ? config.groupUnit2 : "day"}
                    onChange={(event) => onChange({ ...config, groupUnit2: event.target.value })}
                  >
                    <option value="day">per day</option>
                    <option value="month">per month</option>
                    <option value="year">per year</option>
                  </select>
                )}
              </>
            )}
            {config.graphType === HISTOGRAM && <HistogramEditor {...props} />}
            {!TWO_DEE_TYPES.has(String(config.graphType)) && config.graphType !== HISTOGRAM && (
              <select
                className="rounded border px-2 py-1"
                data-testid="widget-sort"
                value={`${config.sort === "key" ? "key" : "value"}-${config.dir === "asc" ? "asc" : "desc"}`}
                onChange={(event) => {
                  const [sort, dir] = event.target.value.split("-");
                  onChange({
                    ...config,
                    sort: sort === "key" ? "key" : undefined,
                    dir: dir === "asc" ? "asc" : undefined,
                  });
                }}
              >
                <option value="value-desc">largest first</option>
                <option value="value-asc">smallest first</option>
                <option value="key-asc">by key A→Z</option>
                <option value="key-desc">by key Z→A</option>
              </select>
            )}
          </>
        )}
        <FiltersEditor {...props} />
      </>
    );
  },
  Widget({ typeId, config, context }: WidgetProps) {
    const filters = filtersOf(config);
    const mode = config.mode === "xy" ? "xy" : "grouped";
    const xFieldId = typeof config.xFieldId === "string" ? config.xFieldId : undefined;
    const yFieldIds = Array.isArray(config.yFieldIds) ? (config.yFieldIds as string[]) : [];
    const agg = (config.agg as WidgetAggregate | undefined) ?? "count";
    const fieldId = typeof config.fieldId === "string" ? config.fieldId : undefined;
    const groupBy = typeof config.groupByFieldId === "string" ? config.groupByFieldId : undefined;
    const twoDee = TWO_DEE_TYPES.has(String(config.graphType));
    const groupBy2 =
      twoDee && typeof config.groupBy2FieldId === "string" ? config.groupBy2FieldId : undefined;
    // M40 P3 — the histogram's axes are read only when the histogram is the
    // chosen type, so switching back to a bar chart stops sending them rather
    // than leaving the server to decide which mode a widget carrying both
    // sets of keys is in.
    const histogram = config.graphType === HISTOGRAM;
    const binX =
      histogram && typeof config.binXFieldId === "string" ? config.binXFieldId : undefined;
    const binY =
      histogram && typeof config.binYFieldId === "string" ? config.binYFieldId : undefined;
    const binsReady = Boolean(binX && binY);
    // Narrowed to the union the request declares: a widget saved with a unit
    // a later build renamed falls back to the default rather than sending a
    // value the server would have to guess at.
    const unitOf = (raw: unknown) =>
      raw === "month" || raw === "year" || raw === "day" ? raw : undefined;
    const groupUnit = unitOf(config.groupUnit);
    const height = chartHeight(config);

    const xy = useSeries(
      context,
      mode === "xy" && typeId && xFieldId && yFieldIds.length > 0
        ? { typeId, xFieldId, yFieldIds, filters: filters.length > 0 ? filters : undefined }
        : undefined,
    );
    // A 2-D type without its second field yet sends nothing: half a request
    // would come back as ordinary buckets and draw a heatmap one row tall,
    // which reads as data rather than as an unfinished configuration.
    const { result: grouped, failed: groupedFailed } = useStats(
      context,
      mode === "grouped" && typeId && !(twoDee && !groupBy2) && !(histogram && !binsReady)
        ? {
            typeId,
            agg,
            fieldId,
            groupBy: histogram ? undefined : groupBy,
            groupBy2,
            groupUnit: histogram ? undefined : groupUnit,
            groupUnit2: groupBy2 ? unitOf(config.groupUnit2) : undefined,
            binX,
            binY,
            bins: histogram && typeof config.bins === "number" ? config.bins : undefined,
            filters: filters.length > 0 ? filters : undefined,
            sort: config.sort === "key" && !twoDee && !histogram ? "key" : undefined,
            dir: config.dir === "asc" && !twoDee && !histogram ? "asc" : undefined,
          }
        : undefined,
    );

    if (mode === "xy") {
      if (!xFieldId || yFieldIds.length === 0)
        return (
          <p className="text-gray-500 dark:text-gray-400">
            Pick an x field and at least one series.
          </p>
        );
      if (!xy) return <p className="text-gray-500 dark:text-gray-400">…</p>;
      return (
        <EChart
          option={xyChartOption(xy, config.graphType as string | undefined)}
          height={height}
        />
      );
    }
    if (twoDee && !groupBy2)
      return (
        <p className="text-gray-500 dark:text-gray-400">
          Pick a second field ("then by…") for this chart.
        </p>
      );
    if (histogram && !binsReady)
      return <p className="text-gray-500 dark:text-gray-400">Pick two numeric fields to bin.</p>;
    if (groupedFailed)
      return <p className="text-gray-500 dark:text-gray-400">No access to this data.</p>;
    const rows = Array.isArray(grouped) ? grouped : undefined;
    if (!rows) return <p className="text-gray-500 dark:text-gray-400">…</p>;
    return (
      <EChart option={chartOption(rows, config.graphType as string | undefined)} height={height} />
    );
  },
};

export default defineClientPlugin({
  name: "@simitless/widgets",
  widgets: [stat, graph],
});
