import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyDisplayPrefs,
  cachedPrefs,
  type DisplayPrefs,
  dateFormatOf,
  withPref,
} from "./displayPrefs";

/** happy-dom has no `matchMedia`; contrast: "auto" asks for one. */
function stubMatchMedia(matches: boolean): void {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

describe("withPref", () => {
  it("sends an explicit null when a setting goes back to auto", () => {
    // The server MERGES an update into what it holds, so simply leaving the
    // key out would keep the old value — the setting would look like it saved
    // and then come back on the next load. This is the whole reason the update
    // shape allows null.
    const next = withPref({ dateOrder: "dmy" }, "dateOrder", "auto");
    expect(next.dateOrder).toBeNull();
  });

  it("leaves the other keys alone", () => {
    const next = withPref({ zone: "Europe/Paris", contrast: "more" }, "textSize", "larger");
    expect(next).toEqual({ zone: "Europe/Paris", contrast: "more", textSize: "larger" });
  });

  it("treats an undefined value as a clear too", () => {
    expect(withPref({ contrast: "more" }, "contrast", undefined).contrast).toBeNull();
  });
});

describe("dateFormatOf", () => {
  it("takes only the date half of the preferences", () => {
    const prefs: DisplayPrefs = {
      zone: "Asia/Tokyo",
      dateOrder: "ymd",
      dateMonth: "written",
      textSize: "large",
    };
    expect(dateFormatOf(prefs)).toEqual({ order: "ymd", month: "written" });
  });
});

describe("cachedPrefs", () => {
  beforeEach(() => localStorage.clear());

  it("round-trips what was mirrored", () => {
    localStorage.setItem("simitless.displayPrefs", JSON.stringify({ textSize: "larger" }));
    expect(cachedPrefs()).toEqual({ textSize: "larger" });
  });

  it("returns empty rather than throwing on a corrupt mirror", () => {
    // This runs before React mounts, so a throw here is a blank app.
    localStorage.setItem("simitless.displayPrefs", "{not json");
    expect(cachedPrefs()).toEqual({});
  });
});

describe("applyDisplayPrefs", () => {
  beforeEach(() => {
    document.documentElement.className = "";
    stubMatchMedia(false);
  });

  it("puts the text size on the root element", () => {
    applyDisplayPrefs({ textSize: "larger" });
    expect(document.documentElement.classList.contains("text-larger")).toBe(true);
    expect(document.documentElement.classList.contains("text-large")).toBe(false);
  });

  it("clears a class when the setting goes back to auto", () => {
    applyDisplayPrefs({ textSize: "large" });
    applyDisplayPrefs({});
    expect(document.documentElement.classList.contains("text-large")).toBe(false);
  });

  it("follows the device when contrast is auto", () => {
    stubMatchMedia(true);
    applyDisplayPrefs({});
    expect(document.documentElement.classList.contains("contrast")).toBe(true);
  });

  it("lets an explicit choice win over the device", () => {
    stubMatchMedia(true);
    // Someone whose OS asks for more contrast, on a screen where they do not
    // want it: an explicit "auto" is the only way back, and this is the case
    // that proves the explicit value is read at all.
    applyDisplayPrefs({ contrast: "more" });
    expect(document.documentElement.classList.contains("contrast")).toBe(true);
    stubMatchMedia(false);
    applyDisplayPrefs({ contrast: "more" });
    expect(document.documentElement.classList.contains("contrast")).toBe(true);
    applyDisplayPrefs({});
    expect(document.documentElement.classList.contains("contrast")).toBe(false);
  });

  it("keeps the dark class it did not set", () => {
    document.documentElement.classList.add("dark");
    applyDisplayPrefs({ contrast: "more" });
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.classList.contains("contrast")).toBe(true);
  });
});
