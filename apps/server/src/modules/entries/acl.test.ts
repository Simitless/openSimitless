import { describe, expect, it } from "vitest";
import { roleAtLeast } from "../../auth/roles";
import { canReadField, canWriteField, lockedFieldErrors, scrubEntryData } from "./acl";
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
