import { describe, expect, it } from "vitest";
import { colorForUser, hslHex } from "./userColor";

/**
 * The exact expression y-prosemirror (and its fork, y-tiptap) tests the colour against
 * (`rxValidColor`, cursor-plugin.js). Copied rather than imported because the
 * point is to fail here if the library's contract and ours ever drift — an
 * import would just agree with whatever the library currently says.
 */
const Y_PROSEMIRROR = /^#[0-9a-fA-F]{6}$/;

describe("a person's collaboration colour", () => {
  it("is a six-digit hex, which is the only thing the caret can read", () => {
    for (const id of ["usr_1", "usr_01m1rbmk61er381424b9fjkhjm", "", "z".repeat(64)]) {
      expect(colorForUser(id)).toMatch(Y_PROSEMIRROR);
    }
  });

  it("survives the alpha byte the selection highlight appends to it", () => {
    // `background-color: ${user.color}70` — the line that rendered nothing
    // when this was `hsl(…)`.
    expect(`${colorForUser("usr_1")}70`).toMatch(/^#[0-9a-f]{8}$/);
  });

  it("is the same colour for the same person, and not for a different one", () => {
    expect(colorForUser("usr_1")).toBe(colorForUser("usr_1"));
    expect(colorForUser("usr_1")).not.toBe(colorForUser("usr_2"));
  });

  it("converts the hue wheel the way the standard says", () => {
    expect(hslHex(0, 1, 0.5)).toBe("#ff0000");
    expect(hslHex(120, 1, 0.5)).toBe("#00ff00");
    expect(hslHex(240, 1, 0.5)).toBe("#0000ff");
    expect(hslHex(0, 0, 0.5)).toBe("#808080");
  });

  it("stays inside the sector table at the top of the wheel", () => {
    // 360 lands on sector 6, which does not exist; the modulo is what keeps
    // the lookup in range rather than returning undefined.
    expect(hslHex(360, 1, 0.5)).toBe("#ff0000");
  });
});
