import { describe, expect, it } from "vitest";
import {
  definitionWithoutSecrets,
  redactTypeSecrets,
  withFreshTypeSecrets,
  withoutTypeSecrets,
  withSecretsOf,
} from "./typeSecrets";

const hook = { secret: "hook-secret-0123456789abcdef", map: { email: "typ_email" } };
const table = { color: "blue", createLink: "link-secret-0123456789", inboundHook: hook };

describe("withoutTypeSecrets", () => {
  it("drops the create link and the hook's secret, keeping the hook's mapping", () => {
    expect(withoutTypeSecrets(table)).toEqual({
      color: "blue",
      inboundHook: { map: { email: "typ_email" } },
    });
  });

  it("leaves the input alone and tolerates configs that are not objects", () => {
    withoutTypeSecrets(table);
    expect(table.createLink).toBe("link-secret-0123456789");
    expect(hook.secret).toBe("hook-secret-0123456789abcdef");
    expect(withoutTypeSecrets(null)).toEqual({});
    expect(withoutTypeSecrets([1])).toEqual({});
  });
});

describe("redactTypeSecrets", () => {
  it("redacts only the tables the caller may not manage", () => {
    const rows = [
      { id: "typ_a", config: table },
      { id: "typ_b", config: table },
    ];
    const [a, b] = redactTypeSecrets(rows, (typeId) => typeId === "typ_a");
    expect(a?.config).toBe(table);
    expect(JSON.stringify(b)).not.toContain("secret-0123");
  });
});

describe("definitionWithoutSecrets", () => {
  it("strips every table in a bundle that is about to leave the workspace", () => {
    const definition = {
      name: "CRM",
      types: [
        { id: "typ_a", config: table },
        { id: "typ_f", config: { required: true } },
      ],
    };
    const stripped = definitionWithoutSecrets(definition);
    expect(JSON.stringify(stripped)).not.toContain("secret-0123");
    expect(stripped.name).toBe("CRM");
    expect(stripped.types[1]?.config).toEqual({ required: true });
  });
});

describe("withFreshTypeSecrets", () => {
  let minted = 0;
  const mint = (bytes: number) => `fresh-${bytes}-${++minted}`;

  it("replaces a bundle's secrets rather than installing them", () => {
    // A listing published before stripping existed still holds the originals.
    const next = withFreshTypeSecrets(table, mint);
    expect(next.createLink).toMatch(/^fresh-18-/);
    expect((next.inboundHook as { secret: string; map: unknown }).secret).toMatch(/^fresh-24-/);
    expect((next.inboundHook as { map: unknown }).map).toEqual(hook.map);
  });

  it("gives a stripped hook a secret of its own, so the integration works", () => {
    const next = withFreshTypeSecrets(withoutTypeSecrets(table), mint);
    expect(next.createLink).toBeUndefined();
    expect((next.inboundHook as { secret: string }).secret).toMatch(/^fresh-24-/);
  });

  it("mints nothing for a table that had neither", () => {
    expect(withFreshTypeSecrets({ color: "red" }, mint)).toEqual({ color: "red" });
  });
});

describe("withSecretsOf", () => {
  it("keeps the live credentials when a snapshot holds rotated ones", () => {
    const live = {
      createLink: "rotated-link-secret",
      inboundHook: { ...hook, secret: "rotated-hook-secret" },
    };
    const restored = withSecretsOf({ ...table, color: "green" }, live);
    expect(restored.color).toBe("green");
    expect(restored.createLink).toBe("rotated-link-secret");
    expect(restored.inboundHook).toEqual({ map: hook.map, secret: "rotated-hook-secret" });
  });

  it("does not bring back a credential that has since been revoked", () => {
    const restored = withSecretsOf(table, { color: "blue" });
    expect(restored.createLink).toBeUndefined();
    expect(restored.inboundHook).toBeUndefined();
  });

  it("keeps a live hook the snapshot predates", () => {
    const live = { inboundHook: { secret: "live-hook-secret", map: { a: "typ_x" } } };
    expect(withSecretsOf({}, live).inboundHook).toEqual(live.inboundHook);
  });
});
