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
    expect(remapIdsInJson('"a.b(c)" "aXb(c)"', idMap)).toBe('"x" "aXb(c)"');
  });
});
