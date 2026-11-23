import { describe, expect, it } from "vitest";
import { registry } from "../../plugins";
import type { StoredI18n } from "@simitless/core";
import { normalizeImportedData, normalizeStoredRow } from "./importValues";
import { asStored } from "./storageEncoding";
import type { FieldRow } from "./validate";

/**
 * Against the REAL registry, like `prepare.test.ts`: the property under test
 * is that bulk values meet the same plugin hooks a single write does, so a
 * stub registry would prove only that the stub was called.
 */

const field = (id: string, kind: string, config: Record<string, unknown> = {}): FieldRow => ({
  id,
  kind,
  name: id,
  config,
});

const FIELDS = [
  field("f-body", "richtext"),
  field("f-site", "url"),
  field("f-doc", "file"),
  field("f-score", "slider", { min: 0, max: 10 }),
  field("f-name", "text"),
];

describe("an import from outside (drop)", () => {
  it("sanitises rich text exactly as a write would", () => {
    const { data, dropped } = normalizeImportedData(
      FIELDS,
      { "f-body": `<p>hi</p><img src=x onerror="alert(1)"><script>alert(2)</script>` },
      registry,
      "drop",
      "UTC",
    );
    expect(data["f-body"]).toBe("<p>hi</p>");
    expect(dropped).toEqual([]);
  });

  it("drops a javascript: URL in a url field or a file value, and says so", () => {
    const { data, dropped } = normalizeImportedData(
      FIELDS,
      {
        "f-site": "javascript:alert(1)",
        "f-doc": { url: "javascript:alert(1)", name: "x", size: 1, mime: "" },
        "f-name": "kept",
      },
      registry,
      "drop",
      "UTC",
    );
    expect(data).toEqual({ "f-name": "kept" });
    expect(dropped.map((value) => value.fieldId).sort()).toEqual(["f-doc", "f-site"]);
  });

  it("drops a key no field declares, including one named __proto__", () => {
    const payload = JSON.parse('{"__proto__": {"polluted": true}, "f-other": "x"}') as Record<
      string,
      unknown
    >;
    const { data, dropped } = normalizeImportedData(FIELDS, payload, registry, "drop", "UTC");
    expect(Object.keys(data)).toEqual([]);
    expect(dropped).toHaveLength(2);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("treats null as empty, not as a refusal", () => {
    const { data, dropped } = normalizeImportedData(
      FIELDS,
      { "f-name": null, "f-body": undefined },
      registry,
      "drop",
      "UTC",
    );
    expect(Object.keys(data)).toEqual([]);
    expect(dropped).toEqual([]);
  });
});

describe("a restore of our own snapshot (keep)", () => {
  it("still sanitises rich text", () => {
    const { data } = normalizeImportedData(
      FIELDS,
      { "f-body": `<p onclick="x()">a</p><script>1</script>` },
      registry,
      "keep",
      "UTC",
    );
    expect(data["f-body"]).toBe("<p>a</p>");
  });

  it("keeps a value that no longer validates, and a key no field declares", () => {
    // Accepted once, by this platform; a restore is the wrong moment to lose it.
    const { data, dropped } = normalizeImportedData(
      FIELDS,
      { "f-body": "x".repeat(200_001), orphan: "from a deleted field" },
      registry,
      "keep",
      "UTC",
    );
    expect((data["f-body"] as string).length).toBe(200_001);
    expect(data.orphan).toBe("from a deleted field");
    expect(dropped).toEqual([]);
  });
});

describe("a restored row", () => {
  it("is vetted under its storage keys, translations included", () => {
    const keyed: FieldRow[] = [
      { ...field("f-body", "richtext"), storageKey: "a" },
      { ...field("f-name", "text"), storageKey: "b" },
    ];
    const row = normalizeStoredRow(
      keyed,
      {
        data: asStored({ a: "<p>ok</p><img src=x onerror=1>", b: "name", z: "orphan" }),
        i18n: { de: { a: "<p>gut</p><script>1</script>" } } as unknown as StoredI18n,
      },
      registry,
      "UTC",
    );
    expect(row.data).toEqual({ a: "<p>ok</p>", b: "name", z: "orphan" });
    expect(row.i18n).toEqual({ de: { a: "<p>gut</p>" } });
  });

  it("copes with a row that has no translations", () => {
    const keyed: FieldRow[] = [{ ...field("f-name", "text"), storageKey: "a" }];
    const row = normalizeStoredRow(
      keyed,
      { data: asStored({ a: "x" }), i18n: null },
      registry,
      "UTC",
    );
    expect(row.i18n).toEqual({});
  });
});
