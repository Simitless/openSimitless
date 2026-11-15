import { describe, expect, it } from "vitest";
import { clearListAddress, readListAddress, writeListAddress } from "./listAddress";

const FIELDS = [
  { id: "typ_name", name: "Name" },
  { id: "typ_due", name: "Due date" },
  { id: "typ_status", name: "Status" },
];
const PLAIN = { sort: [], group: "", size: undefined };
const untouched = { q: "", sort: [], group: "", page: 1, size: undefined };

describe("writeListAddress", () => {
  it("leaves an untouched list's address untouched", () => {
    expect(writeListAddress("", untouched, PLAIN, FIELDS)).toBe("");
    expect(writeListAddress("?ppv=psp_1", untouched, PLAIN, FIELDS)).toBe("?ppv=psp_1");
  });

  it("writes fields by name, descending with a minus, in priority order", () => {
    const search = writeListAddress(
      "",
      {
        q: "harbour",
        sort: [
          { fieldId: "typ_due", dir: -1 },
          { fieldId: "typ_name", dir: 1 },
        ],
        group: "typ_status",
        page: 3,
        size: 100,
      },
      PLAIN,
      FIELDS,
    );
    expect(decodeURIComponent(search)).toBe(
      "?q=harbour&sort=-due-date,name&group=status&page=3&size=100",
    );
  });

  it("keeps parameters that are not the list's", () => {
    const search = writeListAddress(
      "?ppv=psp_1&edit=schema",
      { ...untouched, q: "x" },
      PLAIN,
      FIELDS,
    );
    expect(search).toBe("?ppv=psp_1&edit=schema&q=x");
  });

  it("says nothing about what the perspective already says", () => {
    const baseline = {
      sort: [{ fieldId: "typ_due", dir: -1 as const }],
      group: "typ_status",
      size: 25,
    };
    const state = { ...untouched, sort: baseline.sort, group: "typ_status", size: 25 };
    expect(writeListAddress("", state, baseline, FIELDS)).toBe("");
  });

  it("can say 'no sort' and 'no grouping' over a perspective that has them", () => {
    const baseline = {
      sort: [{ fieldId: "typ_due", dir: -1 as const }],
      group: "typ_status",
      size: 25,
    };
    expect(writeListAddress("", untouched, baseline, FIELDS)).toBe("?sort=&group=");
  });
});

describe("readListAddress", () => {
  it("round-trips what was written", () => {
    const state = {
      q: "harbour",
      sort: [
        { fieldId: "typ_due", dir: -1 as const },
        { fieldId: "typ_name", dir: 1 as const },
      ],
      group: "typ_status",
      page: 3,
      size: 100,
    };
    expect(readListAddress(writeListAddress("", state, PLAIN, FIELDS), FIELDS)).toEqual(state);
  });

  it("says nothing for a parameter that is absent, and something for one that is empty", () => {
    expect(readListAddress("?ppv=psp_1", FIELDS)).toEqual({});
    expect(readListAddress("?sort=&group=", FIELDS)).toEqual({ sort: [], group: "" });
  });

  it("accepts a field by id as well as by name", () => {
    expect(readListAddress("?sort=-typ_due&group=typ_status", FIELDS)).toEqual({
      sort: [{ fieldId: "typ_due", dir: -1 }],
      group: "typ_status",
    });
  });

  it("drops a field that no longer exists rather than guessing", () => {
    expect(readListAddress("?sort=renamed-away,name&group=gone", FIELDS)).toEqual({
      sort: [{ fieldId: "typ_name", dir: 1 }],
      group: "",
    });
  });

  it("ignores a page or size that is not a positive whole number", () => {
    expect(readListAddress("?page=0&size=-5", FIELDS)).toEqual({});
    expect(readListAddress("?page=abc&size=1e9", FIELDS)).toEqual({});
    expect(readListAddress("?page=2&size=25", FIELDS)).toEqual({ page: 2, size: 25 });
  });
});

describe("clearListAddress", () => {
  it("removes the list's parameters and nothing else", () => {
    expect(clearListAddress("?ppv=psp_1&q=x&sort=name&page=2")).toBe("?ppv=psp_1");
    expect(clearListAddress("?q=x")).toBe("");
  });
});
