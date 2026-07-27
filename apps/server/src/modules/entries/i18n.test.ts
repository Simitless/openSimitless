import { describe, expect, it } from "vitest";
import { registry } from "../../plugins";
import {
  contentLangsOf,
  mergeI18nPatch,
  resolveEntryData,
  scrubI18n,
  withTranslationColumns,
  translatableFieldIds,
  translateOptionLabels,
} from "./i18n";
import type { FieldRow } from "./validate";

const fields: FieldRow[] = [
  { id: "f-name", kind: "text", name: "Name", config: { i18n: true } },
  { id: "f-desc", kind: "textblock", name: "Description", config: { i18n: true } },
  { id: "f-price", kind: "number", name: "Price", config: {} },
  { id: "f-secret", kind: "text", name: "Secret", config: { i18n: true, acl: { read: "admin" } } },
];

describe("M58 per-record content i18n", () => {
  it("only fields marked i18n are translatable; app langs come from config", () => {
    expect([...translatableFieldIds(fields)].sort()).toEqual(["f-desc", "f-name", "f-secret"]);
    expect(contentLangsOf({ contentLangs: ["fr", "de"] })).toEqual(["fr", "de"]);
    expect(contentLangsOf({})).toEqual([]);
    expect(contentLangsOf(null)).toEqual([]);
  });

  it("merges a valid patch; null clears; empty languages disappear", () => {
    const first = mergeI18nPatch(
      {},
      { fr: { "f-name": "Chaise", "f-desc": "En bois" } },
      fields,
      registry,
      ["fr"],
    );
    expect(first.errors).toEqual([]);
    expect(first.i18n).toEqual({ fr: { "f-name": "Chaise", "f-desc": "En bois" } });

    const cleared = mergeI18nPatch(
      first.i18n,
      { fr: { "f-name": null, "f-desc": null } },
      fields,
      registry,
      ["fr"],
    );
    expect(cleared.i18n).toEqual({});
  });

  it("refuses undeclared languages, untranslatable fields and invalid values", () => {
    const badLang = mergeI18nPatch({}, { de: { "f-name": "Stuhl" } }, fields, registry, ["fr"]);
    expect(badLang.errors).toHaveLength(1);
    expect(badLang.i18n).toEqual({});

    const notTranslatable = mergeI18nPatch(
      {},
      { fr: { "f-price": 12 } },
      fields,
      registry,
      ["fr"],
    );
    expect(notTranslatable.errors[0]?.message).toContain("not translatable");

    const invalid = mergeI18nPatch({}, { fr: { "f-name": 42 } }, fields, registry, ["fr"]);
    expect(invalid.errors[0]?.message).toContain("fr:");
  });

  it("resolves the requested language with fallback to the default", () => {
    const data = { "f-name": "Chair", "f-desc": "Wooden", "f-price": 12 };
    const i18n = { fr: { "f-name": "Chaise", "f-desc": "" } };
    const fr = resolveEntryData(data, i18n, "fr", fields);
    expect(fr["f-name"]).toBe("Chaise");
    expect(fr["f-desc"], "blank translation falls back to default").toBe("Wooden");
    expect(fr["f-price"], "untranslatable fields untouched").toBe(12);
    expect(resolveEntryData(data, i18n, "de", fields)).toEqual(data);
    expect(resolveEntryData(data, i18n, undefined, fields)).toEqual(data);
  });

  it("scrubs translations of fields the role cannot read", () => {
    const i18n = { fr: { "f-name": "Chaise", "f-secret": "caché" } };
    expect(scrubI18n(i18n, fields, "member")).toEqual({ fr: { "f-name": "Chaise" } });
    expect(scrubI18n(i18n, fields, "admin")).toEqual(i18n);
    expect(scrubI18n({}, fields, "member")).toEqual({});
  });
});

describe("translateOptionLabels (M58 P2)", () => {
  const selectFields: FieldRow[] = [
    {
      id: "f-status",
      kind: "dropdownselect",
      name: "Status",
      config: {
        options: ["open", "closed"],
        optionLabels: { fr: { open: "ouvert", closed: "fermé" } },
      },
    },
    {
      id: "f-cats",
      kind: "categoriestags",
      name: "Categories",
      config: { options: ["tools"], optionLabels: { fr: { tools: "outils" } } },
    },
    { id: "f-plain", kind: "text", name: "Plain", config: {} },
  ];

  it("maps single and array values through the language's labels", () => {
    const out = translateOptionLabels(
      { "f-status": "open", "f-cats": ["tools", "other"], "f-plain": "open" },
      selectFields,
      "fr",
    );
    expect(out["f-status"]).toBe("ouvert");
    expect(out["f-cats"]).toEqual(["outils", "other"]); // unknown items untouched
    expect(out["f-plain"]).toBe("open"); // not a select kind
  });

  it("no lang / no labels / unknown lang → identity (same reference)", () => {
    const data = { "f-status": "open" };
    expect(translateOptionLabels(data, selectFields, undefined)).toBe(data);
    expect(translateOptionLabels(data, selectFields, "de")).toBe(data);
  });
});

describe("withTranslationColumns (M58 P2 exports)", () => {
  const rows = [
    {
      data: { "f-name": "Chair", "f-price": 10 },
      i18n: { fr: { "f-name": "Chaise" }, de: {} },
    },
    { data: { "f-name": "Table" } },
  ];

  it("appends one column per translatable field and language", () => {
    const merged = withTranslationColumns(fields, rows, ["fr", "de"]);
    const names = merged.fields.map((field) => field.name);
    expect(names).toContain("Name (fr)");
    expect(names).toContain("Name (de)");
    expect(names).toContain("Description (fr)");
    expect(names).not.toContain("Price (fr)"); // not translatable
    expect(merged.rows[0]!.data["f-name@fr"]).toBe("Chaise");
    expect(merged.rows[0]!.data["f-name@de"]).toBeUndefined(); // blank falls out
    expect(merged.rows[1]!.data["f-name@fr"]).toBeUndefined();
  });

  it("passes through untouched without langs or translatable fields", () => {
    expect(withTranslationColumns(fields, rows, []).fields).toBe(fields);
    const none: FieldRow[] = [{ id: "x", kind: "text", name: "X", config: {} }];
    expect(withTranslationColumns(none, rows, ["fr"]).fields).toBe(none);
  });
});
