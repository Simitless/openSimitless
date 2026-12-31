import type { FilterTree } from "@simitless/core";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { registry } from "../../plugins";
import { evaluateFilterTree, matchesFilterTree } from "./evaluateFilter";
import type { FieldRow } from "./validate";

/**
 * The evaluator on its own — what `filterDifferential.test.ts` cannot say.
 *
 * That suite proves the two readers agree; it needs a database and it answers
 * in sets of record ids. These are the claims stated in words: how a tree
 * combines, what an empty group means, and that "unknown" is not "no" until the
 * very last step.
 */

const field = (kind: string, name: string, key: string): FieldRow => ({
  id: `typ_01kym9wg83ewntrgwz5vhydrf${key}`,
  kind,
  name,
  config: {},
  storageKey: key,
});

const STATUS = field("dropdownselect", "Status", "a");
const CLOSED_AT = field("datetime", "Closed", "b");
const PRICE = field("number", "Price", "c");
const SPAN = field("startend", "Meeting", "d");
const FIELDS = [{ ...STATUS, config: { options: ["open", "closed"] } }, CLOSED_AT, PRICE, SPAN];

const all = (...conditions: FilterTree["conditions"]): FilterTree => ({ match: "all", conditions });
const any = (...conditions: FilterTree["conditions"]): FilterTree => ({ match: "any", conditions });

const matches = (tree: FilterTree, data: Record<string, unknown>, zone?: string): boolean =>
  matchesFilterTree(FIELDS, tree, data, registry, zone).matches;

describe("evaluating a filter against a record in hand", () => {
  it("answers the constraint the design note opens with", () => {
    // "If Status is Closed, Closed Date must not be empty."
    const when = all({ fieldId: STATUS.id, op: "eq", value: "closed" });
    const must = all({ fieldId: CLOSED_AT.id, op: "notEmpty" });

    expect(matches(when, { [STATUS.id]: "closed" })).toBe(true);
    expect(matches(when, { [STATUS.id]: "open" })).toBe(false);
    expect(matches(must, { [STATUS.id]: "closed" })).toBe(false);
    expect(matches(must, { [CLOSED_AT.id]: "2026-08-04T12:00:00.000Z" })).toBe(true);
  });

  it("combines all/any and nests", () => {
    const tree = any(
      all(
        { fieldId: STATUS.id, op: "eq", value: "open" },
        { fieldId: PRICE.id, op: "gt", value: 10 },
      ),
      { fieldId: PRICE.id, op: "eq", value: 0 },
    );
    expect(matches(tree, { [STATUS.id]: "open", [PRICE.id]: 20 })).toBe(true);
    expect(matches(tree, { [STATUS.id]: "open", [PRICE.id]: 5 })).toBe(false);
    expect(matches(tree, { [STATUS.id]: "closed", [PRICE.id]: 0 })).toBe(true);
  });

  it("treats an empty group as no constraint at all", () => {
    // The same thing it means to the query: a group that contributes no
    // condition narrows nothing. A constraint whose `when` is empty therefore
    // applies to every record, which is how the unconditional case is spelled.
    expect(matches(all(), {})).toBe(true);
    expect(matches(all(any()), {})).toBe(true);
  });

  it("keeps unknown out of the answer without turning it into its opposite", () => {
    // `WHERE NOT (span overlaps ...)` drops a row with no span, because NULL
    // survives the NOT. A two-valued evaluator would have accepted the record
    // the query then refuses to show — the exact silent mismatch valFilt is
    // built to avoid.
    const notThatDay = all({ fieldId: SPAN.id, op: "neq", value: "2026-08-04" });
    expect(matches(notThatDay, {})).toBe(false);
    expect(
      matches(notThatDay, {
        [SPAN.id]: { start: "2026-08-09T09:00:00.000Z", end: "2026-08-09T10:00:00.000Z" },
      }),
    ).toBe(true);

    const { truth } = evaluateFilterTree(FIELDS, notThatDay, {}, registry);
    expect(truth).toBeNull();
  });

  it("reads a bare day in the zone the question is asked in", () => {
    // B35 P2, from the other side: the same stored instant is inside the 4th
    // for one reader and outside it for another, and the constraint has to
    // agree with whichever filter is written against it.
    const onThe4th = all({ fieldId: CLOSED_AT.id, op: "eq", value: "2026-08-04" });
    const justBeforeMidnightUtc = { [CLOSED_AT.id]: "2026-08-04T23:30:00.000Z" };
    expect(matches(onThe4th, justBeforeMidnightUtc, "UTC")).toBe(true);
    // In Sydney that instant is already the morning of the 5th.
    expect(matches(onThe4th, justBeforeMidnightUtc, "Australia/Sydney")).toBe(false);
  });

  it("reports a filter it cannot translate instead of quietly passing it", () => {
    const { errors, matches: passed } = matchesFilterTree(
      FIELDS,
      all({ fieldId: "typ_missing", op: "eq", value: 1 }),
      {},
      registry,
    );
    expect(errors).toHaveLength(1);
    // An untranslatable leaf contributes nothing, exactly as it contributes no
    // SQL — so the tree is empty and matches. The error is what the caller
    // acts on; silently narrowing would be worse than saying so.
    expect(passed).toBe(true);
  });
});

/**
 * #404 — a typed time in a filter is the asker's time.
 *
 * A bare day was already read in the asker's zone (B35 P2). Anything else fell
 * through to comparing the operand with the stored `…Z` text, so
 * `gt 2026-08-05T00:00` from a reader in Vancouver, meaning after midnight on
 * their 5th (07:00Z), matched a record at 02:30Z, because "02:30" sorts after
 * "00:00" as text in UTC. An operand with an offset fared no better: text
 * comparison cannot read `-07:00`.
 */
describe("a typed time in a filter (#404)", () => {
  const at = (op: string, value: unknown, zone = "America/Vancouver") =>
    matches(all({ fieldId: CLOSED_AT.id, op, value }), RECORD, zone);
  /** 19:30 on 4 August in Vancouver. */
  const RECORD = { [CLOSED_AT.id]: "2026-08-05T02:30:00.000Z" };

  it("reads a wall clock without a zone in the asker's zone", () => {
    expect(at("gt", "2026-08-05T00:00")).toBe(false);
    expect(at("lt", "2026-08-05T00:00")).toBe(true);
    expect(at("gt", "2026-08-04T19:00")).toBe(true);
    expect(at("gt", "2026-08-04 19:45")).toBe(false);
    // The same text from somebody in UTC means 00:00 UTC on the 5th.
    expect(at("gt", "2026-08-05T00:00", "UTC")).toBe(true);
    expect(at("eq", "2026-08-04T19:30")).toBe(true);
  });

  it("reads an operand that names its zone as the moment it names", () => {
    expect(at("gt", "2026-08-05T00:00:00-07:00", "UTC")).toBe(false);
    expect(at("eq", "2026-08-04T19:30:00-07:00", "UTC")).toBe(true);
    expect(at("lte", "2026-08-05T02:30Z", "UTC")).toBe(true);
  });

  it("takes either end of a between as a time", () => {
    expect(at("between", ["2026-08-04T19:00", "2026-08-04T20:00"])).toBe(true);
    expect(at("between", ["2026-08-04T20:00", "2026-08-04T21:00"])).toBe(false);
  });

  it("reads a typed time against a period by overlap, in the asker's zone", () => {
    const meeting = {
      [SPAN.id]: { start: "2026-08-05T02:00:00.000Z", end: "2026-08-05T03:00:00.000Z" },
    };
    // 19:15 in Vancouver is inside the meeting; 20:15 is after it.
    expect(
      matches(
        all({ fieldId: SPAN.id, op: "eq", value: "2026-08-04T19:15" }),
        meeting,
        "America/Vancouver",
      ),
    ).toBe(true);
    expect(
      matches(
        all({ fieldId: SPAN.id, op: "eq", value: "2026-08-04T20:15" }),
        meeting,
        "America/Vancouver",
      ),
    ).toBe(false);
  });
});

/**
 * B161 — a filter that means "today" on the day it is asked.
 *
 * `lt today` on a due date answered with every record there was, next year's
 * included: the operand was compared as text, and "t" sorts after "2".
 */
describe("a relative day in a filter (B161)", () => {
  const DUE = field("date", "Due", "e");
  const CALC = { ...field("calculation", "Next step", "f"), config: { formula: "today()" } };
  const WITH_DUE = [...FIELDS, DUE, CALC];
  const ask = (one: FieldRow, op: string, value: unknown, stored: unknown, zone = "UTC") =>
    matchesFilterTree(
      WITH_DUE,
      all({ fieldId: one.id, op, value }),
      stored === undefined ? {} : { [one.id]: stored },
      registry,
      zone,
    );

  beforeAll(() => {
    // 02:30 UTC on the 5th, which is still the evening of the 4th in Vancouver.
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-08-05T02:30:00.000Z") });
  });
  afterAll(() => {
    vi.useRealTimers();
  });

  it("finds what is overdue, and only that", () => {
    expect(ask(DUE, "lt", "today", "2026-08-04").matches).toBe(true);
    expect(ask(DUE, "lt", "today", "2026-08-05").matches).toBe(false);
    expect(ask(DUE, "lt", "today", "2027-02-01").matches).toBe(false);
    expect(ask(DUE, "lt", "today", undefined).matches).toBe(false);
  });

  it("counts days either way, and between two of them", () => {
    expect(ask(DUE, "lte", "today-7", "2026-07-29").matches).toBe(true);
    expect(ask(DUE, "lte", "today-7", "2026-07-30").matches).toBe(false);
    const thisWeek = ["today", "today+7"];
    expect(ask(DUE, "between", thisWeek, "2026-08-12").matches).toBe(true);
    expect(ask(DUE, "between", thisWeek, "2026-08-13").matches).toBe(false);
  });

  it("is the asker's today", () => {
    expect(ask(DUE, "eq", "today", "2026-08-04", "America/Vancouver").matches).toBe(true);
    expect(ask(DUE, "eq", "today", "2026-08-04", "UTC").matches).toBe(false);
    // The whole day, on a field that holds a moment.
    const evening = "2026-08-05T04:00:00.000Z";
    expect(ask(CLOSED_AT, "eq", "today", evening, "America/Vancouver").matches).toBe(true);
    expect(ask(CLOSED_AT, "gt", "today", evening, "America/Vancouver").matches).toBe(false);
  });

  it("reads a calculated date, and does not call an empty one overdue", () => {
    expect(ask(CALC, "lt", "today", "2026-08-01").matches).toBe(true);
    expect(ask(CALC, "lt", "today", "2026-09-01").matches).toBe(false);
    expect(ask(CALC, "lte", "today", "").matches).toBe(false);
  });

  it("refuses a word that is not a day, rather than answer with everything", () => {
    for (const word of ["now", "todya", "Aug 4, 2026"]) {
      expect(ask(DUE, "lt", word, "2026-08-04").errors, word).toHaveLength(1);
      expect(ask(CLOSED_AT, "lt", word, "2026-08-04T00:00:00.000Z").errors, word).toHaveLength(1);
    }
    // Unfinished is not wrong: the builder starts from an empty operand.
    expect(ask(DUE, "lt", "", "2026-08-04").errors).toEqual([]);
  });

  it("leaves the word alone on a field that is not a date", () => {
    expect(ask(STATUS, "eq", "today", "today").matches).toBe(true);
  });
});
