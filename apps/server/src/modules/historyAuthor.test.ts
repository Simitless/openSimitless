import { newId } from "@simitless/core";
import { describe, expect, it } from "vitest";
import { automationAuthors, historyAuthor } from "./historyAuthor";

const person = newId("user");
const workflow = newId("workflow");

describe("who a history row says made the change", () => {
  it("names a person by their account", () => {
    expect(historyAuthor(person, { [person]: "Ada" }, {})).toEqual({
      kind: "person",
      label: "Ada",
    });
  });

  it("names an automation by its workflow, not as a person", () => {
    expect(historyAuthor(workflow, {}, { [workflow]: "Close stale deals" })).toEqual({
      kind: "automation",
      label: "Close stale deals",
    });
  });

  it("still says it was an automation once the workflow is gone", () => {
    expect(historyAuthor(workflow, {}, {})).toEqual({ kind: "automation", label: "" });
  });

  it("calls a change nobody made the system's, as it did", () => {
    expect(historyAuthor(null, {}, {})).toEqual({ kind: "system", label: "system" });
  });

  it("keeps an unknown account a question mark, as it did", () => {
    expect(historyAuthor(person, {}, {}).label).toBe("?");
  });

  it("looks up each automation once, and no person", () => {
    expect(automationAuthors([workflow, person, null, workflow])).toEqual([workflow]);
  });
});
