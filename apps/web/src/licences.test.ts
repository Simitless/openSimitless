import { describe, expect, it } from "vitest";
import { canRelicense, LICENCE_COMPAT, LICENCES, relicenseWarning } from "./licences";

describe("licence compat matrix (B25 P2, legacy mperm/compat/pperm)", () => {
  it("more-permissive → more-restrictive is allowed", () => {
    expect(canRelicense("cc0", "cc-by")).toBe(true);
    expect(canRelicense("cc-by", "cc-by-nc-nd")).toBe(true);
    expect(canRelicense("public-domain", "sdl-nc")).toBe(true);
  });

  it("restrictive → permissive is refused", () => {
    expect(canRelicense("cc-by-nc", "cc-by")).toBe(false);
    expect(canRelicense("sdl", "cc-by")).toBe(false);
    expect(canRelicense("cc-by-nc-nd", "cc0")).toBe(false);
  });

  it("equivalents pass in the declared direction", () => {
    expect(canRelicense("gfdl", "cc-by-sa")).toBe(true);
    expect(canRelicense("lal", "gfdl")).toBe(true);
    expect(canRelicense("public-domain", "cc0")).toBe(true);
  });

  it("same, missing or unknown licences never warn", () => {
    expect(canRelicense("cc-by", "cc-by")).toBe(true);
    expect(canRelicense(null, "cc-by")).toBe(true);
    expect(canRelicense("cc-by", null)).toBe(true);
    expect(canRelicense("not-a-licence", "cc-by")).toBe(true);
    expect(relicenseWarning(null, "sdl")).toBeNull();
    expect(relicenseWarning("cc-by", "cc-by-sa")).toBeNull();
  });

  it("warning names both licences", () => {
    const warning = relicenseWarning("cc-by-nc", "cc-by");
    expect(warning).toContain("CC BY-NC 4.0");
    expect(warning).toContain("CC BY 4.0");
  });

  it("the matrix covers the whole catalogue and references only known ids", () => {
    const known = new Set(LICENCES.map((licence) => licence.id));
    expect(Object.keys(LICENCE_COMPAT).sort()).toEqual([...known].sort());
    for (const [id, compat] of Object.entries(LICENCE_COMPAT))
      for (const referenced of [
        ...compat.relicensableTo,
        ...compat.equivalentTo,
        ...compat.mayTakeFrom,
      ])
        expect(known.has(referenced), `${id} references unknown ${referenced}`).toBe(true);
  });
});
