import { describe, expect, it } from "vitest";
import { DICTIONARIES } from "./index";
import { en } from "./en";

const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

describe("i18n dictionaries", () => {
  const locales = Object.keys(DICTIONARIES) as (keyof typeof DICTIONARIES)[];

  it("covers the 12 requested locales", () => {
    expect(locales.sort()).toEqual(
      ["cy", "de", "en", "es", "fi", "fr", "gd", "hu", "nb", "sco", "sv", "pt"].sort(),
    );
  });

  it("every dictionary only uses keys that exist in english", () => {
    for (const locale of locales) {
      const unknown = Object.keys(DICTIONARIES[locale]).filter((key) => !(key in en));
      expect(unknown, `${locale} has unknown keys`).toEqual([]);
    }
  });

  it("every locale translates every english key (full dictionaries)", () => {
    for (const locale of locales) {
      if (locale === "en") continue;
      const missing = Object.keys(en).filter(
        (key) => !(key in DICTIONARIES[locale]),
      );
      expect(missing, `${locale} is missing keys`).toEqual([]);
    }
  });

  it("params placeholders match english in every locale", () => {
    for (const locale of locales) {
      for (const [key, text] of Object.entries(DICTIONARIES[locale])) {
        expect(placeholders(text!), `${locale}/${key}`).toEqual(
          placeholders(en[key as keyof typeof en]),
        );
      }
    }
  });

  it("no locale leaves a value empty", () => {
    for (const locale of locales) {
      for (const [key, text] of Object.entries(DICTIONARIES[locale])) {
        expect(text!.trim(), `${locale}/${key}`).not.toBe("");
      }
    }
  });
});
