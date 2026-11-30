import { describe, expect, it } from "vitest";
import { evaluateFormula } from "./evaluator";
import { pinnedInstantsOf } from "./values";

/**
 * #472 — a formula reads a pinned date & time in its pin, as its cell shows
 * it, and every other one in the workspace's zone (B132).
 *
 * The functions see values, not fields, so a pinned field was read like any
 * other: in a Vancouver workspace a Paris-pinned field holding 08:30 on 5
 * August in Paris (06:30Z) was `day()` 4 and `hour()` 23. The package's test
 * script runs this under three host zones too.
 */
const VANCOUVER = "America/Vancouver";
const PARIS = "Europe/Paris";
/** 08:30 on 5 August in Paris; 23:30 on the 4th in Vancouver. */
const OPENS = "2026-08-05T06:30:00.000Z";
/** 19:30 on 4 August in Vancouver; 04:30 on the 5th in Paris. */
const MEETING = "2026-08-05T02:30:00.000Z";

const data = { "f-opens": OPENS, "f-meeting": MEETING };
const pins = { "f-opens": PARIS };
const run = (formula: string, ctx: { zone?: string; pins?: Record<string, string> }) =>
  evaluateFormula(formula, data, ctx);

describe("a pinned date & time is read in its pin (#472)", () => {
  it("reads the pinned field on its own clock and the other on the workspace's", () => {
    expect(run("day({{f-opens}})", { zone: VANCOUVER, pins })).toBe(5);
    expect(run("hour({{f-opens}})", { zone: VANCOUVER, pins })).toBe(8);
    expect(run("dayname({{f-opens}})", { zone: VANCOUVER, pins })).toBe("Wednesday");
    expect(run("day({{f-meeting}})", { zone: VANCOUVER, pins })).toBe(4);
    expect(run("hour({{f-meeting}})", { zone: VANCOUVER, pins })).toBe(19);
  });

  it("keeps elapsed time exact: a moment is the same moment in any zone", () => {
    expect(run("timestamp({{f-opens}})", { zone: VANCOUVER, pins })).toBe(Date.parse(OPENS) / 1000);
    expect(run('datediff({{f-meeting}}, {{f-opens}}, "hours")', { zone: VANCOUVER, pins })).toBe(4);
  });

  it("keeps the pin's wall clock through a chain", () => {
    expect(run('day(dateadd({{f-opens}}, 1, "day"))', { zone: VANCOUVER, pins })).toBe(6);
    expect(run("hour(startofday({{f-opens}}))", { zone: VANCOUVER, pins })).toBe(0);
  });

  it("answers as before with no pins", () => {
    expect(run("day({{f-opens}})", { zone: VANCOUVER })).toBe(4);
    expect(run("hour({{f-opens}})", { zone: VANCOUVER })).toBe(23);
    expect(run("hour({{f-opens}})", {})).toBe(6);
  });

  it("does not leak a pin into the next evaluation", () => {
    expect(run("hour({{f-opens}})", { zone: VANCOUVER, pins })).toBe(8);
    expect(run("hour({{f-opens}})", { zone: VANCOUVER })).toBe(23);
  });
});

describe("which instants carry a pin", () => {
  it("takes a pinned field's text, and not one an unpinned field also holds", () => {
    expect([...pinnedInstantsOf(data, pins)]).toEqual([[OPENS, PARIS]]);
    // The same moment in a pinned and an unpinned field: read two ways, so neither.
    expect([...pinnedInstantsOf({ ...data, "f-copy": OPENS }, pins)]).toEqual([]);
    // Two pins that disagree about the same text: neither.
    const twoPins = { "f-opens": PARIS, "f-other": "Asia/Tokyo" };
    expect([...pinnedInstantsOf({ "f-opens": OPENS, "f-other": OPENS }, twoPins)]).toEqual([]);
    // A pin the runtime does not know is no pin.
    expect([...pinnedInstantsOf(data, { "f-opens": "Mars/Olympus" })]).toEqual([]);
    expect([...pinnedInstantsOf(data, undefined)]).toEqual([]);
  });
});
