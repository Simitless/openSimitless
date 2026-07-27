import { describe, expect, it } from "vitest";
import { dormancyAction } from "./dormancy";

const days = (n: number) => n * 24 * 3600 * 1000;
const now = new Date("2026-07-27T04:52:00Z");
const ago = (n: number) => new Date(now.getTime() - days(n));

describe("dormancyAction (B23 P2, legacy usersAutoDeletion)", () => {
  it("disabled → never acts", () => {
    expect(dormancyAction(ago(9999), null, now, 0, 60)).toBe("none");
  });

  it("active accounts are left alone", () => {
    expect(dormancyAction(ago(10), null, now, 300, 60)).toBe("none");
    expect(dormancyAction(ago(299), null, now, 300, 60)).toBe("none");
  });

  it("dormant and unwarned → warn", () => {
    expect(dormancyAction(ago(301), null, now, 300, 60)).toBe("warn");
  });

  it("warned → delete only after the grace period", () => {
    expect(dormancyAction(ago(320), ago(10), now, 300, 60)).toBe("none");
    expect(dormancyAction(ago(400), ago(60), now, 300, 60)).toBe("delete");
    expect(dormancyAction(ago(400), ago(90), now, 300, 60)).toBe("delete");
  });

  it("signing back in after the warning re-arms the account", () => {
    // Last activity is fresh even though a warning was sent earlier.
    expect(dormancyAction(ago(5), ago(30), now, 300, 60)).toBe("clear");
  });
});
