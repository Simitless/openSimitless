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

const USER = "usr_01m7bhnnnmer79r6m8pt8crgv7";
const vancouver = {
  now: new Date("2026-11-16T03:20:45.678Z"),
  zone: "America/Vancouver",
  userId: USER,
};

describe("defaultsOf", () => {
  it("starts a form with the defaults a maker typed, and nothing else", () => {
    expect(
      defaultsOf(
        [
          { id: "a", kind: "text", config: { defaultValue: "A1" } },
          { id: "b", kind: "number", config: { defaultValue: 3 } },
          { id: "c", kind: "text", config: { defaultValue: "" } },
          { id: "d", kind: "text", config: {} },
          { id: "e", kind: "text", config: { defaultValue: { not: "typed" } } },
        ],
        vancouver,
      ),
    ).toEqual({ a: "A1", b: 3 });
  });

  it("shows a default that is worked out as what it comes to, here and now", () => {
    expect(
      defaultsOf(
        [
          { id: "received", kind: "date", config: { defaultValue: "today" } },
          { id: "logged", kind: "datetime", config: { defaultValue: "now" } },
          { id: "owner", kind: "userselect", config: { defaultValue: "current" } },
          { id: "team", kind: "userstags", config: { defaultValue: "current" } },
          // Only a word, on a kind where it is only a word.
          { id: "note", kind: "text", config: { defaultValue: "today" } },
        ],
        vancouver,
      ),
    ).toEqual({
      // Still the 15th in Vancouver, though UTC has moved on.
      received: "2026-11-15",
      logged: "2026-11-16T03:20:00.000Z",
      owner: USER,
      team: [USER],
      note: "today",
    });
  });

  it("leaves a user field empty for a visitor nobody has signed in", () => {
    expect(
      defaultsOf([{ id: "owner", kind: "userselect", config: { defaultValue: "current" } }], {
        ...vancouver,
        userId: null,
      }),
    ).toEqual({});
  });
});
