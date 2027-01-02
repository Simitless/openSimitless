import { defineFieldType, definePlugin, invalid, valid } from "@simitless/plugin-sdk";
import { z } from "zod";
import { WORDS } from "./words";
import { decimalsOf, MAX_ROWS, netOf, type Row, totals } from "./totals";

export { WORDS } from "./words";
export { decimalsOf, DEFAULT_RATES, MAX_ROWS, netOf, type Row, totals } from "./totals";

const number = z.number({ error: "must be a number" }).finite({ error: "must be a number" });

const rowSchema = z.object({
  label: z.string({ error: "must be text" }).max(2000),
  quantity: number,
  unit: z.string().max(40).optional(),
  /** For one, before tax. */
  price: number,
  /** In percent, off the line. */
  discount: number.optional(),
  /** Tax, in percent. */
  rate: number,
});

/**
 * B179 — the priced lines of a quote or an invoice, and what they come to.
 *
 * One field and not a table inside the record, for two reasons. A line means
 * nothing away from its invoice, so there is nobody to open one on its own; and
 * lines that are one value are copied from a quote, kept and compared in one
 * go, where rows would be as many writes that can each fail.
 *
 * What they come to is kept with them, unlike a revenue plan's: it is printed,
 * owed and reported, and a formula can read it (`getfield({{lines}}, "total")`).
 * It is worked out on every write and never taken from whoever sends it.
 */
const linesSchema = z.object(
  {
    rows: z.array(rowSchema, { error: "must be a list" }),
    net: number.default(0),
    /** One for each rate there is, the highest first. */
    taxes: z.array(z.object({ rate: number, net: number, tax: number })).default([]),
    tax: number.default(0),
    total: number.default(0),
  },
  { error: "expected a list of lines" },
);

export type Lines = z.infer<typeof linesSchema>;

export function asLines(value: unknown): Lines | null {
  const parsed = linesSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

const config = z.object({
  currency: z.string().optional(),
  /** The tax rates to choose from, in percent. */
  rates: z.array(z.number()).optional().catch(undefined),
  /** What a printed document is written in: its reader is the customer. */
  language: z.string().optional(),
});

export const currencyOf = (config: Record<string, unknown>) =>
  typeof config.currency === "string" && config.currency ? config.currency : "EUR";

/** An amount as a person reads it. */
export function money(amount: number, currency: string, locale?: string): string {
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

const escapeText = (text: string) =>
  text.replace(
    /[&<>"]/g,
    (letter) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[letter] ?? letter,
  );

const lines = defineFieldType({
  kind: "lines",
  name: "Priced lines",
  operators: ["empty", "notEmpty"],
  config,
  value: linesSchema,
  validate(value) {
    if (value.rows.length > MAX_ROWS) return invalid(`at most ${MAX_ROWS} lines`);
    for (const [index, row] of value.rows.entries()) {
      const at = `line ${index + 1}`;
      if (row.label.trim() === "") return invalid(`${at} needs a description`);
      if (row.rate < 0 || row.rate > 100) return invalid(`${at}: a tax rate is 0 to 100`);
      if (row.discount !== undefined && (row.discount < 0 || row.discount > 100))
        return invalid(`${at}: a discount is 0 to 100`);
    }
    return valid;
  },
  normalize: (value, config) => totals(value.rows, decimalsOf(currencyOf(config))),
  deserialize(raw) {
    try {
      return asLines(typeof raw === "string" ? JSON.parse(raw) : raw);
    } catch {
      return null;
    }
  },
  toText(value, config) {
    const count = `${value.rows.length} ${value.rows.length === 1 ? "line" : "lines"}`;
    // A plain number and its currency, as the money kind writes one: this is
    // read by whoever gets the export, wherever they are.
    return `${count}, ${value.total.toFixed(decimalsOf(currencyOf(config)))} ${currencyOf(config)}`;
  },
  toHtml(value, config) {
    const currency = currencyOf(config);
    const language = config.language && WORDS[config.language] ? config.language : "en";
    const words = WORDS[language] as string[];
    const [description, quantity, price, discount, tax, amount, net, total, of] = words as [
      string,
      ...string[],
    ];
    const plain = (sum: number) => escapeText(money(sum, currency, language));
    const percent = (share: number) => `${share.toLocaleString(language)}%`;
    const discounts = value.rows.some((row: Row) => row.discount);
    const right = ' style="text-align:right;padding:4px 8px;white-space:nowrap"';
    const left = ' style="text-align:left;padding:4px 8px"';
    const line = (cells: string[]) =>
      `<tr>${cells.map((cell, index) => `<td${index === 0 ? left : right}>${cell}</td>`).join("")}</tr>`;
    const heads = [description, quantity, price, ...(discounts ? [discount] : []), tax, amount];
    const sum = (label: string, value: number, strong = false) => {
      const [open, close] = strong ? ["<strong>", "</strong>"] : ["", ""];
      return `<tr><td colspan="${heads.length - 1}"${right}>${open}${label}${close}</td><td${right}>${open}${plain(value)}${close}</td></tr>`;
    };
    return `<table style="width:100%;border-collapse:collapse"><thead><tr style="border-bottom:1px solid #999">${heads
      .map((head, index) => `<th${index === 0 ? left : right}>${head}</th>`)
      .join("")}</tr></thead><tbody>${value.rows
      .map((row: Row) =>
        line([
          escapeText(row.label).replaceAll("\n", "<br>"),
          escapeText(`${row.quantity.toLocaleString(language)}${row.unit ? ` ${row.unit}` : ""}`),
          plain(row.price),
          ...(discounts ? [row.discount ? percent(row.discount) : ""] : []),
          percent(row.rate),
          plain(netOf(row, decimalsOf(currency))),
        ]),
      )
      .join("")}</tbody><tfoot>${sum(net ?? "", value.net)}${value.taxes
      .map((one) => sum(`${tax} ${percent(one.rate)} ${of} ${plain(one.net)}`, one.tax))
      .join("")}${sum(total ?? "", value.total, true)}</tfoot></table>`;
  },
});

export default definePlugin({
  name: "@simitless/field-lines",
  version: "0.1.0",
  fieldTypes: [lines],
});
