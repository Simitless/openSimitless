import { describe, expect, it } from "vitest";
import { currencyExponent, formatMoney, fromMinorUnits } from "./money.js";

describe("currencyExponent", () => {
  it("knows that not every currency has cents", () => {
    // The bug this exists for: every amount was divided by 100, so a ¥1,500
    // listing was offered for ¥15.
    expect(currencyExponent("EUR")).toBe(2);
    expect(currencyExponent("JPY")).toBe(0);
    expect(currencyExponent("KRW")).toBe(0);
    expect(currencyExponent("BHD")).toBe(3);
  });

  it("does not care about case, because the commercial side stores lower case", () => {
    expect(currencyExponent("jpy")).toBe(0);
  });

  it("falls back to two digits for a code Intl refuses", () => {
    expect(currencyExponent("not a currency")).toBe(2);
  });
});

describe("fromMinorUnits", () => {
  it("scales by the currency's own exponent", () => {
    expect(fromMinorUnits(1999, "EUR")).toBe(19.99);
    expect(fromMinorUnits(1500, "JPY")).toBe(1500);
    expect(fromMinorUnits(1500, "BHD")).toBe(1.5);
  });
});

describe("formatMoney", () => {
  it("formats a zero-decimal currency without inventing cents", () => {
    expect(formatMoney(1500, "JPY", "en-US")).toBe("¥1,500");
  });

  it("formats a two-decimal currency in the reader's locale", () => {
    expect(formatMoney(1999, "EUR", "en-US")).toBe("€19.99");
    // Narrow no-break space before the symbol in French; compare loosely on
    // whitespace so an ICU update to the exact space does not fail the build.
    expect(formatMoney(1999, "EUR", "fr-FR").replace(/\s/g, " ")).toBe("19,99 €");
  });

  it("still renders something for a malformed code instead of throwing", () => {
    expect(formatMoney(1999, "e", "en-US")).toBe("19.99 E");
  });
});
