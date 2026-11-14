import { describe, expect, it } from "vitest";
import { modeFor } from "./buildMode";

const base = { canBuild: true, empty: false, choice: null, browserDefault: null } as const;

describe("modeFor", () => {
  it("opens in use, even for the person who built it", () => {
    expect(modeFor(base)).toBe("use");
  });

  it("opens an empty app in build — there is nothing in it to use", () => {
    expect(modeFor({ ...base, empty: true })).toBe("build");
  });

  it("does not guess while the tables are still loading", () => {
    // Build flashing up and away again on every load would be worse than
    // arriving a moment late on the one app that is empty.
    expect(modeFor({ ...base, empty: undefined })).toBe("use");
  });

  it("remembers the last choice for the app, either way", () => {
    expect(modeFor({ ...base, choice: "on" })).toBe("build");
    // Chosen "use" on an empty app: somebody looking at what their users see.
    expect(modeFor({ ...base, empty: true, choice: "off" })).toBe("use");
  });

  it("is always use for somebody who cannot build, whatever the browser remembers", () => {
    const cannot = { ...base, canBuild: false };
    expect(modeFor({ ...cannot, choice: "on" })).toBe("use");
    expect(modeFor({ ...cannot, empty: true })).toBe("use");
    expect(modeFor({ ...cannot, browserDefault: "on" })).toBe("use");
  });

  it("lets a browser default to build, under an explicit choice for the app", () => {
    expect(modeFor({ ...base, browserDefault: "on" })).toBe("build");
    expect(modeFor({ ...base, browserDefault: "on", choice: "off" })).toBe("use");
  });
});
