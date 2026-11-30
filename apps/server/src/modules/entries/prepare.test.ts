import { describe, expect, it } from "vitest";
import { registry } from "../../plugins";
import { pinsOf, prepareEntryData } from "./prepare";
import { readOnlyFieldErrors } from "./acl";
import type { FieldRow } from "./validate";

/**
 * Calculation modes (legacy calc / initcalc / manualcalc) at the prepare
 * layer, against the REAL registry — the same objects production uses. The
 * e2e suite proves the routes; this proves the semantics without a database,
 * so it runs everywhere.
 */

const priceField: FieldRow = { id: "f-price", kind: "number", name: "Price", config: {} };
const calcField = (mode?: string): FieldRow => ({
  id: "f-total",
  kind: "calculation",
  name: "Total",
  config: { formula: "{{f-price}} * 2", ...(mode ? { mode } : {}) },
});

const run = (
  fields: FieldRow[],
  data: Record<string, unknown>,
  options: { isCreate: boolean; phase?: "create" | "write" | "recalculate" },
) => prepareEntryData(fields, data, registry, { ...options, zone: "UTC", workspaceZone: "UTC" });

describe("calculation modes", () => {
  it("auto (default) computes on create, write and recalculate", () => {
    const fields = [priceField, calcField()];
    expect(run(fields, { "f-price": 10 }, { isCreate: true })["f-total"]).toBe(20);
    expect(run(fields, { "f-price": 10, "f-total": 99 }, { isCreate: false })["f-total"]).toBe(20);
    expect(
      run(fields, { "f-price": 10, "f-total": 99 }, { isCreate: false, phase: "recalculate" })[
        "f-total"
      ],
    ).toBe(20);
  });

  it("init computes at creation only; later writes keep the stored value", () => {
    const fields = [priceField, calcField("init")];
    expect(run(fields, { "f-price": 10 }, { isCreate: true })["f-total"]).toBe(20);
    // A hand-corrected 99 survives an ordinary write…
    expect(run(fields, { "f-price": 500, "f-total": 99 }, { isCreate: false })["f-total"]).toBe(99);
    // …and an explicit recalculation (it must not destroy corrections).
    expect(
      run(fields, { "f-price": 500, "f-total": 99 }, { isCreate: false, phase: "recalculate" })[
        "f-total"
      ],
    ).toBe(99);
  });

  it("manual computes only on explicit recalculation", () => {
    const fields = [priceField, calcField("manual")];
    expect(run(fields, { "f-price": 10 }, { isCreate: true })["f-total"]).toBeUndefined();
    expect(run(fields, { "f-price": 10 }, { isCreate: false })["f-total"]).toBeUndefined();
    expect(
      run(fields, { "f-price": 10 }, { isCreate: false, phase: "recalculate" })["f-total"],
    ).toBe(20);
  });
});

describe("read-only fields", () => {
  const fields: FieldRow[] = [
    { id: "f-serial", kind: "text", name: "Serial", config: { readOnly: true } },
    { id: "f-note", kind: "text", name: "Note", config: {} },
  ];

  it("refuses a change, allows an unchanged echo and untouched siblings", () => {
    const previous = { "f-serial": "SN-1", "f-note": "a" };
    expect(readOnlyFieldErrors(fields, previous, { "f-serial": "SN-2" })).toHaveLength(1);
    expect(readOnlyFieldErrors(fields, previous, { "f-serial": "SN-1", "f-note": "b" })).toEqual(
      [],
    );
    expect(readOnlyFieldErrors(fields, previous, { "f-note": "b" })).toEqual([]);
  });

  it("treats setting a previously-empty read-only value as a change", () => {
    // Write-once means once: filled at create or never through the API.
    expect(readOnlyFieldErrors(fields, {}, { "f-serial": "SN-1" })).toHaveLength(1);
  });
});

/**
 * B89 — a default worked out when the record is made. The resolver has its
 * own tests (packages/plugin-sdk); these are that it is *asked*, with the
 * right clock and the right person, and only when it should be.
 */
describe("dynamic defaults", () => {
  const USER = "usr_01m7bhnnnmer79r6m8pt8crgv7";
  const now = new Date("2026-11-16T03:20:45.678Z");
  const received: FieldRow = {
    id: "f-received",
    kind: "date",
    name: "Received",
    config: { defaultValue: "today" },
  };
  const loggedAt: FieldRow = {
    id: "f-logged",
    kind: "datetime",
    name: "Logged at",
    config: { defaultValue: "now" },
  };
  const owner: FieldRow = {
    id: "f-owner",
    kind: "userselect",
    name: "Owner",
    config: { defaultValue: "current" },
  };
  const fields = [received, loggedAt, owner];

  it("fills what a create left out, as values of each field's own kind", () => {
    const made = prepareEntryData(fields, {}, registry, {
      isCreate: true,
      now,
      actorId: USER,
      zone: "UTC",
      workspaceZone: "UTC",
    });
    expect(made).toEqual({
      "f-received": "2026-11-16",
      "f-logged": "2026-11-16T03:20:00.000Z",
      "f-owner": USER,
    });
  });

  it("leaves alone what the create did say", () => {
    const made = prepareEntryData(fields, { "f-received": "2020-02-02" }, registry, {
      isCreate: true,
      now,
      actorId: USER,
      zone: "UTC",
      workspaceZone: "UTC",
    });
    expect(made["f-received"]).toBe("2020-02-02");
  });

  it("does not come back on an edit that clears the field", () => {
    const edited = prepareEntryData(fields, {}, registry, {
      isCreate: false,
      now,
      actorId: USER,
      zone: "UTC",
      workspaceZone: "UTC",
    });
    expect(edited).toEqual({});
  });

  it("leaves a user field empty when nobody is behind the create", () => {
    const made = prepareEntryData([owner], {}, registry, {
      isCreate: true,
      now,
      zone: "UTC",
      workspaceZone: "UTC",
    });
    expect(made).toEqual({});
  });

  it("keeps the word on a kind where it is only a word", () => {
    const note: FieldRow = {
      id: "f-note",
      kind: "text",
      name: "Note",
      config: { defaultValue: "today" },
    };
    expect(
      prepareEntryData([note], {}, registry, {
        isCreate: true,
        now,
        zone: "UTC",
        workspaceZone: "UTC",
      }),
    ).toEqual({
      "f-note": "today",
    });
  });

  // B107 — whose today. Twenty past three in the morning UTC on the 16th is
  // the evening of the 15th in Montréal and the afternoon of the 16th in Tokyo.
  it("reads a date's today in the zone the create names", () => {
    const made = (zone: string) =>
      prepareEntryData([received], {}, registry, {
        isCreate: true,
        now,
        zone,
        workspaceZone: "UTC",
      })["f-received"];
    expect(made("America/Toronto")).toBe("2026-11-15");
    expect(made("Asia/Tokyo")).toBe("2026-11-16");
    expect(made("UTC")).toBe("2026-11-16");
  });

  it("gives a moment the same instant whatever the zone", () => {
    // "Now" is an instant; a zone changes how it is shown and nothing else.
    const made = (zone: string) =>
      prepareEntryData([loggedAt], {}, registry, {
        isCreate: true,
        now,
        zone,
        workspaceZone: "UTC",
      })["f-logged"];
    expect(made("America/Toronto")).toBe(made("Asia/Tokyo"));
    expect(made("UTC")).toBe("2026-11-16T03:20:00.000Z");
  });
});

/**
 * #397 — a computed value reads dates in the workspace's zone, never the
 * writer's. The value is stored, so a formula that answered in the writer's
 * zone would change each time somebody elsewhere saved the record.
 */
describe("the zone a formula is computed in", () => {
  const when: FieldRow = { id: "f-when", kind: "datetime", name: "When", config: {} };
  const dayOf: FieldRow = {
    id: "f-day",
    kind: "calculation",
    name: "Day",
    config: { formula: "day({{f-when}})" },
  };
  /** 19:30 on 4 August in Vancouver; already the 5th in Greenwich and Tokyo. */
  const data = { "f-when": "2026-08-05T02:30:00.000Z" };
  const computed = (zone: string, workspaceZone: string) =>
    prepareEntryData([when, dayOf], data, registry, { isCreate: true, zone, workspaceZone })[
      "f-day"
    ];

  it("is the workspace's", () => {
    expect(computed("UTC", "America/Vancouver")).toBe(4);
    expect(computed("UTC", "UTC")).toBe(5);
  });

  it("is not whoever writes", () => {
    expect(computed("Asia/Tokyo", "America/Vancouver")).toBe(4);
    expect(computed("America/Vancouver", "UTC")).toBe(5);
  });
});

/**
 * #472 — the host passes the pins, so a computed value reads a pinned date &
 * time in its own zone and an unpinned one in the workspace's.
 */
describe("a pinned field in a formula", () => {
  const opens: FieldRow = {
    id: "f-opens",
    kind: "datetime",
    name: "Opens",
    config: { zone: "Europe/Paris" },
  };
  const when: FieldRow = { id: "f-when", kind: "datetime", name: "When", config: {} };
  const calc = (formula: string): FieldRow => ({
    id: "f-calc",
    kind: "calculation",
    name: "Calc",
    config: { formula },
  });
  /** 08:30 on 5 August in Paris; 23:30 on the 4th in Vancouver. */
  const data = { "f-opens": "2026-08-05T06:30:00.000Z", "f-when": "2026-08-05T02:30:00.000Z" };
  const computed = (formula: string) =>
    prepareEntryData([opens, when, calc(formula)], data, registry, {
      isCreate: true,
      zone: "UTC",
      workspaceZone: "America/Vancouver",
    })["f-calc"];

  it("is read in its pin", () => {
    expect(computed("day({{f-opens}})")).toBe(5);
    expect(computed("hour({{f-opens}})")).toBe(8);
  });

  it("leaves an unpinned field in the workspace's zone", () => {
    expect(computed("day({{f-when}})")).toBe(4);
  });

  it("names only date & time fields with a pin the runtime knows", () => {
    const odd: FieldRow = {
      id: "f-odd",
      kind: "datetime",
      name: "Odd",
      config: { zone: "Nope/Nope" },
    };
    const text: FieldRow = { id: "f-t", kind: "text", name: "T", config: { zone: "Europe/Paris" } };
    expect(pinsOf([opens, when, odd, text])).toEqual({ "f-opens": "Europe/Paris" });
  });
});
