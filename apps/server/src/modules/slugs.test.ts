import { describe, expect, it } from "vitest";
import { firstFreeSlug, nextPastSlugs, slugBase } from "./slugs";

describe("slugBase", () => {
  it("turns a name into something that fits slugSchema", () => {
    expect(slugBase("Acme Field Services", "workspace")).toBe("acme-field-services");
    expect(slugBase("  Café & Crème!  ", "app")).toBe("cafe-creme");
  });

  it("falls back for a name with no Latin letters or digits, instead of an empty slug", () => {
    expect(slugBase("顧客", "app")).toBe("app");
    expect(slugBase("Проекты", "workspace")).toBe("workspace");
    expect(slugBase("—", "app")).toBe("app");
  });

  it("leaves room under the 64-character ceiling for a number", () => {
    const base = slugBase("x".repeat(200), "app");
    expect(base.length).toBeLessThanOrEqual(56);
    expect(firstFreeSlug(base, new Set([base])).length).toBeLessThanOrEqual(64);
  });

  it("never ends in a dash, even when the cut lands on one", () => {
    expect(slugBase(`${"a".repeat(55)} b`, "app").endsWith("-")).toBe(false);
  });
});

describe("firstFreeSlug", () => {
  it("is the base when nothing has it", () => {
    expect(firstFreeSlug("crm", new Set(["sales"]))).toBe("crm");
  });

  it("numbers from 2, skipping what is taken", () => {
    expect(firstFreeSlug("crm", new Set(["crm"]))).toBe("crm-2");
    expect(firstFreeSlug("crm", new Set(["crm", "crm-2", "crm-3"]))).toBe("crm-4");
  });
});

describe("nextPastSlugs", () => {
  it("keeps the slug being left, and drops one being taken back", () => {
    expect(nextPastSlugs("acme", [], "acme-ltd")).toEqual(["acme"]);
    expect(nextPastSlugs("acme-ltd", ["acme"], "acme")).toEqual(["acme-ltd"]);
  });
});
