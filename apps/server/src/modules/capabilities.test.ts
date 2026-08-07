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

/**
 * M56 P2 — the sweep that replaced the last bare `requireRole` guards.
 *
 * These lock the **floors**, which is the whole non-breaking claim: each new
 * capability was previously guarded by a role rank, so its floor must be that
 * same rank. Get one wrong and either somebody silently loses access they had,
 * or — worse — a member silently gains an admin power. Neither shows up in a
 * route test that only exercises an owner.
 */
describe("M56 P2 capability floors match the ranks they replaced", () => {
  const wasAdminGuarded = [
    "app.audit",
    "app.smtp",
    "portal.manage",
    "connector.manage",
    "backup.manage",
    "ai.configure",
  ];

  it('gives admin exactly what requireRole("admin") gave', () => {
    const admin = effectiveCapabilities("admin");
    const member = effectiveCapabilities("member");
    for (const key of wasAdminGuarded) {
      expect(admin.has(key), `${key} must stay reachable for an admin`).toBe(true);
      expect(member.has(key), `${key} must NOT become a member power`).toBe(false);
    }
  });

  it("keeps app locking owner-only", () => {
    // Locking is what makes a certificate mean something (M41). An admin floor
    // would quietly widen who can freeze — and unfreeze — a certified config.
    expect(effectiveCapabilities("owner").has("app.lock")).toBe(true);
    expect(effectiveCapabilities("admin").has("app.lock")).toBe(false);
  });

  it("keeps page sharing at the member rank it already had", () => {
    expect(effectiveCapabilities("member").has("page.share")).toBe(true);
    expect(effectiveCapabilities("viewer").has("page.share")).toBe(false);
  });

  it("lets a custom role grant what only a rank could reach before", () => {
    // The point of the sweep: this was impossible while the guards read rank.
    const opsRole = effectiveCapabilities("member", ["connector.manage", "backup.manage"]);
    expect(opsRole.has("connector.manage")).toBe(true);
    expect(opsRole.has("backup.manage")).toBe(true);
    // …without smuggling in the rest of admin.
    expect(opsRole.has("app.delete")).toBe(false);
    expect(opsRole.has("workspace.manageMembers")).toBe(false);
    expect(opsRole.has("app.lock")).toBe(false);
  });
});
