import { describe, expect, it } from "vitest";
import { remapIdsInJson } from "./remapIds";

describe("remapIdsInJson", () => {
  it("replaces every occurrence, including inside formulas and configs", () => {
    const idMap = new Map([
      ["a1b2", "11111111-1111-1111-1111-111111111111"],
      ["c3d4", "22222222-2222-2222-2222-222222222222"],
    ]);
    const input = '{"id":"a1b2","config":{"targetTypeId":"c3d4","formula":"{{a1b2}}+1"}}';
    expect(remapIdsInJson(input, idMap)).toBe(
      '{"id":"11111111-1111-1111-1111-111111111111","config":{"targetTypeId":"22222222-2222-2222-2222-222222222222","formula":"{{11111111-1111-1111-1111-111111111111}}+1"}}',
    );
  });

  it("never matches inside its own replacements (short placeholder ids)", () => {
    // "f1" is a hex substring of most UUIDs — sequential replaceAll would
    // corrupt earlier replacements; the single pass must not.
    const idMap = new Map([
      ["t1", "aaaaf1aa-0000-0000-0000-0000000000f1"],
      ["f1", "bbbbbbbb-0000-0000-0000-000000000000"],
    ]);
    const output = remapIdsInJson('{"table":"t1","field":"f1"}', idMap);
    expect(output).toBe(
      '{"table":"aaaaf1aa-0000-0000-0000-0000000000f1","field":"bbbbbbbb-0000-0000-0000-000000000000"}',
    );
  });

  it("prefers the longest id when one is a prefix of another", () => {
    const idMap = new Map([
      ["t1", "11111111-1111-1111-1111-111111111111"],
      ["t12", "22222222-2222-2222-2222-222222222222"],
    ]);
    expect(remapIdsInJson('"t12"', idMap)).toBe('"22222222-2222-2222-2222-222222222222"');
  });

  it("escapes regex metacharacters in ids", () => {
    const idMap = new Map([["a.b(c)", "x"]]);
    expect(remapIdsInJson('["a.b(c)","aXb(c)"]', idMap)).toBe('["x","aXb(c)"]');
  });

  describe("an id somebody invented is a word, and words are left alone (B162)", () => {
    const idMap = new Map([
      ["tr", "typ_1"],
      ["cot", "typ_2"],
      ["name", "typ_3"],
      ["kanban", "per_1"],
    ]);
    const remap = (value: unknown) => JSON.parse(remapIdsInJson(JSON.stringify(value), idMap));

    it("does not reach into JSON's own words, or anybody's text", () => {
      expect(remap({ id: "tr", name: "Nb cotations", config: { required: true } })).toEqual({
        id: "typ_1",
        name: "Nb cotations",
        config: { required: true },
      });
      expect(remap({ config: { welcomeMessage: "Un tri par cot, trois" } })).toEqual({
        config: { welcomeMessage: "Un tri par cot, trois" },
      });
    });

    it("tells an id from a key, a kind or a name spelled the same", () => {
      expect(remap({ id: "name", name: "cot", viewKind: "kanban", config: {} })).toEqual({
        id: "typ_3",
        name: "cot",
        viewKind: "kanban",
        config: {},
      });
      expect(remap({ id: "kanban", config: { options: ["cot", "tr"] } })).toEqual({
        id: "per_1",
        config: { options: ["cot", "tr"] },
      });
    });

    it("still finds every reference: values, lists, keys, tokens and arguments", () => {
      expect(
        remap({
          targetTypeId: "tr",
          columns: ["cot", "tr"],
          widths: { cot: 120 },
          formula: "{{ cot }} + sum(backlinks(\"tr\", 'cot')) - {{cot.x}}",
          title: "Total of {{cot}}, cot by cot",
        }),
      ).toEqual({
        targetTypeId: "typ_1",
        columns: ["typ_2", "typ_1"],
        widths: { typ_2: 120 },
        formula: "{{ typ_2 }} + sum(backlinks(\"typ_1\", 'typ_2')) - {{typ_2.x}}",
        title: "Total of {{typ_2}}, cot by cot",
      });
    });
  });
});
