import { describe, expect, it } from "vitest";
import { definePlugin, invalid, PluginRegistry, valid } from "./index.js";

const makePlugin = (kind: string) =>
  definePlugin({
    name: `test/${kind}`,
    version: "0.0.0",
    fieldTypes: [
      {
        kind,
        name: kind,
        operators: ["eq"],
        validate: (value) => (typeof value === "string" ? valid : invalid("nope")),
      },
    ],
  });

describe("PluginRegistry", () => {
  it("registers and resolves field types", () => {
    const registry = new PluginRegistry();
    registry.register(makePlugin("a"));
    expect(registry.getFieldType("a")?.name).toBe("a");
    expect(registry.listFieldTypes()).toHaveLength(1);
    expect(registry.listPlugins()).toHaveLength(1);
  });

  it("rejects duplicate kinds across plugins", () => {
    const registry = new PluginRegistry();
    registry.register(makePlugin("dup"));
    expect(() => registry.register(makePlugin("dup"))).toThrow(/already registered/);
  });
});
