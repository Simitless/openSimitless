import type { StoredData, StoredI18n } from "@simitless/core";
import { describe, expect, it } from "vitest";
import { registry } from "../../plugins";
import type { FieldRow } from "./validate";
import { toWire } from "./wire";

/**
 * M58 P2 — `toWire`'s `lang` option: the wire boundary serves `data` already
 * resolved to a content language. The property worth pinning is the ORDER:
 * resolution runs after the ACL scrub on the same field set, so a
 * translation can never widen what a role reads.
 */

const fields: FieldRow[] = [
  { id: "f-name", kind: "text", name: "Name", config: { i18n: true }, storageKey: "a" },
  {
    id: "f-secret",
    kind: "text",
    name: "Secret",
    config: { i18n: true, acl: { read: "admin" } },
    storageKey: "b",
  },
];

const row = {
  id: "e-1",
  data: { a: "Chair", b: "internal" } as unknown as StoredData,
  i18n: { fr: { a: "Chaise", b: "interne" } } as unknown as StoredI18n,
};

describe("toWire lang resolution", () => {
  it("serves translated values where they exist, defaults elsewhere", () => {
    const wire = toWire(row, { fields, typeId: "t", role: "admin", registry, lang: "fr" });
    expect(wire.data["f-name"]).toMatchObject({ value: "Chaise" });
    expect(wire.data["f-secret"]).toMatchObject({ value: "interne" });
  });

  it("without a lang, nothing changes", () => {
    const wire = toWire(row, { fields, typeId: "t", role: "admin", registry });
    expect(wire.data["f-name"]).toMatchObject({ value: "Chair" });
  });

  it("resolves after the scrub — a hidden field's translation stays hidden", () => {
    const wire = toWire(row, { fields, typeId: "t", role: "viewer", registry, lang: "fr" });
    expect(wire.data["f-name"]).toMatchObject({ value: "Chaise" });
    // Not the default, not the translation: the field is simply absent.
    expect(wire.data["f-secret"]).toBeUndefined();
  });
});
