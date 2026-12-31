import { definePlugin } from "@simitless/plugin-sdk";
import { describe, expect, it } from "vitest";
import { registry } from "../../plugins";
import { unsupportedKind, workflowVocabulary } from "./kinds";

/**
 * The check that replaced the `kind` enum (M44 P1).
 *
 * The enum rejected everything the platform did not ship with, which included
 * every plugin a deployment installed — so the registries the same milestone
 * added could dispatch a third-party action but never store one. The case that
 * proves the difference is the last one here, and it is the case an end-to-end
 * test cannot reach: it needs a package this repository does not ship.
 */
describe("workflow kinds", () => {
  it("accepts the built-ins", () => {
    expect(
      unsupportedKind({
        trigger: { kind: "entryCreated" },
        actions: [{ kind: "createEntry" }, { kind: "webhook" }],
      }),
    ).toBeNull();
  });

  it("takes a record filter only where a run has no record of its own", () => {
    const each = { match: "all", conditions: [] };
    expect(unsupportedKind({ trigger: { kind: "schedule", typeId: "typ_a", each } })).toBeNull();
    expect(unsupportedKind({ trigger: { kind: "manual", typeId: "typ_a", each } })).toBeNull();
    expect(unsupportedKind({ trigger: { kind: "schedule", each } })).toContain("typeId");
    expect(unsupportedKind({ trigger: { kind: "entryCreated", typeId: "typ_a", each } })).toContain(
      "already about one record",
    );
  });

  it("refuses an unknown trigger, and says what this deployment has", () => {
    const message = unsupportedKind({ trigger: { kind: "whenPigsFly" } });
    expect(message).toContain('unknown trigger kind "whenPigsFly"');
    expect(message).toContain("schedule");
  });

  it("refuses an unknown action, and says what this deployment has", () => {
    const message = unsupportedKind({
      trigger: { kind: "manual" },
      actions: [{ kind: "createEntry" }, { kind: "postToSlack" }],
    });
    expect(message).toContain('unknown action kind "postToSlack"');
    expect(message).toContain("webhook");
  });

  it("has nothing to say about a workflow that names neither", () => {
    // A PATCH that only renames a workflow carries no trigger and no actions.
    expect(unsupportedKind({})).toBeNull();
  });

  it("teaches the draft model the kinds rather than a list frozen at build time", () => {
    const vocabulary = workflowVocabulary();
    expect(vocabulary.triggers.map((trigger) => trigger.kind)).toContain("schedule");
    expect(vocabulary.actions.map((action) => action.kind)).toContain("webhook");
    expect(vocabulary.actions.every((action) => action.label.length > 0)).toBe(true);
  });

  it("accepts a kind an installed package brought — which the enum could not", () => {
    // A self-hoster's addon, registered the way `apps/server/src/plugins.ts`
    // registers the built-ins. Nothing else in the platform changes.
    registry.register(
      definePlugin({
        name: "@acme/slack",
        version: "1.0.0",
        workflowTriggers: [
          { kind: "slackMessage", label: "When Slack says so", events: ["slack"] },
        ],
        workflowActions: [{ kind: "postToSlack", label: "Post to Slack", run: () => {} }],
      }),
    );

    expect(
      unsupportedKind({ trigger: { kind: "slackMessage" }, actions: [{ kind: "postToSlack" }] }),
    ).toBeNull();
    expect(workflowVocabulary().actions.map((action) => action.kind)).toContain("postToSlack");
  });
});
