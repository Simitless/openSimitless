import { describe, expect, it } from "vitest";
import { anyIdSchema, entityOf, ID_PREFIXES, idSchema, isId, newId } from "./ids";

describe("typed ids (TypeID: prefix + base32 UUIDv7)", () => {
  it("mints well-formed, unique ids", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 1000; i++) {
      const id = newId("application");
      expect(id).toMatch(/^app_[0-7][0-9a-hjkmnp-tv-z]{25}$/);
      seen.add(id);
    }
    expect(seen.size).toBe(1000);
  });

  it("ids are time-ordered (UUIDv7 property)", () => {
    const earlier = newId("entry", 1_000_000_000_000);
    const later = newId("entry", 2_000_000_000_000);
    expect(earlier < later).toBe(true);
  });

  it("prefixes are unique across the registry", () => {
    const prefixes = Object.values(ID_PREFIXES);
    expect(new Set(prefixes).size).toBe(prefixes.length);
    // Two-segment safety: prefixes never contain the separator.
    for (const prefix of prefixes) expect(prefix).not.toContain("_");
  });

  it("entityOf reads the claim; garbage and legacy uuids claim nothing", () => {
    expect(entityOf(newId("workspace"))).toBe("workspace");
    expect(entityOf("550e8400-e29b-41d4-a716-446655440000")).toBeNull();
    expect(entityOf("app_short")).toBeNull();
    expect(entityOf("nope")).toBeNull();
  });

  it("isId accepts exactly its own entity — no other entity, no bare uuid", () => {
    const appId = newId("application");
    expect(isId("application", appId)).toBe(true);
    expect(isId("type", appId)).toBe(false);
    expect(isId("type", "550e8400-e29b-41d4-a716-446655440000")).toBe(false);
    expect(isId("type", 42)).toBe(false);
  });

  it("idSchema teaches on cross-entity mistakes", () => {
    const result = idSchema("type").safeParse(newId("application"));
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toContain("expected a type id (typ_…)");
    expect(result.error?.issues[0]?.message).toContain("received a application id (app_…)");
    expect(idSchema("type").safeParse(newId("type")).success).toBe(true);
    expect(idSchema("type").safeParse("550e8400-e29b-41d4-a716-446655440000").success).toBe(false);
  });

  it("anyIdSchema accepts every registered kind, nothing else", () => {
    expect(anyIdSchema.safeParse(newId("wizardRun")).success).toBe(true);
    expect(anyIdSchema.safeParse("550e8400-e29b-41d4-a716-446655440000").success).toBe(false);
    expect(anyIdSchema.safeParse("xyz_123").success).toBe(false);
  });
});
