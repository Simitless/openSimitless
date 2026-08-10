import { describe, expect, it } from "vitest";
import { type DateFormatPreference, formatDate, isDefaultDateFormat } from "./dateFormat.js";

const AUGUST = new Date("2026-08-04T12:00:00Z");

/** Every case pins the zone, or the answer depends on where the test runs. */
const at = (preference: DateFormatPreference | undefined, withTime = false) =>
  formatDate(AUGUST, preference, { withTime, timeZone: "UTC", locale: "en-GB" });

describe("the default is not a formatting decision", () => {
  it("treats absent, empty and all-auto as the same thing", () => {
    expect(isDefaultDateFormat(undefined)).toBe(true);
    expect(isDefaultDateFormat({})).toBe(true);
    expect(isDefaultDateFormat({ order: "auto", month: "auto" })).toBe(true);
    expect(isDefaultDateFormat({ order: "dmy" })).toBe(false);
    expect(isDefaultDateFormat({ month: "numeric" })).toBe(false);
  });

  it("renders exactly what Intl's medium style renders", () => {
    // The overwhelming majority of readers never open this setting, and they
    // must get what the platform rendered before it existed — not an
    // equivalent-looking reconstruction that could drift from it.
    const plain = new Intl.DateTimeFormat("en-GB", {
      dateStyle: "medium",
      timeZone: "UTC",
    }).format(AUGUST);
    expect(at(undefined)).toBe(plain);
    expect(at({})).toBe(plain);
  });

  it("keeps the time alongside when asked", () => {
    const plain = new Intl.DateTimeFormat("en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "UTC",
    }).format(AUGUST);
    expect(at(undefined, true)).toBe(plain);
  });
});

describe("field order", () => {
  it("puts the fields where the reader asked", () => {
    // The legacy intent: dd/mm/yyyy, mm/dd/yyyy, yyyy/mm/dd — as an ORDER
    // rather than as three string templates.
    expect(at({ order: "dmy", month: "numeric" })).toBe("04/08/2026");
    expect(at({ order: "mdy", month: "numeric" })).toBe("08/04/2026");
    expect(at({ order: "ymd", month: "numeric" })).toBe("2026/08/04");
  });

  it("writes the month out when asked, in the reader's own language", () => {
    expect(at({ order: "dmy", month: "written" })).toBe("04 Aug 2026");
    expect(
      formatDate(AUGUST, { order: "dmy", month: "written" }, { timeZone: "UTC", locale: "fr-FR" }),
    ).toBe("04 août 2026");
  });

  it("leaves the order alone when only the month style was chosen", () => {
    // en-GB is day-first; asking for a written month must not silently
    // reorder it into something the reader did not ask for.
    expect(at({ month: "written" })).toBe("04 Aug 2026");
  });

  it("reorders a locale whose separators are not all the same", () => {
    // en-US medium is "Aug 04, 2026": a space then a comma-space. Both are
    // real punctuation even though they differ, so the preference applies —
    // an earlier rule that required every separator to match declined here,
    // which quietly ignored the setting for the app's most common locale.
    const us = (preference: DateFormatPreference) =>
      formatDate(AUGUST, preference, { timeZone: "UTC", locale: "en-US" });
    expect(us({ order: "dmy" })).toBe("04 Aug 2026");
    expect(us({ order: "ymd" })).toBe("2026 Aug 04");
  });

  it("leaves a date that is already in the requested order untouched", () => {
    // en-US is month-first, so asking for month-first is asking for what the
    // locale already does — including its comma, which a rebuild would drop.
    expect(formatDate(AUGUST, { order: "mdy" }, { timeZone: "UTC", locale: "en-US" })).toBe(
      "Aug 04, 2026",
    );
  });

  it("appends the time without reordering it", () => {
    // No locale writes the clock before the date, and none of the six legacy
    // options touched the time at all.
    expect(at({ order: "ymd", month: "numeric" }, true)).toBe("2026/08/04 12:00");
  });
});

describe("scripts that are not Latin numerals with slashes", () => {
  /**
   * The reason the six legacy templates were not ported literally. A string
   * template bakes in Western separators and digits; taking the parts from
   * `Intl` keeps whatever the locale actually uses and only moves the fields.
   */
  it("keeps the locale's own digits", () => {
    const arabic = formatDate(
      AUGUST,
      { order: "dmy", month: "numeric" },
      { timeZone: "UTC", locale: "ar-EG" },
    );
    // Eastern Arabic numerals, not 0-9 — which a hard-coded "dd/mm/yyyy"
    // template could never have produced.
    expect(arabic).toMatch(/[٠-٩]/);
    expect(arabic).not.toMatch(/[0-9]/);
  });

  it("keeps a locale's own separator and its trailing mark", () => {
    // Korean numeric dates are "2026. 08. 04." — a separator with a space and
    // a full stop after the last field, both preserved through the reorder.
    expect(
      formatDate(AUGUST, { order: "dmy", month: "numeric" }, { timeZone: "UTC", locale: "ko-KR" }),
    ).toBe("04. 08. 2026.");
  });

  it("declines to reorder when the literals are field suffixes, not separators", () => {
    // ja-JP with a written month is 2026年8月04日 — 年/月/日 label the field
    // BEFORE them. Reordering around one of those would produce 04年8月2026日:
    // the day labelled as a year. The month style is still honoured; the
    // locale keeps its order.
    const japanese = formatDate(
      AUGUST,
      { order: "dmy", month: "written" },
      { timeZone: "UTC", locale: "ja-JP" },
    );
    expect(japanese).toBe("2026年8月04日");
    expect(japanese).not.toMatch(/^04年/);
  });

  it("still reorders that same locale when it does use separators", () => {
    // ja-JP numeric is 2026/08/04 — real punctuation, so the preference applies.
    expect(
      formatDate(AUGUST, { order: "dmy", month: "numeric" }, { timeZone: "UTC", locale: "ja-JP" }),
    ).toBe("04/08/2026");
  });
});

describe("the zone still decides which day it is", () => {
  it("formats in the zone it is given", () => {
    const late = new Date("2026-08-04T23:30:00Z");
    const preference: DateFormatPreference = { order: "ymd", month: "numeric" };
    expect(formatDate(late, preference, { timeZone: "America/New_York", locale: "en-GB" })).toBe(
      "2026/08/04",
    );
    // Already the 5th in Paris — B35's rule, unchanged by a format preference.
    expect(formatDate(late, preference, { timeZone: "Europe/Paris", locale: "en-GB" })).toBe(
      "2026/08/05",
    );
  });
});
