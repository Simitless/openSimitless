/** What priced lines come to (B179). Pure: the form and the server agree because both call it. */

export interface Row {
  label: string;
  quantity: number;
  unit?: string;
  price: number;
  discount?: number;
  rate: number;
}

export const MAX_ROWS = 300;
/** What a table with no rates of its own offers. */
export const DEFAULT_RATES = [20, 10, 5.5, 0];

/** How many decimals a currency is written with: 2 for the euro, 0 for the yen. */
export function decimalsOf(currency: string): number {
  try {
    return (
      new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions()
        .maximumFractionDigits ?? 2
    );
  } catch {
    return 2;
  }
}

/**
 * To the cent, halves away from zero, as an invoice is rounded.
 *
 * The number is first written with fifteen digits, which is all it holds:
 * 1.005 is stored a hair below itself, and multiplied by a hundred it would be
 * rounded down.
 */
export function round(amount: number, decimals: number): number {
  const scaled = Number((Math.abs(amount) * 10 ** decimals).toPrecision(15));
  const rounded = Math.round(scaled) / 10 ** decimals;
  // Not -0, which is stored as 0 and would then differ from itself.
  return amount < 0 && rounded !== 0 ? -rounded : rounded;
}

/** One line before tax, with its discount taken off. */
export const netOf = (row: Pick<Row, "quantity" | "price" | "discount">, decimals: number) =>
  round(row.quantity * row.price * (1 - (row.discount ?? 0) / 100), decimals);

/**
 * The lines with their totals.
 *
 * Tax is worked out once for each rate, on the sum of its lines, and not line
 * by line: three lines at 0.33 owe 0.20 together and 0.21 one at a time, and
 * the first is what the European standard for electronic invoices asks for.
 */
export function totals(rows: Row[], decimals: number) {
  const byRate = new Map<number, number>();
  for (const row of rows) byRate.set(row.rate, (byRate.get(row.rate) ?? 0) + netOf(row, decimals));
  const taxes = [...byRate]
    .sort(([a], [b]) => b - a)
    .map(([rate, sum]) => {
      const net = round(sum, decimals);
      return { rate, net, tax: round((net * rate) / 100, decimals) };
    });
  const net = round(
    taxes.reduce((sum, one) => sum + one.net, 0),
    decimals,
  );
  const tax = round(
    taxes.reduce((sum, one) => sum + one.tax, 0),
    decimals,
  );
  return { rows, net, taxes, tax, total: round(net + tax, decimals) };
}
