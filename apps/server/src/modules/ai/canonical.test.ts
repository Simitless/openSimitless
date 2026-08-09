import { describe, expect, it } from "vitest";
import { canonicalDefinition, definitionHash, normaliseName, tableContext } from "./canonical";

/**
 * The corpus M37 needs is *structure*, and structure is exactly what an app
 * definition hides behind ids, insertion order and however somebody typed a
 * name. Every case below is a way two identical schemas could look different
 * to a model — or, worse, a way real content could leak into a corpus that
 * promises to hold none.
 */

const app = (types: unknown[]) => ({ name: "Invoicing", labels: [], types });

const field = (
  id: string,
  parentId: string | null,
  kind: string,
  name: string,
  config: Record<string, unknown> = {},
) => ({ id, parentId, kind, name, config, sortOrder: 0 });

describe("normalising a name", () => {
  it("folds case, accents and whitespace", () => {
    expect(normaliseName("Résumé  Final")).toBe("resume final");
    expect(normaliseName("  FACTURES ")).toBe("factures");
  });

  it("does NOT stem or singularise", () => {
    // A deliberate departure from the roadmap sketch. "Invoices" → "invoice"
    // needs per-language rules and this platform runs in twelve locales; a
    // crude English plural-strip would be wrong for most of the corpus and
    // irreversibly so. Stemming is revisable at training time; discarding the
    // original token is not.
    expect(normaliseName("Invoices")).toBe("invoices");
    expect(normaliseName("Factures")).toBe("factures");
  });

  it("survives anything that is not a string", () => {
    expect(normaliseName(undefined)).toBe("");
    expect(normaliseName(42)).toBe("");
  });
});

describe("canonicalising a definition", () => {
  it("gives two structurally identical apps the same hash", () => {
    // Different ids, different order, different case — the three ways the
    // same schema arrives looking like two.
    const first = app([
      field("typ_a", null, "object", "Clients"),
      field("fld_1", "typ_a", "text", "Name"),
      field("fld_2", "typ_a", "email", "Email"),
    ]);
    const second = app([
      field("fld_9", "typ_z", "email", "email"),
      field("typ_z", null, "object", "clients"),
      field("fld_8", "typ_z", "text", "NAME"),
    ]);
    expect(definitionHash(first)).toBe(definitionHash(second));
  });

  it("gives structurally different apps different hashes", () => {
    const withEmail = app([
      field("typ_a", null, "object", "Clients"),
      field("fld_1", "typ_a", "email", "Email"),
    ]);
    const withText = app([
      field("typ_a", null, "object", "Clients"),
      field("fld_1", "typ_a", "text", "Email"),
    ]);
    // The kind is the signal the whole corpus exists to learn. If a field
    // kind did not change the hash, the fingerprint would be measuring names.
    expect(definitionHash(withEmail)).not.toBe(definitionHash(withText));
  });

  it("keeps the parent relationship across the reordering", () => {
    const canonical = canonicalDefinition(
      app([field("fld_1", "typ_a", "text", "Name"), field("typ_a", null, "object", "Clients")]),
    );
    const table = canonical.types.findIndex((type) => type.kind === "object");
    const text = canonical.types.find((type) => type.kind === "text");
    // Sorting by kind moves both; the reference has to follow, or the corpus
    // records fields belonging to whichever table happened to sort first.
    expect(text?.parent).toBe(table);
    expect(canonical.types[table]?.parent).toBeNull();
  });

  it("strips ids entirely", () => {
    const serialised = JSON.stringify(
      canonicalDefinition(app([field("typ_01jabcdef", null, "object", "Clients")])),
    );
    // Otherwise a model learns that one workspace's identifiers predict that
    // same workspace's identifiers, which is both useless and identifying.
    expect(serialised).not.toContain("typ_01jabcdef");
  });

  it("keeps config KEYS and drops their values", () => {
    // The line the privacy promise rests on. "This field was configured with
    // options" is structure; *which* options is content somebody typed, and a
    // default value or a filter can quote a real customer.
    const canonical = canonicalDefinition(
      app([
        field("fld_1", "typ_a", "select", "Stage", {
          options: ["Acme Corp confidential", "Beta"],
          required: true,
        }),
      ]),
    );
    const serialised = JSON.stringify(canonical);
    expect(canonical.types[0]?.configKeys).toEqual(["options", "required"]);
    expect(serialised).not.toContain("Acme Corp confidential");
  });

  it("does not fall over on a definition that is barely one", () => {
    expect(() => definitionHash({})).not.toThrow();
    expect(() => definitionHash({ types: "not an array" })).not.toThrow();
    expect(canonicalDefinition({}).types).toEqual([]);
  });
});

describe("one table's context", () => {
  it("is the table name and its field kinds, de-duplicated and sorted", () => {
    const context = tableContext(
      app([
        field("typ_a", null, "object", "Clients"),
        field("fld_1", "typ_a", "text", "Name"),
        field("fld_2", "typ_a", "text", "Surname"),
        field("fld_3", "typ_a", "email", "Email"),
        field("typ_b", null, "object", "Invoices"),
        field("fld_4", "typ_b", "money", "Total"),
      ]),
      "typ_a",
    );
    // Another table's fields must not leak in: the question the model answers
    // is "what comes next in *this* table".
    expect(context).toEqual({ table: "clients", kinds: ["email", "text"] });
  });

  it("is null for a table that is not there", () => {
    expect(tableContext(app([]), "typ_missing")).toBeNull();
  });
});
