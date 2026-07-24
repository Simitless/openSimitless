import { describe, expect, it } from "vitest";
import { isSafeSlug } from "./index";

describe("isSafeSlug", () => {
  it("accepts the slugs the ETL emits", () => {
    for (const slug of ["invoices", "crm-contacts", "a", "x1-y2-z3", "a".repeat(60)]) {
      expect(isSafeSlug(slug), slug).toBe(true);
    }
  });

  it("rejects anything that could escape the catalog directory", () => {
    for (const slug of [
      "",
      "a".repeat(61), // too long
      "../secret",
      "..",
      ".",
      "foo/bar",
      "foo\\bar",
      "/etc/passwd",
      "foo.json",
      "foo..bar",
      "foo\0bar",
      "Foo", // uppercase not emitted
      "foo bar",
      "foo%2e%2e",
      "café",
    ]) {
      expect(isSafeSlug(slug), JSON.stringify(slug)).toBe(false);
    }
  });
});
