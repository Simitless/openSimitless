import {
  defineClientPlugin,
  HelpTip,
  type ViewConfigEditorProps,
  type ViewPlugin,
  type ViewProps,
  useDisplayZone,
} from "@simitless/plugin-sdk/client";
import { useEffect, useState } from "react";
import {
  buildPivot,
  buildTreePivot,
  labelledGroups,
  type PivotConfig,
  type PivotTable,
} from "./pivot";

/**
 * Pivot — grouped sums with subtotals, over the WHOLE table.
 *
 * Every other view draws the page of records the host hands it. A trial
 * balance is not a page of records: it is one number per account over
 * everything, and fetching fifty thousand rows to add them in a browser is
 * the wrong side of the network for that. So this view asks the host's
 * `context.aggregate` — the server groups and sums in exact decimal, the
 * response is the size of the report, and the live filter bar still applies
 * because the host folds it into every aggregate call.
 */

const NUMERIC_KINDS = new Set(["number", "money", "rating", "slider", "duration"]);
const DATE_KINDS = new Set(["datetime", "date"]);
const RELATION_KINDS = new Set(["objectselect", "objectsuggest"]);
const FN_LABEL = { sum: "Sum", avg: "Average", min: "Min", max: "Max" } as const;

function parseConfig(raw: Record<string, unknown>): PivotConfig {
  const pivot = (raw.pivot ?? {}) as Partial<PivotConfig>;
  return {
    rows: Array.isArray(pivot.rows) ? pivot.rows.slice(0, 2) : [],
    column: pivot.column,
    measures: Array.isArray(pivot.measures) ? pivot.measures.slice(0, 3) : [],
  };
}

function PivotView({ fields, config, context }: ViewProps) {
  const pivot = parseConfig(config);
  const [table, setTable] = useState<PivotTable | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The host's half of the question: its `aggregate` is made again exactly
  // when the table, the live filter or the zone changes (#410), so its
  // identity belongs in the effect's dependencies. `ready` is a boolean. It
  // used to be `rows && aggregate`, which is the function itself, so it took
  // part in the dependencies by accident, and only as long as the host made a
  // new function every render. That is how a filter change reached the pivot
  // at all; it was also every presence update and toolbar click.
  const aggregate = context?.aggregate;
  const ready = pivot.rows.length > 0 && aggregate !== undefined;
  // The query restated as a string so the effect re-runs exactly when the
  // question changes — not when an unrelated render makes a new object. The
  // zone is part of the question: a day bucket is a day on somebody's clock,
  // and switching the view's clock asks again (#398).
  const zone = useDisplayZone();
  const queryKey = JSON.stringify({ pivot, zone });

  // biome-ignore lint/correctness/useExhaustiveDependencies: queryKey IS the pivot's half of the query, serialised, and pivot is re-derived from it each render
  useEffect(() => {
    if (!ready || !aggregate) return;
    let cancelled = false;
    const groupBy = [...pivot.rows, ...(pivot.column ? [pivot.column] : [])];
    aggregate({ groupBy, measures: pivot.measures })
      .then((result) => {
        if (cancelled) return;
        // Rollup mode reads the row axis as a tree (refs carry the labels and
        // the parent map); otherwise labels still replace raw relation ids.
        setTable(
          pivot.rows[0]?.rollup
            ? buildTreePivot(pivot, result)
            : buildPivot(pivot, labelledGroups(result)),
        );
        setTruncated(result.truncated);
        setError(null);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : String(cause));
      });
    return () => {
      cancelled = true;
    };
  }, [queryKey, ready, aggregate]);

  const nameOf = (fieldId: string): string =>
    fields.find((field) => field.id === fieldId)?.name ?? "?";

  if (!aggregate)
    return (
      <p className="text-sm text-gray-500 dark:text-gray-400">
        This view needs the app context to run.
      </p>
    );
  if (pivot.rows.length === 0)
    return (
      <p className="text-sm text-gray-500 dark:text-gray-400">
        Pick at least a row field in the view's settings — a pivot groups records before it counts
        them.
      </p>
    );
  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!table) return <p className="text-sm text-gray-500 dark:text-gray-400">Summing…</p>;

  const measureKeys = ["count", ...pivot.measures.map((m) => `${m.fieldId}:${m.fn}`)];
  const measureLabel = (key: string): string => {
    if (key === "count") return "Count";
    const [fieldId, fn] = key.split(":") as [string, keyof typeof FN_LABEL];
    return `${FN_LABEL[fn]} of ${nameOf(fieldId)}`;
  };
  const columnLabel = (column: string): string =>
    column === "__total" ? "Total" : column === "" ? "" : column;
  const showColumns = table.columns.some((column) => column !== "");

  return (
    <div className="overflow-x-auto" data-testid="pivot-view">
      {truncated && (
        <p className="mb-2 text-xs text-amber-600">
          More groups exist than fit one report (1000 shown) — narrow with a filter.
        </p>
      )}
      <table className="min-w-full border-collapse text-sm">
        <thead>
          <tr>
            {pivot.rows.map((dimension) => (
              <th key={dimension.fieldId} className="border-b px-3 py-2 text-left font-medium">
                {nameOf(dimension.fieldId)}
              </th>
            ))}
            {table.columns.map((column) =>
              measureKeys.map((key) => (
                <th
                  key={`${column}:${key}`}
                  className="border-b px-3 py-2 text-right font-medium"
                  title={showColumns ? `${columnLabel(column)} — ${measureLabel(key)}` : undefined}
                >
                  {showColumns ? (
                    <span className="block text-xs text-gray-500 dark:text-gray-400">
                      {columnLabel(column)}
                    </span>
                  ) : null}
                  {measureLabel(key)}
                </th>
              )),
            )}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, rowIndex) => (
            <tr
              key={`${rowIndex}-${row.labels.join("|")}`}
              className={row.depth > 0 ? "bg-gray-50 font-medium dark:bg-gray-900/40" : undefined}
              data-depth={row.depth}
            >
              {row.labels.map((label, index) => (
                <td
                  key={`${index}-${label}`}
                  className="border-b px-3 py-1.5"
                  style={
                    index === 0 && row.indent !== undefined
                      ? { paddingLeft: `${0.75 + row.indent}rem` }
                      : undefined
                  }
                >
                  {label ??
                    (row.depth > index
                      ? index === 0 && row.depth >= pivot.rows.length
                        ? "Total"
                        : ""
                      : "—")}
                </td>
              ))}
              {table.columns.map((column) =>
                measureKeys.map((key) => (
                  <td
                    key={`${column}:${key}`}
                    className="border-b px-3 py-1.5 text-right tabular-nums"
                  >
                    {row.cells[column]?.values[key] ?? "—"}
                  </td>
                )),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PivotConfigEditor({ config, onChange, fields }: ViewConfigEditorProps) {
  const pivot = parseConfig(config);
  const save = (next: PivotConfig) => onChange({ ...config, pivot: next });

  const groupable = fields.filter((field) => field.kind !== "object");
  const numeric = fields.filter((field) => NUMERIC_KINDS.has(field.kind));
  const isDate = (fieldId: string) =>
    DATE_KINDS.has(fields.find((field) => field.id === fieldId)?.kind ?? "");

  /** A dimension select plus its bucket, shared by rows and the column. */
  const dimensionPicker = (
    value: { fieldId: string; bucket?: "day" | "month" | "year" } | undefined,
    apply: (next: { fieldId: string; bucket?: "day" | "month" | "year" } | undefined) => void,
    allowNone: boolean,
  ) => (
    <span className="inline-flex items-center gap-1">
      <select
        className="rounded-lg border px-2 py-1"
        value={value?.fieldId ?? ""}
        onChange={(event) => {
          const fieldId = event.target.value;
          if (!fieldId) return apply(undefined);
          apply({ fieldId, bucket: isDate(fieldId) ? "month" : undefined });
        }}
      >
        {allowNone && <option value="">—</option>}
        {groupable.map((field) => (
          <option key={field.id} value={field.id}>
            {field.name}
          </option>
        ))}
      </select>
      {value && isDate(value.fieldId) && (
        <select
          className="rounded-lg border px-2 py-1"
          value={value.bucket ?? "month"}
          onChange={(event) =>
            apply({ ...value, bucket: event.target.value as "day" | "month" | "year" })
          }
        >
          <option value="day">by day</option>
          <option value="month">by month</option>
          <option value="year">by year</option>
        </select>
      )}
    </span>
  );

  return (
    <div className="flex flex-col gap-2 text-sm">
      <span className="flex items-center gap-1 text-gray-500">
        Rows
        <HelpTip label="Help about pivot rows">
          What each report row groups by — an account, a category. A second level adds subtotal rows
          per first-level value.
        </HelpTip>
      </span>
      <div className="flex flex-wrap items-center gap-2">
        {dimensionPicker(
          pivot.rows[0],
          (next) => save({ ...pivot, rows: next ? [next, ...pivot.rows.slice(1)] : [] }),
          false,
        )}
        {pivot.rows[0] &&
          RELATION_KINDS.has(
            fields.find((field) => field.id === pivot.rows[0]?.fieldId)?.kind ?? "",
          ) && (
            <label className="flex items-center gap-1 text-gray-500">
              <input
                type="checkbox"
                checked={pivot.rows[0]?.rollup === true}
                onChange={(event) =>
                  save({
                    ...pivot,
                    // A rolled-up tree IS the row axis; a second dimension
                    // has no place on it.
                    rows: [{ ...pivot.rows[0]!, rollup: event.target.checked || undefined }],
                  })
                }
              />
              roll up the hierarchy
            </label>
          )}
        {pivot.rows.length > 0 &&
          !pivot.rows[0]?.rollup &&
          dimensionPicker(
            pivot.rows[1],
            (next) => save({ ...pivot, rows: next ? [pivot.rows[0]!, next] : [pivot.rows[0]!] }),
            true,
          )}
      </div>
      <span className="text-gray-500">Columns (optional)</span>
      {dimensionPicker(pivot.column, (next) => save({ ...pivot, column: next }), true)}
      <span className="flex items-center gap-1 text-gray-500">
        Values
        <HelpTip label="Help about pivot values">
          Count is always shown. Sums subtotal exactly; averages, minima and maxima show only on
          leaf rows, because an average of averages is wrong whenever group sizes differ.
        </HelpTip>
      </span>
      <div className="flex flex-col gap-1">
        {pivot.measures.map((measure, index) => (
          <div key={`${measure.fieldId}:${index}`} className="flex items-center gap-2">
            <select
              className="rounded-lg border px-2 py-1"
              value={measure.fn}
              onChange={(event) =>
                save({
                  ...pivot,
                  measures: pivot.measures.map((other, otherIndex) =>
                    otherIndex === index
                      ? {
                          ...other,
                          fn: event.target.value as PivotConfig["measures"][number]["fn"],
                        }
                      : other,
                  ),
                })
              }
            >
              {(Object.keys(FN_LABEL) as (keyof typeof FN_LABEL)[]).map((fn) => (
                <option key={fn} value={fn}>
                  {FN_LABEL[fn]}
                </option>
              ))}
            </select>
            <select
              className="rounded-lg border px-2 py-1"
              value={measure.fieldId}
              onChange={(event) =>
                save({
                  ...pivot,
                  measures: pivot.measures.map((other, otherIndex) =>
                    otherIndex === index ? { ...other, fieldId: event.target.value } : other,
                  ),
                })
              }
            >
              {numeric.map((field) => (
                <option key={field.id} value={field.id}>
                  {field.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="text-gray-500 dark:text-gray-400 hover:text-red-600 dark:text-red-400"
              title="Remove this value"
              onClick={() =>
                save({
                  ...pivot,
                  measures: pivot.measures.filter((_, otherIndex) => otherIndex !== index),
                })
              }
            >
              🗑
            </button>
          </div>
        ))}
        <button
          type="button"
          className="self-start rounded-lg border px-2 py-1 text-gray-600 disabled:opacity-50 dark:text-gray-300"
          disabled={numeric.length === 0 || pivot.measures.length >= 3}
          onClick={() =>
            save({
              ...pivot,
              measures: [...pivot.measures, { fieldId: numeric[0]!.id, fn: "sum" }],
            })
          }
        >
          + value
        </button>
      </div>
    </div>
  );
}

const pivotView: ViewPlugin = {
  kind: "pivot",
  name: "Pivot",
  View: PivotView,
  ConfigEditor: PivotConfigEditor,
};

export default defineClientPlugin({
  name: "@simitless/view-pivot",
  views: [pivotView],
});
