import { describe, expect, it } from "vitest";
import { roleAtLeast } from "../../auth/roles";
import {
  canReadField,
  canWriteField,
  effectiveReadAcl,
  hiddenFieldIds,
  lockedFieldErrors,
  ownRowsOnly,
  scrubEntryData,
  typeAccessDenied,
} from "./acl";
import type { FieldRow } from "./validate";

function field(id: string, acl?: { read?: string; write?: string }): FieldRow {
  return { id, kind: "text", name: id, config: acl ? { acl } : {} };
}

describe("roleAtLeast", () => {
  it("orders viewer < member < admin < owner", () => {
    expect(roleAtLeast("viewer", "member")).toBe(false);
    expect(roleAtLeast("member", "member")).toBe(true);
    expect(roleAtLeast("admin", "member")).toBe(true);
    expect(roleAtLeast("owner", "admin")).toBe(true);
    expect(roleAtLeast("admin", "owner")).toBe(false);
  });

  it("treats unknown/legacy roles as member", () => {
    expect(roleAtLeast("editor", "member")).toBe(true);
    expect(roleAtLeast(undefined, "admin")).toBe(false);
  });
});

describe("typeAccessDenied (type-level override)", () => {
  it("allows everything when no acl is set", () => {
    expect(typeAccessDenied({}, "viewer", "read")).toBe(false);
    expect(typeAccessDenied({}, "viewer", "write")).toBe(false);
    expect(typeAccessDenied(undefined, "viewer", "write")).toBe(false);
  });

  it("gates read by the read role", () => {
    const config = { acl: { read: "admin" } };
    expect(typeAccessDenied(config, "member", "read")).toBe(true);
    expect(typeAccessDenied(config, "admin", "read")).toBe(false);
    expect(typeAccessDenied(config, "owner", "read")).toBe(false);
  });

  it("write also requires read access", () => {
    const config = { acl: { read: "admin", write: "admin" } };
    expect(typeAccessDenied(config, "member", "write")).toBe(true);
    expect(typeAccessDenied(config, "admin", "write")).toBe(false);
  });

  it("a write role without a read role still lets lower roles read", () => {
    const config = { acl: { write: "admin" } };
    expect(typeAccessDenied(config, "member", "read")).toBe(false);
    expect(typeAccessDenied(config, "member", "write")).toBe(true);
    expect(typeAccessDenied(config, "admin", "write")).toBe(false);
  });
});

describe("ownRowsOnly (row-level security)", () => {
  it("is off when no rowLevel is configured", () => {
    expect(ownRowsOnly({}, "member", "read")).toBe(false);
    expect(ownRowsOnly({}, "viewer", "write")).toBe(false);
  });

  it("restricts members but never admins/owners", () => {
    const config = { rowLevel: { read: true, write: true } };
    expect(ownRowsOnly(config, "member", "read")).toBe(true);
    expect(ownRowsOnly(config, "viewer", "write")).toBe(true);
    expect(ownRowsOnly(config, "admin", "read")).toBe(false);
    expect(ownRowsOnly(config, "owner", "write")).toBe(false);
  });

  it("applies per mode independently", () => {
    const readOnly = { rowLevel: { read: true } };
    expect(ownRowsOnly(readOnly, "member", "read")).toBe(true);
    expect(ownRowsOnly(readOnly, "member", "write")).toBe(false);
  });
});

describe("field ACL", () => {
  const salary = field("salary", { read: "admin", write: "admin" });
  const status = field("status", { write: "admin" });
  const name = field("name");

  it("open fields are readable and writable by members", () => {
    expect(canReadField(name, "member")).toBe(true);
    expect(canWriteField(name, "member")).toBe(true);
  });

  it("write-locked fields stay readable but not writable below the threshold", () => {
    expect(canReadField(status, "member")).toBe(true);
    expect(canWriteField(status, "member")).toBe(false);
    expect(canWriteField(status, "admin")).toBe(true);
  });

  it("read-locked fields are neither readable nor writable below the threshold", () => {
    expect(canReadField(salary, "member")).toBe(false);
    expect(canWriteField(salary, "member")).toBe(false);
    expect(canReadField(salary, "owner")).toBe(true);
  });

  it("scrubEntryData removes hidden values only", () => {
    const data = { salary: 100, status: "ok", name: "Ada" };
    expect(scrubEntryData([salary, status, name], data, "member")).toEqual({
      status: "ok",
      name: "Ada",
    });
    expect(scrubEntryData([salary, status, name], data, "admin")).toEqual(data);
  });

  it("lockedFieldErrors flags changed locked fields, not echoes", () => {
    const fields = [salary, status, name];
    const previous = { salary: 100, status: "ok", name: "Ada" };
    // Echoing the existing value back (bulk update / restore) is fine.
    expect(lockedFieldErrors(fields, previous, { status: "ok", name: "Bob" }, "member")).toEqual(
      [],
    );
    const errors = lockedFieldErrors(fields, previous, { status: "changed" }, "member");
    expect(errors).toHaveLength(1);
    expect(errors[0]?.fieldId).toBe("status");
  });
});

describe("effectiveReadAcl", () => {
  /** A calculation field whose formula reads the given field ids. */
  function calc(id: string, refs: string[], acl?: { read?: string }): FieldRow {
    return {
      id,
      kind: "calculation",
      name: id,
      config: {
        formula: refs.map((ref) => `{{${ref}}}`).join(" + "),
        ...(acl ? { acl } : {}),
      },
    } as FieldRow;
  }

  it("a calculation inherits the strictest ACL of the fields it reads", () => {
    const salary = field("salary", { read: "owner" });
    const price = field("price");
    const echo = calc("echo", ["salary"]);
    const harmless = calc("harmless", ["price"]);

    const effective = effectiveReadAcl([salary, price, echo, harmless]);
    // Arithmetic does not launder a value out of its ACL...
    expect(effective.get("echo")).toBe("owner");
    // ...and a calculation over open columns stays open.
    expect(effective.get("harmless")).toBeUndefined();
  });

  it("inheritance is transitive, so a chain cannot launder it either", () => {
    const salary = field("salary", { read: "owner" });
    const once = calc("once", ["salary"]);
    const twice = calc("twice", ["once"]);
    const thrice = calc("thrice", ["twice"]);

    const effective = effectiveReadAcl([salary, once, twice, thrice]);
    expect(effective.get("thrice")).toBe("owner");
  });

  it("scrubbing hides a laundering calculation from an admin, but not the owner", () => {
    const salary = field("salary", { read: "owner" });
    const echo = calc("echo", ["salary"]);
    const data = { salary: 123456, echo: 123456 };

    expect(scrubEntryData([salary, echo], data, "admin")).toEqual({});
    expect(scrubEntryData([salary, echo], data, "owner")).toEqual(data);
  });

  it("a formula that cannot be parsed restricts nothing, because it evaluates to nothing", () => {
    const salary = field("salary", { read: "owner" });
    const broken = { id: "broken", kind: "calculation", name: "broken", config: { formula: "((" } };
    const effective = effectiveReadAcl([salary, broken as FieldRow]);
    expect(effective.get("broken")).toBeUndefined();
  });

  /**
   * The same set the scrub uses, exposed for the callers that cannot scrub.
   * A query NAMING a hidden field has nothing to remove afterwards — the
   * minimum of a column is a stored value and a group key is the value — so
   * those callers refuse instead, and they have to refuse on exactly the set
   * the scrub would have emptied, laundering calculations included.
   */
  it("hiddenFieldIds names what the scrub would remove, inheritance included", () => {
    const salary = field("salary", { read: "owner" });
    const price = field("price");
    const echo = calc("echo", ["salary"]);
    const fields = [salary, price, echo];

    expect(hiddenFieldIds(fields, "admin")).toEqual(new Set(["salary", "echo"]));
    expect(hiddenFieldIds(fields, "owner")).toEqual(new Set());
    // And it agrees with the scrub, which is the point of having one of them.
    const data = { salary: 1, price: 2, echo: 1 };
    expect(scrubEntryData(fields, data, "admin")).toEqual({ price: 2 });
  });
});
