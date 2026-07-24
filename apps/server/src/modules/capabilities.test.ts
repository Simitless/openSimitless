import { describe, expect, it } from "vitest";
import { effectiveCapabilities, ROLE_CAPABILITIES } from "@simitless/core";

describe("effectiveCapabilities (M56)", () => {
  it("returns the built-in role floor with no custom grants", () => {
    const caps = effectiveCapabilities("member");
    expect(caps.has("data.create")).toBe(true);
    expect(caps.has("data.view")).toBe(true);
    // members do not manage other members or edit apps
    expect(caps.has("workspace.manageMembers")).toBe(false);
    expect(caps.has("app.edit")).toBe(false);
  });

  it("adds custom grants on top of the base role (additive)", () => {
    const caps = effectiveCapabilities("member", ["app.edit"]);
    expect(caps.has("app.edit")).toBe(true); // granted
    expect(caps.has("data.create")).toBe(true); // still has member floor
    expect(caps.has("app.delete")).toBe(false); // NOT granted → still denied
  });

  it("never removes a capability the base role already has", () => {
    // A custom role built on admin keeps every admin capability regardless of
    // the (smaller) grant list.
    const caps = effectiveCapabilities("admin", ["data.export"]);
    for (const cap of ROLE_CAPABILITIES.admin) expect(caps.has(cap)).toBe(true);
  });

  it("ignores unknown capability keys", () => {
    const caps = effectiveCapabilities("viewer", ["not.a.real.capability"]);
    expect(caps.has("not.a.real.capability")).toBe(false);
    expect(caps.has("data.view")).toBe(true);
  });

  it("normalises unknown role strings to member", () => {
    const caps = effectiveCapabilities("legacy-weird-role");
    expect(caps.has("data.create")).toBe(true);
    expect(caps.has("workspace.delete")).toBe(false);
  });

  it("owner has the commercial capabilities in its floor (enforced only by the closed layer)", () => {
    const caps = effectiveCapabilities("owner");
    expect(caps.has("workspace.billing")).toBe(true);
    expect(caps.has("workspace.delete")).toBe(true);
  });
});
