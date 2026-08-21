import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  allGrantedCapabilities,
  CAPABILITIES,
  effectiveCapabilities,
  normaliseScopedGrants,
  parseScopeKey,
  ROLE_CAPABILITIES,
  scopeKey,
  scopedCapabilities,
} from "@simitless/core";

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

describe("scoped grants (M56 P2)", () => {
  const CRM = "app_crm";
  const INVOICES = "typ_invoices";
  const grants = {
    [scopeKey("app", CRM)]: ["schema.edit"],
    [scopeKey("type", INVOICES)]: ["data.delete"],
  };

  it("grants the capability inside its scope and nowhere else", () => {
    // The whole point: "App Manager, but only for the CRM".
    expect(scopedCapabilities(grants, { appId: CRM }).has("schema.edit")).toBe(true);
    expect(scopedCapabilities(grants, { appId: "app_other" }).has("schema.edit")).toBe(false);
    // No app named at all is not a wildcard.
    expect(scopedCapabilities(grants, {}).has("schema.edit")).toBe(false);
  });

  it("does not leak a type-scoped grant to the app around it", () => {
    // Deleting records in Invoices must not become deleting records anywhere
    // in the app that happens to contain Invoices.
    expect(scopedCapabilities(grants, { appId: CRM }).has("data.delete")).toBe(false);
    expect(scopedCapabilities(grants, { typeIds: [INVOICES] }).has("data.delete")).toBe(true);
  });

  it("matches any of the types the route names, so a table covers its fields", () => {
    // The caller passes the named type AND its parent; either matching is a hit.
    expect(
      scopedCapabilities(grants, { typeIds: ["typ_field", INVOICES] }).has("data.delete"),
    ).toBe(true);
    expect(scopedCapabilities(grants, { typeIds: [undefined, null] }).has("data.delete")).toBe(
      false,
    );
  });

  it("ignores unknown capabilities and malformed scopes", () => {
    // The column is JSONB that travels through imports and backups; writing a
    // key into it must not be a way to invent a capability or a wildcard.
    const junk = {
      "app:app_crm": ["not.a.capability", "schema.edit"],
      everything: ["app.delete"],
      "app:": ["app.delete"],
      "user:u1": ["app.delete"],
      "app:app_crm:extra": ["app.delete"],
    };
    const resolved = scopedCapabilities(junk, { appId: CRM });
    expect(resolved.has("schema.edit")).toBe(true);
    expect(resolved.has("not.a.capability")).toBe(false);
    expect(resolved.has("app.delete")).toBe(false);
  });

  it("survives a column that is not an object at all", () => {
    for (const raw of [null, undefined, [], "app:1", 7]) {
      expect(normaliseScopedGrants(raw)).toEqual({});
      expect(scopedCapabilities(raw, { appId: CRM }).size).toBe(0);
    }
  });

  it("drops a scope whose capabilities were all rejected", () => {
    // Otherwise an empty array survives into the panel as a row that says
    // nothing, and into the escalation check as a scope to walk.
    expect(normaliseScopedGrants({ "app:app_crm": ["nope"] })).toEqual({});
  });

  it("de-duplicates within a scope", () => {
    expect(normaliseScopedGrants({ "app:app_crm": ["app.edit", "app.edit"] })).toEqual({
      "app:app_crm": ["app.edit"],
    });
  });

  it("parses and refuses scope keys by shape", () => {
    expect(parseScopeKey("app:abc")).toEqual({ kind: "app", id: "abc" });
    expect(parseScopeKey("type:abc")).toEqual({ kind: "type", id: "abc" });
    expect(parseScopeKey("field:abc")).toBeNull();
    expect(parseScopeKey("abc")).toBeNull();
    expect(parseScopeKey("app:")).toBeNull();
    expect(parseScopeKey(`app:${"x".repeat(200)}`)).toBeNull();
  });

  it("counts a scoped grant as granted, for the escalation check", () => {
    // "Only in the CRM" is still handing out schema.edit; a manager who does
    // not hold it must not be able to hand it out by narrowing the scope.
    expect(allGrantedCapabilities([], grants).sort()).toEqual(["data.delete", "schema.edit"]);
    expect(allGrantedCapabilities(["app.edit"], grants).sort()).toEqual([
      "app.edit",
      "data.delete",
      "schema.edit",
    ]);
    expect(allGrantedCapabilities(["app.edit"], null)).toEqual(["app.edit"]);
  });

  it("never lets a scope reduce what the base role already allows", () => {
    // Scoped grants are additive, like every other grant here. A member keeps
    // data.create in every app whatever any scope says — removal is the type
    // ACL's job, not this one's.
    expect(effectiveCapabilities("member").has("data.create")).toBe(true);
    expect(scopedCapabilities({ "app:app_crm": ["data.edit"] }, { appId: "app_other" }).size).toBe(
      0,
    );
  });
});

/**
 * A capability that no route enforces is a control that lies.
 *
 * The custom-roles UI (M56) renders the catalogue: an admin ticks "Edit
 * automations" for a role and reasonably believes they have granted — or, more
 * importantly, WITHHELD — something. Eleven of the twenty-eight keys turned out
 * to be referenced nowhere outside the catalogue itself, so `workflow.edit` and
 * `dashboard.edit` declared an admin floor that no route applied and any member
 * could edit either.
 *
 * The forgetting is the failure mode, not the design: the M56 P2 sweep moved
 * most routes onto `requireCapability` and simply did not reach these. So the
 * rule is checked by the build rather than by memory, and a new capability has
 * to be either enforced or listed below with the reason it is not.
 */
describe("every declared capability is enforced somewhere", () => {
  /**
   * Declared, deliberately not enforced by a route guard. Each line is a claim
   * that has to stay true, not a place to park an oversight.
   */
  const NOT_ROUTE_GUARDED = new Map<string, string>([
    // Every role floor from `viewer` upwards already includes these two, and
    // grants are additive only — so a guard on a read route could never
    // refuse anybody, and would be a check that always passes pretending to
    // be a control. What actually gates reading is `entryReadAccess`: the
    // type ACL, row-level security and the field scrub. Removal is the type
    // ACL's job, which `capabilities.ts` says in as many words.
    ["data.view", "every role floor holds it; reads are gated by entryReadAccess"],
    ["data.export", "every role floor holds it; the export path applies the same read controls"],
    // Membership IS this capability; a guard would be a tautology.
    ["workspace.view", "implied by requireWorkspaceMember"],
    // The commercial layer owns the routes these gate, and it is not in this
    // repo (COMMERCIAL.md §4). They are declared here so a role can carry them
    // across the boundary.
    ["workspace.billing", "commercial layer (separate repo)"],
    ["workspace.selling", "commercial layer (separate repo)"],
  ]);

  it("names every capability that no route guards", () => {
    const routes = join(import.meta.dirname, "..", "routes");
    const sources = readdirSync(routes)
      .filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"))
      .map((name) => readFileSync(join(routes, name), "utf8"))
      .join("\n");
    // Both spellings count: `requireDataCapability` is the same guard plus
    // the route-config declaration the read-only rule reads.
    const guarded = new Set(
      [...sources.matchAll(/require(?:Data)?Capability\("([a-zA-Z.]+)"\)/g)].map(
        (match) => match[1],
      ),
    );

    const unguarded = CAPABILITIES.map((capability) => capability.key).filter(
      (key) => !guarded.has(key),
    );
    expect(new Set(unguarded)).toEqual(new Set(NOT_ROUTE_GUARDED.keys()));
  });

  it("does not excuse a capability that IS guarded", () => {
    // The other direction: an entry left in the allow-list after the guard
    // landed would quietly stop anybody noticing the next omission.
    const routes = join(import.meta.dirname, "..", "routes");
    const sources = readdirSync(routes)
      .filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"))
      .map((name) => readFileSync(join(routes, name), "utf8"))
      .join("\n");
    for (const key of NOT_ROUTE_GUARDED.keys()) {
      expect(sources).not.toContain(`requireCapability("${key}")`);
      expect(sources).not.toContain(`requireDataCapability("${key}")`);
    }
  });
});
