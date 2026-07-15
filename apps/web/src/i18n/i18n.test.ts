import { describe, expect, it } from "vitest";
import { en } from "./en";
import { fr } from "./fr";

describe("i18n dictionaries", () => {
  it("french covers every english key (and no more)", () => {
    expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort());
  });

  it("params placeholders match between languages", () => {
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
      expect(placeholders(fr[key]), key).toEqual(placeholders(en[key]));
    }
  });
});
