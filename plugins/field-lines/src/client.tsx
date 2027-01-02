import {
  defineClientPlugin,
  type FieldCellProps,
  type FieldConfigEditorProps,
  type FieldInputProps,
} from "@simitless/plugin-sdk/client";
import { useState } from "react";
import {
  asLines,
  currencyOf,
  decimalsOf,
  DEFAULT_RATES,
  money,
  netOf,
  type Lines,
  type Row,
  totals,
  WORDS,
} from "./index";

/** Priced lines (B179): what is sold, for how much, and what it comes to. */

const ratesOf = (config: Record<string, unknown>): number[] => {
  const given = (Array.isArray(config.rates) ? config.rates : []).filter(
    (rate): rate is number => typeof rate === "number",
  );
  return given.length > 0 ? given : DEFAULT_RATES;
};

const readNumber = (text: string): number | null => {
  // "1 234,50" as well as "1234.50"; an empty box is nothing and not an error.
  const parsed = Number(text.replaceAll(/[\s\u00a0\u202f]/g, "").replace(",", ".") || "0");
  return Number.isFinite(parsed) ? parsed : null;
};

/** A number that can be half typed: "12," is on its way to 12.5. */
function NumberBox({
  label,
  value,
  onChange,
  className,
}: {
  label: string;
  value: number | undefined;
  onChange: (value: number) => void;
  className: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const wrong = draft !== null && readNumber(draft) === null;
  return (
    <input
      className={`${className} rounded border px-1.5 py-1 text-right tabular-nums ${wrong ? "border-red-500" : ""}`}
      inputMode="decimal"
      aria-label={label}
      aria-invalid={wrong}
      value={draft ?? (value === undefined ? "" : String(value))}
      onChange={(event) => {
        setDraft(event.target.value);
        const next = readNumber(event.target.value);
        if (next !== null) onChange(next);
      }}
      onBlur={() => setDraft(null)}
    />
  );
}

function Totals({ lines, currency }: { lines: Lines; currency: string }) {
  const rows: [string, number][] = [
    ["Before tax", lines.net],
    ...lines.taxes.map((one): [string, number] => [
      `Tax ${one.rate}% of ${money(one.net, currency)}`,
      one.tax,
    ]),
  ];
  return (
    <dl className="ml-auto grid w-fit grid-cols-[auto_auto] gap-x-4 text-right tabular-nums">
      {rows.map(([label, amount]) => (
        <div key={label} className="contents">
          <dt className="text-gray-500 dark:text-gray-400">{label}</dt>
          <dd>{money(amount, currency)}</dd>
        </div>
      ))}
      <dt className="font-semibold">Total</dt>
      <dd className="font-semibold" data-testid="lines-total">
        {money(lines.total, currency)}
      </dd>
    </dl>
  );
}

function LinesInput({ value, onChange, config }: FieldInputProps) {
  const currency = currencyOf(config);
  const decimals = decimalsOf(currency);
  const rates = ratesOf(config);
  const rows: Row[] = asLines(value ?? null)?.rows ?? [];
  const set = (next: Row[]) => onChange(next.length > 0 ? totals(next, decimals) : null);
  const change = (index: number, patch: Partial<Row>) =>
    set(rows.map((row, at) => (at === index ? { ...row, ...patch } : row)));
  const move = (index: number) => {
    const next = [...rows];
    const [row] = next.splice(index, 1);
    if (row) next.splice(index - 1, 0, row);
    set(next);
  };
  return (
    <div className="flex flex-col gap-2 text-sm">
      {rows.map((row, index) => {
        const at = `line ${index + 1}`;
        return (
          // The place is what a line is: two can be the same in everything else.
          <div key={index} className="flex flex-wrap items-start gap-1" data-testid="priced-line">
            <textarea
              className="min-w-48 flex-1 rounded border px-1.5 py-1"
              rows={Math.min(6, row.label.split("\n").length)}
              aria-label={`Description, ${at}`}
              placeholder="Description"
              value={row.label}
              onChange={(event) => change(index, { label: event.target.value })}
            />
            <NumberBox
              label={`Quantity, ${at}`}
              className="w-16"
              value={row.quantity}
              onChange={(quantity) => change(index, { quantity })}
            />
            <input
              className="w-16 rounded border px-1.5 py-1"
              aria-label={`Unit, ${at}`}
              placeholder="unit"
              maxLength={40}
              value={row.unit ?? ""}
              onChange={(event) => change(index, { unit: event.target.value || undefined })}
            />
            <NumberBox
              label={`Unit price, ${at}`}
              className="w-24"
              value={row.price}
              onChange={(price) => change(index, { price })}
            />
            <span className="flex items-center gap-0.5">
              −
              <NumberBox
                label={`Discount in percent, ${at}`}
                className="w-12"
                value={row.discount}
                onChange={(discount) => change(index, { discount: discount || undefined })}
              />
              %
            </span>
            <select
              className="rounded border px-1.5 py-1"
              aria-label={`Tax, ${at}`}
              value={row.rate}
              onChange={(event) => change(index, { rate: Number(event.target.value) })}
            >
              {[...new Set([...rates, row.rate])].map((rate) => (
                <option key={rate} value={rate}>
                  {rate}% tax
                </option>
              ))}
            </select>
            <span className="min-w-20 py-1 text-right tabular-nums">
              {money(netOf(row, decimals), currency)}
            </span>
            <button
              type="button"
              className="rounded border px-1.5 py-1 disabled:opacity-40"
              aria-label={`Move ${at} up`}
              disabled={index === 0}
              onClick={() => move(index)}
            >
              ↑
            </button>
            <button
              type="button"
              className="px-1 py-1 text-red-600 dark:text-red-400"
              aria-label={`Remove ${at}`}
              onClick={() => set(rows.filter((_, other) => other !== index))}
            >
              ✕
            </button>
          </div>
        );
      })}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <button
          type="button"
          className="text-blue-600 hover:underline dark:text-blue-400"
          onClick={() =>
            set([
              ...rows,
              // The rate of the line before it: one invoice is mostly one rate.
              { label: "", quantity: 1, price: 0, rate: rows.at(-1)?.rate ?? rates[0] ?? 0 },
            ])
          }
        >
          + Add a line
        </button>
        {rows.length > 0 && <Totals lines={totals(rows, decimals)} currency={currency} />}
      </div>
    </div>
  );
}

function LinesCell({ value, config, context }: FieldCellProps) {
  const lines = asLines(value ?? null);
  if (!lines) return <span />;
  const currency = currencyOf(config);
  if (!context?.roomy)
    return (
      <span className="whitespace-nowrap tabular-nums">
        {money(lines.total, currency)}{" "}
        <span className="text-gray-500 text-xs dark:text-gray-400">
          {lines.rows.length} {lines.rows.length === 1 ? "line" : "lines"}
        </span>
      </span>
    );
  const discounts = lines.rows.some((row) => row.discount);
  const cell = "py-1 pl-3 text-right tabular-nums whitespace-nowrap";
  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr className="border-b text-gray-500 text-xs dark:text-gray-400">
            <th className="py-1 text-left font-medium">Description</th>
            <th className={`${cell} font-medium`}>Quantity</th>
            <th className={`${cell} font-medium`}>Unit price</th>
            {discounts && <th className={`${cell} font-medium`}>Discount</th>}
            <th className={`${cell} font-medium`}>Tax</th>
            <th className={`${cell} font-medium`}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {lines.rows.map((row, index) => (
            <tr key={index} className="border-b align-top">
              <td className="min-w-40 whitespace-pre-line py-1">{row.label}</td>
              <td className={cell}>
                {row.quantity.toLocaleString()} {row.unit}
              </td>
              <td className={cell}>{money(row.price, currency)}</td>
              {discounts && <td className={cell}>{row.discount ? `${row.discount}%` : ""}</td>}
              <td className={cell}>{row.rate}%</td>
              <td className={cell}>{money(netOf(row, decimalsOf(currency)), currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-2">
        <Totals lines={lines} currency={currency} />
      </div>
    </div>
  );
}

const LANGUAGES: Record<string, string> = {
  en: "English",
  fr: "French",
  de: "German",
  es: "Spanish",
  it: "Italian",
  nl: "Dutch",
  pt: "Portuguese",
};

function LinesConfigEditor({ config, onChange }: FieldConfigEditorProps) {
  const [rates, setRates] = useState(() => ratesOf(config).join("; "));
  return (
    <span className="flex flex-wrap items-center gap-3 text-sm">
      <label className="flex items-center gap-2">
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
      <label className="flex items-center gap-2">
        Tax rates, in percent
        <input
          className="w-40 rounded border px-2 py-1"
          value={rates}
          onChange={(event) => {
            setRates(event.target.value);
            // Semicolons and spaces apart; a comma is how half of Europe
            // writes 5,5.
            const read = event.target.value
              .split(/[;\s]+/)
              .filter(Boolean)
              .map(readNumber)
              .filter((rate): rate is number => rate !== null && rate >= 0 && rate <= 100);
            onChange({ ...config, rates: read.length > 0 ? read : undefined });
          }}
        />
      </label>
      <label className="flex items-center gap-2">
        Printed in
        <select
          className="rounded border px-2 py-1"
          value={typeof config.language === "string" ? config.language : "en"}
          onChange={(event) => onChange({ ...config, language: event.target.value })}
        >
          {Object.keys(WORDS).map((code) => (
            <option key={code} value={code}>
              {LANGUAGES[code] ?? code}
            </option>
          ))}
        </select>
      </label>
    </span>
  );
}

export default defineClientPlugin({
  name: "@simitless/field-lines",
  fieldTypes: [
    { kind: "lines", Input: LinesInput, Cell: LinesCell, ConfigEditor: LinesConfigEditor },
  ],
});
