import { describe, expect, it } from "vitest";
import { registry } from "../../plugins";
import { NO_RULES } from "../entries/constraints";
import type { FieldRow } from "../entries/validate";
import type { StoredData } from "@simitless/core";
import { _internal } from "./sync";
import { patchedRecord, sameStoredData } from "./writeRow";

const { planSyncRows } = _internal;

/** These cases are about mapping and validation, not about table rules. */
const rules = NO_RULES;

/**
 * `syncConnector` needs a database and a plugin's fetch, so it is proven
 * end-to-end (`tests/e2e/specs/connectors.spec.ts`) and, for what it leaves in
 * a record's history, against Postgres (`sync.db.test.ts`), not here. This
 * covers the part that decides WHAT to write — mapping, upsert-by-key,
 * validation — pure enough to run everywhere, including CI's `checks` job,
 * which has no Postgres.
 */

const fields: FieldRow[] = [
  { id: "f-email", kind: "email", name: "Email", config: {} },
  { id: "f-name", kind: "text", name: "Name", config: {} },
];

describe("planSyncRows", () => {
  it("maps source keys to field ids by case-insensitive name", () => {
    const plan = planSyncRows(
      [{ EMAIL: "ada@example.com", name: "Ada" }],
      fields,
      registry,
      null,
      new Map(),
      "UTC",
    );
    expect(plan).toEqual([
      { existingId: null, values: { "f-email": "ada@example.com", "f-name": "Ada" } },
    ]);
  });

  it("skips a row where nothing matched a field, without erroring", () => {
    const plan = planSyncRows([{ unrelated: "x" }], fields, registry, null, new Map(), "UTC");
    expect(plan).toEqual([]);
  });

  it("reads a column one row lacks and another has as blank, and any other as not the source's", () => {
    const plan = planSyncRows(
      [{ email: "ada@example.com" }, { email: "grace@example.com", name: "Grace" }],
      [...fields, { id: "f-note", kind: "text", name: "Note", config: {} }],
      registry,
      "f-email",
      new Map([["ada@example.com", "rec_ada"]]),
      "UTC",
    );
    // Name is emptied; Note, which no row has, is not mentioned.
    expect(plan[0]).toEqual({
      existingId: "rec_ada",
      values: { "f-email": "ada@example.com", "f-name": null },
    });
  });

  it("finds a match written another way", () => {
    const plan = planSyncRows(
      [{ email: "Ada@Example.com" }],
      fields,
      registry,
      "f-email",
      new Map([["ada@example.com", "rec_ada"]]),
      "UTC",
    );
    expect(plan[0]?.existingId).toBe("rec_ada");
  });

  it("a matched value already in existingByMatchValue becomes an update, not an insert", () => {
    const existing = new Map([["ada@example.com", "rec_existing"]]);
    const plan = planSyncRows(
      [
        { email: "ada@example.com", name: "Ada Renamed" },
        { email: "grace@example.com", name: "Grace" },
      ],
      fields,
      registry,
      "f-email",
      existing,
      "UTC",
    );
    expect(plan).toEqual([
      {
        existingId: "rec_existing",
        values: { "f-email": "ada@example.com", "f-name": "Ada Renamed" },
      },
      { existingId: null, values: { "f-email": "grace@example.com", "f-name": "Grace" } },
    ]);
  });

  it("without a match field, every row is an insert even if the map is non-empty", () => {
    const existing = new Map([["ada@example.com", "rec_existing"]]);
    const plan = planSyncRows(
      [{ email: "ada@example.com", name: "Ada" }],
      fields,
      registry,
      null,
      existing,
      "UTC",
    );
    expect(plan[0]?.existingId).toBeNull();
  });

  it("a row that maps something but not the match field itself still inserts", () => {
    const existing = new Map([["ada@example.com", "rec_existing"]]);
    const plan = planSyncRows(
      [{ name: "No email in this row" }],
      fields,
      registry,
      "f-email",
      existing,
      "UTC",
    );
    expect(plan).toEqual([{ existingId: null, values: { "f-name": "No email in this row" } }]);
  });

  it("caps at 2000 rows", () => {
    const many = Array.from({ length: 2500 }, (_, index) => ({ name: `Row ${index}` }));
    const plan = planSyncRows(many, [fields[1]!], registry, null, new Map(), "UTC");
    expect(plan).toHaveLength(2000);
  });
});

describe("patchedRecord", () => {
  const scope = { fields, registry, rules };

  it("keeps what the source did not send", () => {
    expect(
      patchedRecord(scope, { "f-email": "a@b.fr", "f-name": "Ada" }, { "f-name": "Al" }),
    ).toEqual({ data: { "f-email": "a@b.fr", "f-name": "Al" } });
  });

  it("empties a field sent as null", () => {
    expect(
      patchedRecord(scope, { "f-email": "a@b.fr", "f-name": "Ada" }, { "f-name": null }),
    ).toEqual({ data: { "f-email": "a@b.fr" } });
  });

  it("refuses a record its fields refuse", () => {
    expect(patchedRecord(scope, null, { "f-email": "not-an-email" })).toHaveProperty("error");
  });
});

describe("whether a resent record changed anything (B154)", () => {
  const stored = (value: Record<string, unknown>) => value as unknown as StoredData;

  it("is unchanged when the same values come back in another order", () => {
    expect(sameStoredData(stored({ a: "Acme", b: 3 }), stored({ b: 3, a: "Acme" }))).toBe(true);
  });

  it("is changed when one value moved, however deep", () => {
    expect(sameStoredData(stored({ a: { city: "Lyon" } }), stored({ a: { city: "Nantes" } }))).toBe(
      false,
    );
  });

  it("is changed when a value appears or goes", () => {
    expect(sameStoredData(stored({ a: "Acme" }), stored({ a: "Acme", b: null }))).toBe(false);
  });
});
