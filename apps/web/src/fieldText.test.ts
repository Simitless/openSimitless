import { describe, expect, it } from "vitest";
import { defaultsOf, fieldText } from "./fieldText";

describe("fieldText", () => {
  it("reads what the maker wrote", () => {
    expect(
      fieldText({ description: "Net, without packaging", unit: "kg", help: "Weigh it dry." }),
    ).toEqual({
      description: "Net, without packaging",
      unit: "kg",
      help: "Weigh it dry.",
    });
  });

  it("treats blank and missing alike", () => {
    expect(fieldText({ description: "   ", unit: "" })).toEqual({
      description: null,
      unit: null,
      help: null,
    });
    expect(fieldText(undefined).unit).toBeNull();
  });

  it("does not render config that is not text", () => {
    // Config is JSON that has been through imports; a stray object or number
    // is absent, not "[object Object]" under somebody's field.
    expect(fieldText({ description: { en: "x" }, unit: 5, help: ["a"] })).toEqual({
      description: null,
      unit: null,
      help: null,
    });
  });
});

describe("defaultsOf", () => {
  it("starts a form with the defaults a maker typed, and nothing else", () => {
    expect(
      defaultsOf([
        { id: "a", config: { defaultValue: "A1" } },
        { id: "b", config: { defaultValue: 3 } },
        { id: "c", config: { defaultValue: "" } },
        { id: "d", config: {} },
        { id: "e", config: { defaultValue: { not: "typed" } } },
      ]),
    ).toEqual({ a: "A1", b: 3 });
  });
});
