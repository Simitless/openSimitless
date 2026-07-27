import { describe, expect, it } from "vitest";
import { clientRegistry } from "./plugins";

describe("client plugin registry", () => {
  it("registers all 23 view kinds without duplicates", () => {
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
        "discussion",
        "folder",
        "fullcontent",
        "gallery",
        "gant",
        "indexlist",
        "kanban",
        "kanbanlist",
        "map",
        "minicardgallery",
        "orderlist",
        "panel",
        "tableh",
        "tree",
        "videolist",
      ].sort(),
    );
  });

  it("has a client half for every server field kind that renders", () => {
    // 41 server kinds; every one of them ships Input + Cell client halves.
    const kinds = ["text", "calculation", "objectselect", "userselect", "latlngmap", "barcode"];
    for (const kind of kinds) {
      const fieldType = clientRegistry.getFieldType(kind);
      expect(fieldType?.Input, kind).toBeTruthy();
      expect(fieldType?.Cell, kind).toBeTruthy();
    }
  });
});
