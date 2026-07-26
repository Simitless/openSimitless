import { describe, expect, it } from "vitest";
import { evaluateFormula } from "../evaluator";

const data = {
  "f-date": "2026-07-07", // a Tuesday
  "f-stamp": "2026-07-07T14:30",
};
const run = (formula: string) => evaluateFormula(formula, data);

describe("date construction", () => {
  it("builds a date and a datetime from parts", () => {
    expect(run("date(2026, 7, 7)")).toBe("2026-07-07");
    expect(run("datetime(2026, 7, 7, 14, 30)")).toBe("2026-07-07T14:30");
    // Out-of-range parts roll over, as in a spreadsheet.
    expect(run("date(2026, 13, 1)")).toBe("2027-01-01");
    expect(run("date(2026, 3, 0)")).toBe("2026-02-28");
  });

  it("builds a clock time and wraps past midnight", () => {
    expect(run("time(9, 5)")).toBe("09:05:00");
    expect(run("time(9, 5, 3)")).toBe("09:05:03");
    expect(run("time(25, 0)")).toBe("01:00:00");
  });

  it("parses text into a date, or null when it is not one", () => {
    expect(run('datevalue("2026-07-07")')).toBe("2026-07-07");
    expect(run('datevalue("not a date")')).toBeNull();
    expect(run('isdate("2026-07-07")')).toBe(true);
    expect(run('isdate("banana")')).toBe(false);
    expect(run('isdate("")')).toBe(false);
  });
});

/**
 * The whole date group reads UTC. A bare "2026-07-07" parses as UTC midnight,
 * so a local-time getter returns 6 July on any host west of Greenwich — and a
 * computed column would then hold different values on different deployments.
 * These assertions are the guard against a local-time getter creeping back in.
 */
describe("timezone independence", () => {
  it("reads the same day, month and weekday under a negative UTC offset", () => {
    const originalTz = process.env.TZ;
    process.env.TZ = "America/Los_Angeles";
    try {
      // Guard against a vacuous test: if setting TZ did not actually move the
      // process's local time, this proves nothing and must fail loudly.
      expect(
        new Date("2026-07-07").getTimezoneOffset(),
        "TZ did not take effect — the assertions below would pass trivially",
      ).toBeGreaterThan(0);

      expect(evaluateFormula('day("2026-07-07")', data)).toBe(7);
      expect(evaluateFormula('month("2026-07-07")', data)).toBe(7);
      expect(evaluateFormula('year("2026-01-01")', data)).toBe(2026);
      expect(evaluateFormula('weekday("2026-07-07")', data)).toBe(2); // Tuesday
      expect(evaluateFormula('startofmonth("2026-07-07")', data)).toBe("2026-07-01");
      expect(evaluateFormula('startofweek("2026-07-07")', data)).toBe("2026-07-06");
      expect(evaluateFormula('dayname("2026-07-07")', data)).toBe("Tuesday");
      expect(evaluateFormula('endofmonth("2026-07-07")', data)).toBe("2026-07-31");
      expect(evaluateFormula('workdays("2026-07-06", "2026-07-10")', data)).toBe(5);
    } finally {
      process.env.TZ = originalTz;
    }
  });
});

describe("boundaries", () => {
  it("finds day, week, month, quarter and year edges", () => {
    expect(run("startofday({{f-stamp}})")).toBe("2026-07-07T00:00");
    expect(run("endofday({{f-stamp}})")).toBe("2026-07-07T23:59");
    // Weeks start Monday by default (ISO); pass 0 for the US convention.
    expect(run("startofweek({{f-date}})")).toBe("2026-07-06");
    expect(run("endofweek({{f-date}})")).toBe("2026-07-12");
    expect(run("startofweek({{f-date}}, 0)")).toBe("2026-07-05");
    expect(run("endofweek({{f-date}}, 0)")).toBe("2026-07-11");
    expect(run("startofquarter({{f-date}})")).toBe("2026-07-01");
    expect(run("endofquarter({{f-date}})")).toBe("2026-09-30");
    expect(run("startofyear({{f-date}})")).toBe("2026-01-01");
    expect(run("endofyear({{f-date}})")).toBe("2026-12-31");
    expect(run("endofmonth({{f-date}})")).toBe("2026-07-31");
  });

  it("shifts by whole months without overflowing short ones", () => {
    expect(run('edate("2026-01-31", 1)')).toBe("2026-02-28");
    expect(run('edate("2026-03-15", -1)')).toBe("2026-02-15");
    expect(run('eomonth("2026-01-15", 1)')).toBe("2026-02-28");
    expect(run('eomonth("2026-01-15", 0)')).toBe("2026-01-31");
  });
});

describe("business days", () => {
  it("counts inclusive business days, and signs a reversed range", () => {
    // Mon 6 July → Fri 10 July is 5 working days, both ends included.
    expect(run('workdays("2026-07-06", "2026-07-10")')).toBe(5);
    expect(run('workdays("2026-07-06", "2026-07-12")')).toBe(5); // weekend adds none
    expect(run('workdays("2026-07-06", "2026-07-06")')).toBe(1);
    expect(run('workdays("2026-07-10", "2026-07-06")')).toBe(-5);
  });

  it("excludes holidays given as one date or a list", () => {
    expect(run('workdays("2026-07-06", "2026-07-10", "2026-07-08")')).toBe(4);
    expect(run('workdays("2026-07-06", "2026-07-10", sequence(0))')).toBe(5);
  });

  it("steps forward and backward over weekends", () => {
    // Friday 10 July + 1 working day is Monday 13 July, not Saturday.
    expect(run('workday("2026-07-10", 1)')).toBe("2026-07-13");
    expect(run('workday("2026-07-13", -1)')).toBe("2026-07-10");
    expect(run('workday("2026-07-06", 0)')).toBe("2026-07-06");
    expect(run('workday("2026-07-10", 1, "2026-07-13")')).toBe("2026-07-14");
    expect(run('isworkday("2026-07-11")')).toBe(false); // Saturday
    expect(run('isworkday("2026-07-10")')).toBe(true);
  });
});

describe("naming and inspection", () => {
  it("names days and months, honouring a locale", () => {
    expect(run("dayname({{f-date}})")).toBe("Tuesday");
    expect(run('dayname({{f-date}}, "fr")')).toBe("mardi");
    expect(run("monthname({{f-date}})")).toBe("July");
    expect(run('monthname({{f-date}}, "fr")')).toBe("juillet");
    expect(run('dayname({{f-date}}, "not-a-locale!!")')).toBe("");
  });

  it("computes ISO weeks, including the year-boundary cases", () => {
    expect(run('isoweeknumber("2026-01-01")')).toBe(1);
    // 1 Jan 2027 is a Friday — ISO week 53 of 2026, not week 1 of 2027.
    expect(run('isoweeknumber("2027-01-01")')).toBe(53);
    expect(run('isoweeknumber("2026-12-31")')).toBe(53);
    expect(run("isoweeknumber({{f-date}})")).toBe(28);
    expect(run("weeknumber({{f-date}})")).toBe(28);
  });

  it("does day-of-year and leap years", () => {
    expect(run('dayofyear("2026-01-01")')).toBe(1);
    expect(run('dayofyear("2026-12-31")')).toBe(365);
    expect(run("isleapyear(2024)")).toBe(true);
    expect(run("isleapyear(1900)")).toBe(false);
    expect(run("isleapyear(2000)")).toBe(true);
    expect(run('isleapyear("2024-05-05")')).toBe(true);
  });

  it("compares against a reference date deterministically", () => {
    expect(run('isfuture("2030-01-01", "2026-01-01")')).toBe(true);
    expect(run('ispast("2020-01-01", "2026-01-01")')).toBe(true);
  });
});
