import type { EntryFilter } from "@simitless/core";
import { getTemplateDefinition, listTemplates } from "@simitless/templates";
import { describe, expect, it } from "vitest";
import { registry } from "../plugins";
import {
  type AppDefinition,
  collectDefinitionIdMap,
  definitionGraphError,
  definitionSchema,
  remapDefinition,
} from "./appBundle";
import { translateFilters } from "./entries/filters";
import { normalizeImportedData } from "./entries/importValues";
import { resolveSampleValue } from "./sampleRecords";

const at = { now: new Date("2027-03-01T02:00:00Z"), zone: "America/Toronto", userId: "usr_1" };
const resolve = (value: unknown) => resolveSampleValue(value, at);

describe("a date in an example record", () => {
  it("is counted from the day of whoever makes the app", () => {
    // Two in the morning in Greenwich is still February in Toronto.
    expect(resolve("@today")).toBe("2027-02-28");
    expect(resolve("@today+1")).toBe("2027-03-01");
    expect(resolve("@today-28T09:30")).toBe("2027-01-31T09:30");
    expect(resolve("@month")).toBe("2027-02");
    expect(resolve("@month-2")).toBe("2026-12");
  });

  it("is found inside a value, and only when it is the whole of it", () => {
    expect(resolve({ start: "@month", who: ["@me", "x"], n: 3 })).toEqual({
      start: "2027-02",
      who: ["usr_1", "x"],
      n: 3,
    });
    expect(resolve("see @today")).toBe("see @today");
    expect(resolve("@someone")).toBe("@someone");
  });
});

describe("records in a definition", () => {
  const definition = (entries: unknown[]): AppDefinition =>
    definitionSchema.parse({
      version: 1,
      name: "x",
      types: [
        { id: "a", parentId: null, kind: "object", name: "A" },
        { id: "b", parentId: "a", kind: "object", name: "B" },
        { id: "a1", parentId: "a", kind: "text", name: "Name" },
      ],
      entries,
    });
  const refusal = (...entries: unknown[]) => definitionGraphError(definition(entries), registry);

  it("have to belong somewhere", () => {
    expect(refusal({ id: "r", typeId: "a", data: {} })).toBeNull();
    expect(
      refusal(
        { id: "r", typeId: "a", data: {} },
        { id: "s", typeId: "b", parentId: "r", data: {} },
      ),
    ).toBeNull();
    expect(refusal({ id: "r", typeId: "a1", data: {} })).toMatch(/no table/);
    expect(refusal({ id: "s", typeId: "b", data: {} })).toMatch(/right table/);
    expect(
      refusal(
        { id: "r", typeId: "a", data: {} },
        { id: "s", typeId: "a", parentId: "r", data: {} },
      ),
    ).toMatch(/right table/);
    expect(refusal({ id: "r", typeId: "a", data: {} }, { id: "r", typeId: "a", data: {} })).toMatch(
      /same id/,
    );
  });

  it("are absent from a definition that has none", () => {
    expect("entries" in definitionSchema.parse({ version: 1, name: "x", types: [] })).toBe(false);
  });
});

const fieldsIn = (definition: AppDefinition, typeId: string) =>
  definition.types
    .filter((node) => node.parentId === typeId)
    .map((node) => ({ ...node, storageKey: "a" }));

describe("the catalogue", () => {
  it.each(listTemplates().map((template) => [template.slug, template] as const))(
    "%s can be made into an app, with all it holds",
    (slug, summary) => {
      const parsed = definitionSchema.parse(getTemplateDefinition(slug));
      expect(definitionGraphError(parsed, registry)).toBeNull();
      const tables = parsed.types.filter((node) => node.kind === "object").length;
      expect({ tables, fields: parsed.types.length - tables }).toEqual({
        tables: summary.tables,
        fields: summary.fields,
      });
      // A filter the server refuses leaves a view that never fills.
      const filtered = [
        ...parsed.perspectives.map((view) => ({ typeId: view.typeId, config: view.config })),
        ...parsed.dashboards.flatMap((board) => board.widgets as Record<string, unknown>[]),
      ] as { typeId: string; config?: { filters?: EntryFilter[] } }[];
      for (const { typeId, config } of filtered)
        expect(
          translateFilters(fieldsIn(parsed, typeId), config?.filters ?? [], registry, "UTC").errors,
        ).toEqual([]);

      const entries = parsed.entries ?? [];
      expect(entries.length).toBe(summary.records ?? 0);
      if (entries.length === 0) return;

      // After the ids have been given out, as an installation reads it: what a
      // field refuses would be left out of somebody's app without a word.
      const remapped = remapDefinition(parsed, collectDefinitionIdMap(parsed));
      const typeOf = new Map(remapped.entries?.map((entry) => [entry.id, entry.typeId]));
      const user = "usr_01h455vb4pex5vsknk084sn02q";
      for (const entry of remapped.entries ?? []) {
        const own = fieldsIn(remapped, entry.typeId);
        const data = resolveSampleValue(entry.data, { ...at, userId: user });
        expect(
          normalizeImportedData(own, data as Record<string, unknown>, registry, "drop", "UTC")
            .dropped,
        ).toEqual([]);
        for (const field of own) {
          const target = field.config.targetTypeId;
          for (const id of [entry.data[field.id] ?? []].flat())
            if (target) expect(typeOf.get(String(id)), `${field.name}: ${id}`).toBe(target);
        }
      }
    },
  );
});
