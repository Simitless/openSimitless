import { OBJECT_KIND, PAGE_KIND } from "@simitless/core";
import { describe, expect, it } from "vitest";
import { schemaActionKind } from "./audit";

/**
 * One route creates every kind of `types` row, and the account-activity panel
 * prints the logged kind verbatim. These are the words a reader sees when they
 * ask "was that me?", so they are pinned rather than left to the call site.
 */
describe("schemaActionKind", () => {
  it("names a table a table, in both directions", () => {
    expect(schemaActionKind(OBJECT_KIND, "created")).toBe("table.created");
    expect(schemaActionKind(OBJECT_KIND, "deleted")).toBe("table.deleted");
  });

  it("names an M60 page container a page, not a table", () => {
    // Both hold entries (`isEntryHoldingKind`), but a notebook is not a table
    // to the person who made one, and the log is read by that person.
    expect(schemaActionKind(PAGE_KIND, "created")).toBe("page.created");
    expect(schemaActionKind(PAGE_KIND, "deleted")).toBe("page.deleted");
  });

  it("names everything else a field", () => {
    for (const kind of ["text", "number", "richtext", "relation", "calculation"]) {
      expect(schemaActionKind(kind, "created")).toBe("field.created");
    }
  });

  it("does not invent a kind for an unknown field type", () => {
    // A plugin can register any kind string; an unregistered one still has to
    // log as a field rather than leak the raw kind into the log's vocabulary.
    expect(schemaActionKind("some-future-plugin-kind", "deleted")).toBe("field.deleted");
  });

  it("keeps the dotted noun.verb shape the rest of the log uses", () => {
    for (const kind of [OBJECT_KIND, PAGE_KIND, "text"]) {
      for (const verb of ["created", "deleted"] as const) {
        expect(schemaActionKind(kind, verb)).toMatch(/^[a-z]+\.(created|deleted)$/);
      }
    }
  });
});
