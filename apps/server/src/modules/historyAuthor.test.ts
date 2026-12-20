import { newId } from "@simitless/core";
import { describe, expect, it } from "vitest";
import {
  automationAuthors,
  connectorAuthors,
  HISTORY_SOURCES,
  historyAuthor,
  isPersonAuthor,
} from "./historyAuthor";

const person = newId("user");
const workflow = newId("workflow");
const connector = newId("connector");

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

  it("names a connector by its source, and still says it was one once it is gone (B154)", () => {
    expect(historyAuthor(connector, {}, {}, { [connector]: "JSON over HTTP" })).toEqual({
      kind: "connector",
      label: "JSON over HTTP",
    });
    expect(historyAuthor(connector, {}, {}, {})).toEqual({ kind: "connector", label: "" });
  });

  it("names a webhook and a public form as kinds of source, never as people", () => {
    expect(historyAuthor(HISTORY_SOURCES.inboundWebhook, {}, {}).kind).toBe("webhook");
    expect(historyAuthor(HISTORY_SOURCES.createLink, {}, {}).kind).toBe("form");
    expect(isPersonAuthor(HISTORY_SOURCES.inboundWebhook)).toBe(false);
    expect(isPersonAuthor(HISTORY_SOURCES.createLink)).toBe(false);
  });

  it("looks up only accounts as people", () => {
    const rows = [person, workflow, connector, HISTORY_SOURCES.createLink, null];
    expect(rows.filter(isPersonAuthor)).toEqual([person]);
    expect(connectorAuthors(rows)).toEqual([connector]);
  });
});
