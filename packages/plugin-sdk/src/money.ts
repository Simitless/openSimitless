/**
 * Amounts in a currency's minor unit, and how to show them.
 *
 * Prices cross the commercial seam the way Stripe carries them: an integer in
 * the currency's smallest unit. That unit is not always a hundredth — a yen
 * or a won has none, a Bahraini dinar has a thousandth — and the listing page
 * divided every amount by 100, so a ¥1,500 app was offered for ¥15. The
 * exponent is asked of `Intl` rather than kept in a table here: the runtime
 * already carries ISO 4217's digits for every currency it can format, and a
 * table in this file would be one more copy to fall out of date.
 */

/** The ISO 4217 default, for a code `Intl` will not accept. */
const DEFAULT_EXPONENT = 2;

/** Decimal digits of the currency's minor unit: 2 for EUR, 0 for JPY, 3 for BHD. */
export function currencyExponent(currency: string): number {
  try {
    return (
      new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions()
        .maximumFractionDigits ?? DEFAULT_EXPONENT
    );
  } catch {
    return DEFAULT_EXPONENT;
  }
}

/** A minor-unit amount as a decimal number of major units (150 EUR cents → 1.5). */
export function fromMinorUnits(amount: number, currency: string): number {
  return amount / 10 ** currencyExponent(currency);
}

/**
 * A minor-unit amount, formatted for `locale` (the runtime's own when
 * omitted). A malformed currency code still renders — as the number and the
 * code side by side — because a price that throws takes the whole page down
 * with it, and the page has other things to say.
 */
export function formatMoney(amount: number, currency: string, locale?: string): string {
  const value = fromMinorUnits(amount, currency);
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency }).format(value);
  } catch {
    return `${value.toFixed(DEFAULT_EXPONENT)} ${currency.toUpperCase()}`;
  }
}
