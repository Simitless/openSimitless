import { describe, expect, it } from "vitest";
import webPackage from "../package.json";
import { clientRegistry } from "./plugins";

describe("client plugin registry", () => {
  it("registers all 26 view kinds without duplicates", () => {
    expect(
      clientRegistry
        .listViews()
        .map((view) => view.kind)
        .sort(),
    ).toEqual(
      [
        "agenda",
        "audiolist",
        "bulletlist",
        "calendar",
        "cardgallery",
        "cards",
        "cardssm",
        "checklist",
        "compare",
        "discussion",
        "folder",
        "fullcontent",
        "gallery",
        "gant",
        "indexlist",
        "kanban",
        "kanbanlist",
        "map",
        "matrix",
        "minicardgallery",
        "orderlist",
        "panel",
        "pivot",
        "tableh",
        "tree",
        "videolist",
      ].sort(),
    );
  });

  /**
   * Every field package the web app depends on must actually be REGISTERED,
   * not merely imported: `enrichment` shipped a client half that was imported
   * and then left out of the registration list, so the kind rendered nothing.
   * Deriving the expectation from package.json (rather than from the same
   * array plugins.ts registers) is what makes this catch that class of bug.
   */
  it("registers the client half of every field plugin the app depends on", async () => {
    const packages = Object.keys(webPackage.dependencies).filter((name) =>
      name.startsWith("@simitless/field-"),
    );
    expect(packages.length).toBeGreaterThan(20);
    for (const name of packages) {
      const manifest = (await import(/* @vite-ignore */ `${name}/client`)).default as {
        fieldTypes?: { kind: string }[];
      };
      for (const { kind } of manifest.fieldTypes ?? []) {
        const fieldType = clientRegistry.getFieldType(kind);
        expect(fieldType, `${name} ships "${kind}" but it is not registered`).toBeTruthy();
        expect(fieldType?.Input, kind).toBeTruthy();
        expect(fieldType?.Cell, kind).toBeTruthy();
      }
    }
  });

  it("registers the csv importer", () => {
    expect(clientRegistry.getImporter("csv")).toBeTruthy();
  });

  it("registers the excel importer", () => {
    expect(clientRegistry.getImporter("excel")).toBeTruthy();
  });
});
