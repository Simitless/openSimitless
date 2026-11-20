import { describe, expect, it } from "vitest";
import { fieldLayout, formTabs, SPAN_CLASS, tabNamed, tabSlugs } from "./fieldLayout";

describe("fieldLayout", () => {
  it("is half a row unless told otherwise", () => {
    expect(fieldLayout({ kind: "text", config: {} })).toEqual({
      width: "half",
      section: null,
      tab: null,
    });
    expect(fieldLayout({ kind: "number", config: null }).width).toBe("half");
  });

  it("gives prose the whole row by default, and lets a maker take it back", () => {
    expect(fieldLayout({ kind: "textblock", config: {} }).width).toBe("full");
    expect(fieldLayout({ kind: "richtext", config: {} }).width).toBe("full");
    expect(fieldLayout({ kind: "textblock", config: { width: "half" } }).width).toBe("half");
  });

  it("takes the width a maker set", () => {
    expect(fieldLayout({ kind: "text", config: { width: "full" } }).width).toBe("full");
    expect(fieldLayout({ kind: "text", config: { width: "third" } }).width).toBe("third");
  });

  it("ignores a width that is not one of the three", () => {
    // Legacy's 1–12, an import's guess, a typo — all read as "not set".
    for (const width of [6, "12", "wide", "", null]) {
      expect(fieldLayout({ kind: "text", config: { width } }).width).toBe("half");
    }
  });

  it("reads a section heading, and treats blank as none", () => {
    expect(fieldLayout({ kind: "text", config: { section: " Delivery " } }).section).toBe(
      "Delivery",
    );
    expect(fieldLayout({ kind: "text", config: { section: "   " } }).section).toBeNull();
    expect(fieldLayout({ kind: "text", config: { section: 3 } }).section).toBeNull();
  });

  it("has a class for every width, and three thirds or two halves fill the six columns", () => {
    expect(SPAN_CLASS.third).toContain("col-span-2");
    expect(SPAN_CLASS.half).toContain("col-span-3");
    expect(SPAN_CLASS.full).toContain("col-span-6");
  });
});

describe("formTabs", () => {
  const field = (name: string, tab?: string) => ({
    name,
    kind: "text",
    config: tab ? { tab } : {},
  });
  const names = (fields: { name: string }[]) => fields.map((entry) => entry.name);

  it("is all lead and no tabs for a form that has none", () => {
    const { lead, tabs } = formTabs([field("a"), field("b")]);
    expect(names(lead)).toEqual(["a", "b"]);
    expect(tabs).toEqual([]);
  });

  it("keeps what comes before the first tab above the tabs", () => {
    const { lead, tabs } = formTabs([
      field("Name"),
      field("Street", "Address"),
      field("City"),
      field("Bank", "Payment"),
    ]);
    expect(names(lead)).toEqual(["Name"]);
    expect(tabs.map((tab) => [tab.title, names(tab.fields)])).toEqual([
      ["Address", ["Street", "City"]],
      ["Payment", ["Bank"]],
    ]);
  });

  it("can start with a tab, leaving no lead", () => {
    const { lead, tabs } = formTabs([field("a", "First"), field("b")]);
    expect(lead).toEqual([]);
    expect(names(tabs[0]?.fields ?? [])).toEqual(["a", "b"]);
  });
});

describe("a tab's name in an address", () => {
  const tabs = (...titles: string[]) => titles.map((title) => ({ title }));

  it("is the title, lower-cased, with what is not a letter or a digit made a dash", () => {
    expect(tabSlugs(tabs("Address", "Payment & Terms", "  Notes  "))).toEqual([
      "address",
      "payment-terms",
      "notes",
    ]);
  });

  it("keeps letters of any script and folds accents, as a table's address does", () => {
    expect(tabSlugs(tabs("Livraison prévue", "配送", "Адрес"))).toEqual([
      "livraison-prevue",
      "配送",
      "адрес",
    ]);
  });

  it("tells apart two tabs whose names come to the same thing", () => {
    // Both would be "notes": a link to the second must not open the first.
    expect(tabSlugs(tabs("Notes", "Notes!", "notes"))).toEqual(["notes", "notes-2", "notes-3"]);
  });

  it("names a tab by its place when its title has nothing to make a name of", () => {
    expect(tabSlugs(tabs("Address", "…", "🙂"))).toEqual(["address", "tab-2", "tab-3"]);
  });

  it("finds the tab an address names, and opens the first when it names none", () => {
    const slugs = tabSlugs(tabs("Address", "Payment"));
    expect(tabNamed(slugs, "payment")).toBe(1);
    expect(tabNamed(slugs, "Payment")).toBe(1);
    expect(tabNamed(tabSlugs(tabs("Adresse", "Livraison prévue")), "Livraison prévue")).toBe(1);
    expect(tabNamed(slugs, "address")).toBe(0);
    expect(tabNamed(slugs, "shipping")).toBe(0);
    expect(tabNamed(slugs, null)).toBe(0);
    expect(tabNamed([], "payment")).toBe(0);
  });
});
