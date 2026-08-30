import { describe, expect, it } from "vitest";
import { activationFunnel, activationRow, type ActivationInput, returnedOn } from "./activation";

/**
 * The funnel's arithmetic, stated.
 *
 * The route around it is a handful of queries; what is worth pinning is what
 * the numbers *mean*, because every one of these is a decision somebody could
 * reasonably have made the other way and would then read the same on screen.
 */

const SIGNUP = new Date("2026-08-24T09:00:00.000Z");

const account = (overrides: Partial<ActivationInput> = {}): ActivationInput => ({
  userId: "user_1",
  email: "ada@example.com",
  signedUpAt: SIGNUP,
  firstAppAt: null,
  firstTemplateAppAt: null,
  firstRecordAt: null,
  firstInviteAt: null,
  signInDays: [],
  ...overrides,
});

describe("coming back", () => {
  it("does not count the day they signed up", () => {
    // Sign up, close the tab, open it again after lunch. That is one visit,
    // and counting it would make the only retention number here dishonest on
    // its first day.
    expect(returnedOn(SIGNUP, ["2026-08-24"])).toBeNull();
  });

  it("counts a later day, and reports the first one", () => {
    expect(returnedOn(SIGNUP, ["2026-08-24", "2026-08-27", "2026-08-25"])).toBe("2026-08-25");
  });

  it("ignores days before the account existed", () => {
    // Not reachable through sign-in, but a clock skew or a backfilled row
    // would otherwise read as retention that never happened.
    expect(returnedOn(SIGNUP, ["2026-08-20"])).toBeNull();
  });
});

describe("one account's timeline", () => {
  it("takes the earlier of the two ways an app can arrive", () => {
    const row = activationRow(
      account({
        firstTemplateAppAt: new Date("2026-08-24T10:00:00.000Z"),
        firstAppAt: new Date("2026-08-24T11:00:00.000Z"),
      }),
    );
    expect(row.reached.app).toBe("2026-08-24T10:00:00.000Z");
    expect(row.firstAppFrom, "the template came first, so that is how they started").toBe(
      "template",
    );
  });

  it("says scratch when only a built-from-nothing app exists", () => {
    const row = activationRow(account({ firstAppAt: new Date("2026-08-24T10:00:00.000Z") }));
    expect(row.firstAppFrom).toBe("scratch");
  });

  it("reaches no step at all for somebody who only signed up", () => {
    const row = activationRow(account());
    expect(row.reached).toEqual({ app: null, record: null, invite: null, returned: null });
    expect(row.firstAppFrom).toBeNull();
  });
});

describe("the funnel over a cohort", () => {
  it("counts each step independently, because they are not a staircase", () => {
    // Somebody can invite a colleague before adding a record — the steps are
    // moments, not a sequence to be forced into order. A funnel that assumed
    // otherwise would under-report the last step for exactly the people who
    // are most engaged.
    const rows = [
      activationRow(account({ userId: "a", firstAppAt: new Date("2026-08-24T10:00:00.000Z") })),
      activationRow(
        account({
          userId: "b",
          firstAppAt: new Date("2026-08-24T10:00:00.000Z"),
          firstInviteAt: new Date("2026-08-24T12:00:00.000Z"),
        }),
      ),
    ];
    const funnel = activationFunnel(rows);
    expect(funnel.signedUp).toBe(2);
    expect(funnel.reached).toEqual({ app: 2, record: 0, invite: 1, returned: 0 });
  });

  it("reports a median rather than a mean, so one straggler does not hide the rest", () => {
    const hoursLater = (hours: number) => new Date(SIGNUP.getTime() + hours * 3_600_000);
    const rows = [1, 2, 3, 500].map((hours, index) =>
      activationRow(account({ userId: `u${index}`, firstAppAt: hoursLater(hours) })),
    );
    // The mean of 1, 2, 3 and 500 is 126.5 — a number describing nobody.
    expect(activationFunnel(rows).medianHoursTo.app).toBe(2.5);
  });

  it("never reports a return as faster than a day", () => {
    // `returned` is known to the day, and measuring from the start of that day
    // is what keeps "came back" from reading as "came back in four hours"
    // purely because they signed up in the evening.
    const row = activationRow(account({ signInDays: ["2026-08-25"] }));
    const funnel = activationFunnel([row]);
    expect(row.reached.returned).toBe("2026-08-25");
    expect(funnel.medianHoursTo.returned).toBeGreaterThanOrEqual(0);
    expect(funnel.medianHoursTo.returned).toBeLessThan(24);
  });

  it("splits how the first app arrived, and counts nobody twice", () => {
    const rows = [
      activationRow(account({ userId: "a", firstAppAt: new Date("2026-08-24T10:00:00.000Z") })),
      activationRow(
        account({ userId: "b", firstTemplateAppAt: new Date("2026-08-24T10:00:00.000Z") }),
      ),
      activationRow(account({ userId: "c" })),
    ];
    const funnel = activationFunnel(rows);
    expect(funnel.firstAppFromScratch).toBe(1);
    expect(funnel.firstAppFromTemplate).toBe(1);
    expect(funnel.firstAppFromTemplate + funnel.firstAppFromScratch).toBe(funnel.reached.app);
  });

  it("answers for an empty cohort without inventing a zero that reads as a fact", () => {
    const funnel = activationFunnel([]);
    expect(funnel.signedUp).toBe(0);
    // Null, not 0: "nobody took any time" and "nobody got there" are different
    // statements, and a dashboard showing 0h would say the first.
    expect(funnel.medianHoursTo.app).toBeNull();
  });
});
