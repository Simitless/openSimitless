import type {
  FieldLike,
  WidgetAggregate,
  WidgetConfigEditorProps,
  WidgetContext,
  WidgetPlugin,
  WidgetProps,
  WidgetStatsResult,
} from "@simitless/plugin-sdk/client";
import { defineClientPlugin } from "@simitless/plugin-sdk/client";
import type { EChartsCoreOption } from "echarts/core";
import { useEffect, useRef, useState } from "react";
import EChart from "./EChart";

/**
 * Dashboard widgets (M44 Phase 2): `stat` and `graph`, the two the platform
 * has always had, as the first plugins on `WidgetPlugin` — a markdown,
 * iframe or pivot widget is another package on the same contract.
 */

const AGGREGATES: WidgetAggregate[] = ["count", "sum", "avg", "min", "max"];
const NUMERIC_KINDS = ["number", "money", "slider", "rating", "duration", "cumulvote", "order"];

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
] as const;

const COLORS = ["#2563eb", "#16a34a", "#f59e0b", "#dc2626", "#7c3aed", "#0891b2", "#be185d"];

/** Every graph type renders from the same 1-D grouped stats rows (M40). */
function chartOption(
  data: { key: string; value: number }[],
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
      return { ...base, series: [{ type: "funnel", data: named, label: { fontSize: 11 } }] };
    case "treemap":
      return { ...base, series: [{ type: "treemap", data: named, breadcrumb: { show: false } }] };
    case "gauge": {
      const total = Math.round(values.reduce((sum, value) => sum + value, 0) * 100) / 100;
      return {
        ...base,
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
    case "hbar":
      return {
        ...base,
        grid: { ...grid, left: 80 },
        xAxis: { type: "value", axisLabel: { fontSize: 11 } },
        yAxis: { type: "category", data: keys, axisLabel: { fontSize: 11 } },
        series: [{ type: "bar", data: values }],
      };
    case "line":
    case "area":
      return {
        ...base,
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
  request: { typeId: string; agg: WidgetAggregate; fieldId?: string; groupBy?: string } | undefined,
): WidgetStatsResult | undefined {
  const [result, setResult] = useState<WidgetStatsResult | undefined>(undefined);
  const generation = useRef(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: deps compared by value (JSON.stringify), not reference — request is a fresh object every render
  useEffect(() => {
    setResult(undefined);
    if (!request) return;
    const mine = ++generation.current;
    context.stats(request).then((value) => {
      if (generation.current === mine) setResult(value);
    });
  }, [JSON.stringify(request)]);

  return result;
}

function numericFields(fields: FieldLike[]): FieldLike[] {
  return fields.filter((field) => NUMERIC_KINDS.includes(field.kind));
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

const stat: WidgetPlugin = {
  kind: "stat",
  name: "Stat",
  icon: "🔢",
  needsType: true,
  ConfigEditor: AggFieldEditor,
  Widget({ typeId, config, context }: WidgetProps) {
    const agg = (config.agg as WidgetAggregate | undefined) ?? "count";
    const fieldId = typeof config.fieldId === "string" ? config.fieldId : undefined;
    const result = useStats(context, typeId ? { typeId, agg, fieldId } : undefined);
    const value = result && "value" in result ? result.value : undefined;
    return (
      <p className="text-3xl font-bold tabular-nums">
        {value === undefined ? "…" : Math.round((value + Number.EPSILON) * 100) / 100}
      </p>
    );
  },
};

const graph: WidgetPlugin = {
  kind: "graph",
  name: "Graph",
  icon: "📈",
  needsType: true,
  ConfigEditor(props: WidgetConfigEditorProps) {
    const { config, onChange, fields } = props;
    return (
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
      </>
    );
  },
  Widget({ typeId, config, context }: WidgetProps) {
    const agg = (config.agg as WidgetAggregate | undefined) ?? "count";
    const fieldId = typeof config.fieldId === "string" ? config.fieldId : undefined;
    const groupBy = typeof config.groupByFieldId === "string" ? config.groupByFieldId : undefined;
    const result = useStats(context, typeId ? { typeId, agg, fieldId, groupBy } : undefined);
    const rows = Array.isArray(result) ? result : undefined;
    if (!rows) return <p className="text-gray-400">…</p>;
    return (
      <EChart option={chartOption(rows, config.graphType as string | undefined)} height={220} />
    );
  },
};

export default defineClientPlugin({
  name: "@simitless/widgets",
  widgets: [stat, graph],
});
