import { describe, expect, it } from "vitest";
import { catalogNames, FUNCTION_CATEGORIES } from "./catalog";
import { functionNames } from "./evaluator";

/**
 * The catalogue is hand-maintained data (it must stay browser-safe, so it
 * cannot import the library). These are the locks that keep it honest: a
 * function added to the library without a catalogue entry — or the reverse —
 * fails the build, not the user hunting for a function the picker doesn't show.
 */
describe("function catalogue", () => {
  it("covers exactly the registered functions and special forms", () => {
    const catalogued = catalogNames().sort();
    const registered = functionNames();
    const missing = registered.filter((name) => !catalogued.includes(name));
    const stale = catalogued.filter((name) => !registered.includes(name));
    expect(missing, "registered but not in the catalogue (add to a category)").toEqual([]);
    expect(stale, "catalogued but not registered (remove or implement)").toEqual([]);
  });

  it("lists each function exactly once", () => {
    const names = catalogNames();
    const duplicates = names.filter((name, index) => names.indexOf(name) !== index);
    expect([...new Set(duplicates)]).toEqual([]);
  });

  it("has no empty categories", () => {
    for (const category of FUNCTION_CATEGORIES) {
      expect(category.names.length, category.key).toBeGreaterThan(0);
    }
  });
});
