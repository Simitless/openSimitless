import {
  defineClientPlugin,
  type FieldCellProps,
  type FieldConfigEditorProps,
  type FieldInputProps,
  HelpTip,
  type ViewTable,
} from "@simitless/plugin-sdk/client";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { addMonths, against, asPlan, MAX_MONTHS, MAX_TRIAL, type Plan, project } from "./index";

/**
 * Revenue plan (B172): change what you expect and see what it comes to, month
 * by month, beside what really came in.
 */

const currencyOf = (config: Record<string, unknown>) =>
  typeof config.currency === "string" && config.currency ? config.currency : "EUR";

/** Whole amounts: cents of a forecast are noise. */
function formatter(config: Record<string, unknown>, compact = false) {
  const options: Intl.NumberFormatOptions = compact
    ? { notation: "compact", maximumFractionDigits: 1 }
    : { maximumFractionDigits: 0 };
  try {
    const format = new Intl.NumberFormat(undefined, {
      ...options,
      style: "currency",
      currency: currencyOf(config),
    });
    return (amount: number) => format.format(amount);
  } catch {
    const format = new Intl.NumberFormat(undefined, options);
    return (amount: number) => format.format(amount);
  }
}

const count = (value: number) => value.toLocaleString(undefined, { maximumFractionDigits: 1 });
const monthName = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString(undefined, {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  });
const thisMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};

/** Nothing invented: a plan nobody has filled in comes to nothing. */
const emptyPlan = (): Plan => ({
  start: thisMonth(),
  months: Array.from({ length: 12 }, () => ({ joined: 0, rate: 100 })),
  price: 0,
  trial: 0,
  trialPaid: false,
  yearly: 0,
  uplift: 0,
  churn: 0,
  opening: { monthly: 0, yearly: 0 },
  before: [],
});

/**
 * A number that can be half typed. "12," is on its way to 12.5, and a box that
 * put it back to 12 would never let anybody get there.
 */
function NumberBox({
  label,
  value,
  onChange,
  max,
  className = "w-20",
}: {
  label: string;
  value: number | null;
  onChange: (value: number) => void;
  max?: number;
  className?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const read = (text: string) => {
    const parsed = text.trim() === "" ? 0 : Number(text.replace(",", "."));
    return Number.isFinite(parsed) && parsed >= 0 && (max === undefined || parsed <= max)
      ? parsed
      : null;
  };
  const wrong = draft !== null && read(draft) === null;
  return (
    <input
      className={`${className} rounded border px-2 py-1 text-right tabular-nums ${wrong ? "border-red-500" : ""}`}
      inputMode="decimal"
      aria-label={label}
      aria-invalid={wrong}
      value={draft ?? (value === null ? "" : String(value))}
      onChange={(event) => {
        setDraft(event.target.value);
        const next = read(event.target.value);
        if (next !== null) onChange(next);
      }}
      onBlur={() => setDraft(null)}
    />
  );
}

/** One value for every month, or none when they differ. */
const shared = (values: number[]): number | null =>
  values.every((value) => value === values[0]) ? (values[0] ?? 0) : null;

type Table = Pick<ViewTable, "id" | "name" | "fields">;
const DATES = ["date", "datetime"];
const AMOUNTS = ["money", "number"];

const SERIES = [
  {
    key: "trial",
    label: "Trials",
    fill: "fill-[#257de0] dark:fill-[#338ced]",
    dot: "bg-[#257de0] dark:bg-[#338ced]",
  },
  {
    key: "monthly",
    label: "Paid monthly",
    fill: "fill-[#f47230] dark:fill-[#e76624]",
    dot: "bg-[#f47230] dark:bg-[#e76624]",
  },
  {
    key: "yearly",
    label: "Paid yearly",
    fill: "fill-[#00b894] dark:fill-[#00a888]",
    dot: "bg-[#00b894] dark:bg-[#00a888]",
  },
] as const;

interface Bar {
  month: string;
  trial: number;
  monthly: number;
  yearly: number;
  total: number;
  recurring: number;
  actual?: number;
}

/**
 * What each month brings in, stacked by who pays it, with the recurring
 * revenue as a line over it: the same money on the same axis.
 */
function Chart({ bars, format, short }: { bars: Bar[]; format: Money; short: Money }) {
  const [at, setAt] = useState<number | null>(null);
  const [width, height, left, bottom, top] = [720, 220, 56, 22, 8];
  const highest = Math.max(
    1,
    ...bars.flatMap((bar) => [bar.total, bar.recurring, bar.actual ?? 0]),
  );
  const y = (value: number) => top + (height - top - bottom) * (1 - value / highest);
  const step = (width - left) / bars.length;
  const every = Math.ceil(bars.length / 12);
  const shown = at === null ? null : bars[at];
  return (
    <figure className="max-w-4xl">
      <figcaption className="flex min-h-10 flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        {shown && <strong>{monthName(shown.month)}</strong>}
        {SERIES.map(({ key, label, dot }) => (
          <span key={key} className="flex items-center gap-1">
            <span aria-hidden className={`inline-block h-2.5 w-2.5 rounded-sm ${dot}`} />
            {label} {shown && <strong>{format(shown[key])}</strong>}
          </span>
        ))}
        <span className="flex items-center gap-1">
          <span aria-hidden className="inline-block h-0.5 w-4 bg-gray-900 dark:bg-gray-100" />
          Recurring {shown && <strong>{format(shown.recurring)}</strong>}
        </span>
        {bars.some((bar) => bar.actual !== undefined) && (
          <span className="flex items-center gap-1">
            <span
              aria-hidden
              className="inline-block h-2.5 w-2.5 rotate-45 border-2 border-gray-900 dark:border-gray-100"
            />
            Came in {shown?.actual !== undefined && <strong>{format(shown.actual)}</strong>}
          </span>
        )}
      </figcaption>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full"
        role="img"
        aria-label="Revenue by month; the table below has the same numbers"
        onPointerLeave={() => setAt(null)}
      >
        {[0, 0.5, 1].map((share) => (
          <g key={share} className="text-gray-500 dark:text-gray-400">
            <line
              x1={left}
              x2={width}
              y1={y(highest * share)}
              y2={y(highest * share)}
              stroke="currentColor"
              strokeOpacity={0.25}
            />
            <text
              x={left - 6}
              y={y(highest * share) + 4}
              textAnchor="end"
              fontSize={11}
              fill="currentColor"
            >
              {short(highest * share)}
            </text>
          </g>
        ))}
        {bars.map((bar, index) => {
          let under = 0;
          const x = left + step * index;
          return (
            <g key={bar.month} opacity={at === null || at === index ? 1 : 0.55}>
              {SERIES.map(({ key, fill }) => {
                const from = under;
                under += bar[key];
                const tall = y(from) - y(under);
                return tall > 0 ? (
                  <rect
                    key={key}
                    className={fill}
                    x={x + step * 0.2}
                    width={step * 0.6}
                    y={y(under)}
                    // The gap between one part and the next.
                    height={Math.max(0.5, tall - (from > 0 ? 2 : 0))}
                  />
                ) : null;
              })}
              {index % every === 0 && (
                <text
                  x={x + step / 2}
                  y={height - 6}
                  textAnchor="middle"
                  fontSize={11}
                  className="fill-gray-500 dark:fill-gray-400"
                >
                  {monthName(bar.month)}
                </text>
              )}
            </g>
          );
        })}
        <g className="text-gray-900 dark:text-gray-100" pointerEvents="none">
          <polyline
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            points={bars
              .map((bar, index) => `${left + step * (index + 0.5)},${y(bar.recurring)}`)
              .join(" ")}
          />
          {bars.map((bar, index) => {
            if (bar.actual === undefined) return null;
            const [cx, cy] = [left + step * (index + 0.5), y(bar.actual)];
            return (
              <rect
                key={bar.month}
                x={cx - 4}
                y={cy - 4}
                width={8}
                height={8}
                transform={`rotate(45 ${cx} ${cy})`}
                className="fill-white dark:fill-gray-900"
                stroke="currentColor"
                strokeWidth={2}
              />
            );
          })}
        </g>
        {bars.map((bar, index) => (
          <rect
            key={bar.month}
            x={left + step * index}
            y={0}
            width={step}
            height={height}
            fill="transparent"
            onPointerEnter={() => setAt(index)}
          />
        ))}
      </svg>
    </figure>
  );
}

type Money = (amount: number) => string;

function Tile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-36 rounded-lg border px-3 py-2">
      <div className="font-semibold text-lg">{children}</div>
      <div className="text-gray-500 text-xs dark:text-gray-400">{label}</div>
    </div>
  );
}

function PlanInput({ value, onChange, config, context }: FieldInputProps) {
  const plan = asPlan(value ?? null);
  const [tables, setTables] = useState<Table[]>([]);
  const [actual, setActual] = useState<Record<string, number> | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  /** How a year paid at once is shown; a way of looking, so it is not saved. */
  const [spread, setSpread] = useState(false);

  const listTables = context?.listTables;
  // The form hands over a new context each time it draws; what the plan asks
  // of it depends on the app alone.
  const appId = context?.appId;
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above
  useEffect(() => {
    let current = true;
    void listTables?.()
      .then((found) => {
        if (current) setTables(found);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [appId]);

  const source = plan?.actual;
  const amountField = tables
    .find((table) => table.id === source?.typeId)
    ?.fields.find((field) => field.id === source?.amountFieldId);
  const question = source && amountField ? JSON.stringify(source) : null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: asked again when the question changes
  useEffect(() => {
    setActual(null);
    setProblem(null);
    if (!question || !source || !amountField || !context?.aggregate) return;
    let current = true;
    context
      .aggregate(source.typeId, {
        groupBy: [{ fieldId: source.dateFieldId, bucket: "month" }],
        measures: [{ fieldId: source.amountFieldId, fn: "sum" }],
      })
      .then(({ groups }) => {
        if (!current) return;
        setActual(
          Object.fromEntries(
            groups.flatMap((group) => {
              const month = group.key[source.dateFieldId]?.slice(0, 7);
              const sum = Number(group.measures[`${source.amountFieldId}:sum`] ?? 0);
              return month ? [[month, sum]] : [];
            }),
          ),
        );
      })
      .catch((cause: unknown) => {
        if (current) setProblem(cause instanceof Error ? cause.message : String(cause));
      });
    return () => {
      current = false;
    };
  }, [question]);

  const rows = useMemo(() => (plan ? project(plan) : []), [plan]);
  if (!plan)
    return (
      <button
        type="button"
        className="rounded border px-3 py-1 text-sm"
        onClick={() => onChange(emptyPlan())}
      >
        Start a plan
      </button>
    );

  const set = (change: Partial<Plan>) => onChange({ ...plan, ...change });
  const setMonth = (at: number, change: Partial<Plan["months"][number]>) =>
    set({
      months: plan.months.map((month, index) => (index === at ? { ...month, ...change } : month)),
    });
  const setAll = (change: Partial<Plan["months"][number]>) =>
    set({ months: plan.months.map((month) => ({ ...month, ...change })) });
  const setLength = (length: number) => {
    const last = plan.months.at(-1) ?? { joined: 0, rate: 100 };
    set({
      months: Array.from({ length }, (_, at) => plan.months[at] ?? { ...last }),
    });
  };

  const money = formatter(config);
  const now = thisMonth();
  const bars: Bar[] = rows.map((row) => {
    const parts = spread
      ? {
          trial: row.trial,
          monthly: row.monthly,
          yearly: row.yearly,
          total: row.trial + row.monthly + row.yearly,
        }
      : row.invoiced;
    return {
      ...parts,
      month: row.month,
      recurring: row.recurring,
      ...(actual && row.month <= now ? { actual: actual[row.month] ?? 0 } : {}),
    };
  });
  const compared =
    actual &&
    against(
      bars.map((bar) => ({ month: bar.month, amount: bar.total })),
      actual,
      now,
    );
  const total = bars.reduce((sum, bar) => sum + bar.total, 0);

  const box = (label: string, control: ReactNode, unit?: string, help?: string) => (
    <div className="flex items-center gap-2">
      <span className="text-gray-600 dark:text-gray-300">{label}</span>
      {control}
      {unit && <span className="text-gray-500 dark:text-gray-400">{unit}</span>}
      {help && <HelpTip label={`Help about ${label.toLowerCase()}`}>{help}</HelpTip>}
    </div>
  );
  const pickField = (
    label: string,
    key: "dateFieldId" | "amountFieldId",
    kinds: string[],
    from: Table,
    chosen: NonNullable<Plan["actual"]>,
  ) => (
    <select
      className="rounded border px-2 py-1"
      aria-label={label}
      value={chosen[key]}
      onChange={(event) => set({ actual: { ...chosen, [key]: event.target.value } })}
    >
      {from.fields
        .filter((field) => kinds.includes(field.kind))
        .map((field) => (
          <option key={field.id} value={field.id}>
            {field.name}
          </option>
        ))}
    </select>
  );
  const sources = tables.filter(
    (table) =>
      table.fields.some((field) => DATES.includes(field.kind)) &&
      table.fields.some((field) => AMOUNTS.includes(field.kind)),
  );
  const sourceTable = sources.find((table) => table.id === source?.typeId);

  return (
    <div className="space-y-3 text-sm" data-testid="plan-input">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        {box(
          "From",
          <input
            type="month"
            className="rounded border px-2 py-1"
            aria-label="First month"
            value={plan.start}
            onChange={(event) => event.target.value && set({ start: event.target.value })}
          />,
        )}
        {box(
          "for",
          <select
            className="rounded border px-2 py-1"
            aria-label="How many months"
            value={plan.months.length}
            onChange={(event) => setLength(Number(event.target.value))}
          >
            {[...new Set([6, 12, 18, 24, MAX_MONTHS, plan.months.length])]
              .sort((a, b) => a - b)
              .map((length) => (
                <option key={length} value={length}>
                  {length}
                </option>
              ))}
          </select>,
          "months",
        )}
        {box(
          "A customer pays",
          <NumberBox
            label="Price a month"
            value={plan.price}
            onChange={(price) => set({ price })}
          />,
          "a month",
        )}
        {box(
          "Pay by the year",
          <NumberBox
            label="Share paying by the year"
            max={100}
            className="w-16"
            value={plan.yearly}
            onChange={(yearly) => set({ yearly })}
          />,
          "%",
        )}
        {box(
          "By the month costs",
          <NumberBox
            label="How much more by the month"
            className="w-16"
            value={plan.uplift}
            onChange={(uplift) => set({ uplift })}
          />,
          "% more",
        )}
        {box(
          "Lost each month",
          <NumberBox
            label="Lost each month"
            max={100}
            className="w-16"
            value={plan.churn}
            onChange={(churn) => set({ churn })}
          />,
          "%",
          "The share of paying customers who leave in a month.",
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        {box(
          "Trial of",
          <select
            className="rounded border px-2 py-1"
            aria-label="Months of trial"
            value={plan.trial}
            onChange={(event) => {
              const trial = Number(event.target.value);
              // Kept at the end: the last one is always the month just before.
              const before = Array.from(
                { length: trial },
                (_, at) => plan.before[plan.before.length - trial + at] ?? 0,
              );
              set({ trial, before });
            }}
          >
            {Array.from({ length: MAX_TRIAL + 1 }, (_, months) => months).map((months) => (
              <option key={months} value={months}>
                {months}
              </option>
            ))}
          </select>,
          "months",
        )}
        {plan.trial > 0 && (
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={plan.trialPaid}
              onChange={(event) => set({ trialPaid: event.target.checked })}
            />
            The trial is paid for
          </label>
        )}
        {plan.trial > 0 &&
          box(
            "Already on trial, by the month they joined",
            <span className="flex gap-2">
              {Array.from({ length: plan.trial }, (_, at) => {
                const month = addMonths(plan.start, at - plan.trial);
                return (
                  <span key={month} className="text-center text-gray-500 text-xs">
                    <NumberBox
                      label={`Joined in ${monthName(month)}, before the plan`}
                      className="block w-14"
                      value={plan.before[plan.before.length - plan.trial + at] ?? 0}
                      onChange={(joined) =>
                        set({
                          before: Array.from({ length: plan.trial }, (_, index) =>
                            index === at
                              ? joined
                              : (plan.before[plan.before.length - plan.trial + index] ?? 0),
                          ),
                        })
                      }
                    />
                    {monthName(month)}
                  </span>
                );
              })}
            </span>,
          )}
        {box(
          "Already coming in each month",
          <span className="flex items-center gap-2">
            <NumberBox
              label="Already paid by the month"
              value={plan.opening.monthly}
              onChange={(monthly) => set({ opening: { ...plan.opening, monthly } })}
            />
            monthly
            <NumberBox
              label="Already paid by the year"
              value={plan.opening.yearly}
              onChange={(yearly) => set({ opening: { ...plan.opening, yearly } })}
            />
            yearly
          </span>,
          undefined,
          "Yearly customers count for a twelfth of their year. When they renew is not known, so what they are invoiced is spread over the months.",
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        <Tile label={`recurring a month, by ${monthName(rows.at(-1)?.month ?? plan.start)}`}>
          {money(rows.at(-1)?.recurring ?? 0)}
        </Tile>
        <Tile label={spread ? "earned over the plan" : "invoiced over the plan"}>
          {money(total)}
        </Tile>
        <Tile label="become customers">
          {count(rows.reduce((sum, row) => sum + row.converted, 0))}
        </Tile>
        {compared && compared.rows.length > 0 && (
          <Tile
            label={`${compared.gap < 0 ? "behind" : "ahead of"} the plan, over ${compared.rows.length} ${compared.rows.length === 1 ? "month" : "months"}`}
          >
            {money(Math.abs(compared.gap))}
          </Tile>
        )}
        <fieldset className="ml-auto flex items-center gap-3 self-end">
          <legend className="sr-only">How a year paid at once is shown</legend>
          {[false, true].map((option) => (
            <label key={String(option)} className="flex items-center gap-1">
              <input type="radio" checked={spread === option} onChange={() => setSpread(option)} />
              {option ? "Spread over the year" : "As invoiced"}
            </label>
          ))}
        </fieldset>
      </div>

      <Chart bars={bars} format={money} short={formatter(config, true)} />

      <div className="max-h-96 overflow-auto rounded-lg border">
        <table className="w-full text-right tabular-nums">
          <thead className="sticky top-0 bg-white dark:bg-gray-900">
            <tr>
              <th className="px-2 py-1 text-left font-medium">Month</th>
              <th className="px-2 py-1 font-medium">Join</th>
              <th className="px-2 py-1 font-medium">Become customers, %</th>
              <th className="px-2 py-1 font-medium">New customers</th>
              <th className="px-2 py-1 font-medium">Lost</th>
              <th className="px-2 py-1 font-medium">Recurring</th>
              <th className="px-2 py-1 font-medium">{spread ? "Earned" : "Invoiced"}</th>
              {actual && <th className="px-2 py-1 font-medium">Came in</th>}
            </tr>
          </thead>
          <tbody>
            <tr className="border-b">
              <th className="px-2 py-1 text-left font-normal text-gray-500">every month</th>
              <td className="px-2 py-1">
                <NumberBox
                  label="Join, every month"
                  value={shared(plan.months.map((month) => month.joined))}
                  onChange={(joined) => setAll({ joined })}
                />
              </td>
              <td className="px-2 py-1">
                <NumberBox
                  label="Become customers, every month"
                  max={100}
                  value={shared(plan.months.map((month) => month.rate))}
                  onChange={(rate) => setAll({ rate })}
                />
              </td>
              <td colSpan={actual ? 5 : 4} />
            </tr>
            {rows.map((row, at) => {
              const bar = bars[at];
              return (
                <tr key={row.month}>
                  <th className="px-2 py-1 text-left font-medium">{monthName(row.month)}</th>
                  <td className="px-2 py-1">
                    <NumberBox
                      label={`Join, ${monthName(row.month)}`}
                      value={row.joined}
                      onChange={(joined) => setMonth(at, { joined })}
                    />
                  </td>
                  <td className="px-2 py-1">
                    <NumberBox
                      label={`Become customers, ${monthName(row.month)}`}
                      max={100}
                      value={plan.months[at]?.rate ?? 0}
                      onChange={(rate) => setMonth(at, { rate })}
                    />
                  </td>
                  <td className="px-2 py-1">{count(row.converted)}</td>
                  <td className="px-2 py-1">{row.lost > 0 ? `−${money(row.lost)}` : "—"}</td>
                  <td className="px-2 py-1 font-medium">{money(row.recurring)}</td>
                  <td className="px-2 py-1">{money(bar?.total ?? 0)}</td>
                  {actual && (
                    <td className="px-2 py-1">
                      {bar?.actual === undefined ? "" : money(bar.actual)}
                      {row.month === now && <span className="text-gray-500"> so far</span>}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {(sources.length > 0 || source) && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-gray-600 dark:text-gray-300">Compare with what came in, from</span>
          <select
            className="rounded border px-2 py-1"
            aria-label="Compare with"
            value={source?.typeId ?? ""}
            onChange={(event) => {
              const table = sources.find((candidate) => candidate.id === event.target.value);
              const first = (kinds: string[]) =>
                kinds.flatMap(
                  (kind) => table?.fields.filter((field) => field.kind === kind) ?? [],
                )[0];
              const [date, amount] = [first(DATES), first(AMOUNTS)];
              const { actual: _, ...rest } = plan;
              onChange(
                table && date && amount
                  ? {
                      ...rest,
                      actual: {
                        typeId: table.id,
                        dateFieldId: date.id,
                        amountFieldId: amount.id,
                      },
                    }
                  : rest,
              );
            }}
          >
            <option value="">—</option>
            {sources.map((table) => (
              <option key={table.id} value={table.id}>
                {table.name}
              </option>
            ))}
          </select>
          {source && sourceTable && (
            <>
              {pickField("Its date", "dateFieldId", DATES, sourceTable, source)}
              {pickField("Its amount", "amountFieldId", AMOUNTS, sourceTable, source)}
            </>
          )}
          {problem && (
            <span className="text-red-600" role="alert">
              {problem}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function PlanCell({ value, config }: FieldCellProps) {
  const plan = asPlan(value ?? null);
  if (!plan) return <span />;
  const rows = project(plan);
  const money = formatter(config);
  return (
    <span className="whitespace-nowrap tabular-nums">
      {money(rows[0]?.recurring ?? 0)} → <strong>{money(rows.at(-1)?.recurring ?? 0)}</strong> a
      month{" "}
      <span className="text-gray-500 text-xs dark:text-gray-400">
        {monthName(plan.start)} – {monthName(rows.at(-1)?.month ?? plan.start)}
      </span>
    </span>
  );
}

function PlanConfigEditor({ config, onChange }: FieldConfigEditorProps) {
  return (
    <label className="flex items-center gap-2 text-sm">
      Currency
      <input
        className="w-16 rounded border px-2 py-1 uppercase"
        maxLength={3}
        placeholder="EUR"
        value={typeof config.currency === "string" ? config.currency : ""}
        onChange={(event) =>
          onChange({ ...config, currency: event.target.value.toUpperCase() || undefined })
        }
      />
    </label>
  );
}

export default defineClientPlugin({
  name: "@simitless/field-plan",
  fieldTypes: [{ kind: "plan", Input: PlanInput, Cell: PlanCell, ConfigEditor: PlanConfigEditor }],
});
