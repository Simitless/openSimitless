import type { WizardStep } from "@simitless/core";
import { describe, expect, it } from "vitest";
import { advanceRun, editTargetEntryId, mergeRunData, wizardStepErrors } from "./wizards";

const T1 = "11111111-1111-1111-1111-111111111111";
const T2 = "22222222-2222-2222-2222-222222222222";

const steps: WizardStep[] = [
  { id: "s1", kind: "create", typeId: T1, fields: [], prefill: {} },
  { id: "s2", kind: "edit", typeId: T1, targetStepId: "s1", fields: [], prefill: {} },
];

const fresh = { status: "active", currentStep: 0, execOrder: [] };
const now = new Date("2026-07-26T10:00:00Z");

describe("advanceRun (M57 wizard run journal)", () => {
  it("moves forward in order and finishes after the last step", () => {
    const first = advanceRun(fresh, steps, "s1", "e-1", "u-1", now);
    if ("error" in first) throw new Error(first.error);
    expect(first.run.currentStep).toBe(1);
    expect(first.run.status).toBe("active");
    expect(first.run.execOrder).toEqual([
      { stepId: "s1", entryId: "e-1", doneBy: "u-1", doneAt: now.toISOString() },
    ]);

    const second = advanceRun(first.run, steps, "s2", "e-1", "u-1", now);
    if ("error" in second) throw new Error(second.error);
    expect(second.run.status).toBe("done");
    expect(second.run.currentStep).toBe(2);
  });

  it("refuses out-of-order, repeated and post-completion steps", () => {
    expect(advanceRun(fresh, steps, "s2", "e-1", "u-1", now)).toHaveProperty("error");
    const done = { status: "done", currentStep: 2, execOrder: [] };
    expect(advanceRun(done, steps, "s1", "e-1", "u-1", now)).toHaveProperty("error");
    const cancelled = { status: "cancelled", currentStep: 1, execOrder: [] };
    expect(advanceRun(cancelled, steps, "s2", "e-1", "u-1", now)).toHaveProperty("error");
  });

  it("requires the produced record id", () => {
    expect(advanceRun(fresh, steps, "s1", undefined, "u-1", now)).toHaveProperty("error");
  });
});

describe("editTargetEntryId", () => {
  it("resolves the target from the journal, last occurrence winning", () => {
    const journal = [
      { stepId: "s1", entryId: "e-old", doneBy: "u", doneAt: "t" },
      { stepId: "s1", entryId: "e-new", doneBy: "u", doneAt: "t" },
    ];
    expect(editTargetEntryId(steps[1]!, journal)).toBe("e-new");
    expect(editTargetEntryId(steps[1]!, [])).toBeNull();
  });
});

describe("wizardStepErrors (definition-time checks)", () => {
  it("accepts a well-formed wizard", () => {
    expect(wizardStepErrors(steps)).toEqual([]);
  });

  it("rejects duplicate ids, forward/missing targets and type mismatches", () => {
    expect(
      wizardStepErrors([
        { id: "a", kind: "create", typeId: T1, fields: [], prefill: {} },
        { id: "a", kind: "create", typeId: T1, fields: [], prefill: {} },
      ]),
    ).toHaveLength(1);
    expect(
      wizardStepErrors([
        { id: "e", kind: "edit", typeId: T1, targetStepId: "later", fields: [], prefill: {} },
      ]),
    ).toHaveLength(1);
    expect(
      wizardStepErrors([
        { id: "c", kind: "create", typeId: T2, fields: [], prefill: {} },
        { id: "e", kind: "edit", typeId: T1, targetStepId: "c", fields: [], prefill: {} },
      ]),
    ).toHaveLength(1);
  });

  it("rejects a create/edit step with no table", () => {
    expect(wizardStepErrors([{ id: "a", kind: "create", fields: [], prefill: {} }])).toHaveLength(
      1,
    );
    expect(
      wizardStepErrors([{ id: "a", kind: "edit", targetStepId: "x", fields: [], prefill: {} }]),
    ).toHaveLength(2); // no table AND target isn't an earlier step
  });

  it("rejects a notify step with no recipient or subject, accepts one with both", () => {
    expect(wizardStepErrors([{ id: "n", kind: "notify", fields: [], prefill: {} }])).toHaveLength(
      2,
    );
    expect(
      wizardStepErrors([
        {
          id: "n",
          kind: "notify",
          notifyTo: "{{email}}",
          notifySubject: "hi",
          fields: [],
          prefill: {},
        },
      ]),
    ).toEqual([]);
  });

  it("rejects silent on anything but a create step", () => {
    expect(
      wizardStepErrors([
        {
          id: "n",
          kind: "notify",
          notifyTo: "a@b.com",
          notifySubject: "hi",
          silent: true,
          fields: [],
          prefill: {},
        },
      ]),
    ).toHaveLength(1);
  });
});

describe("mergeRunData", () => {
  it("merges every produced record's data, later steps winning a collision", () => {
    const execOrder = [
      { stepId: "s1", entryId: "e1", doneBy: "u", doneAt: "t" },
      { stepId: "s2", entryId: "e2", doneBy: "u", doneAt: "t" },
    ];
    const entryData = new Map([
      ["e1", { name: "Ada", status: "new" }],
      ["e2", { status: "reviewed" }],
    ]);
    expect(mergeRunData(execOrder, entryData)).toEqual({ name: "Ada", status: "reviewed" });
  });

  it("skips journal lines with no entryId (notify steps) and unknown entries", () => {
    const execOrder = [
      { stepId: "n1", doneBy: "u", doneAt: "t" },
      { stepId: "s1", entryId: "missing", doneBy: "u", doneAt: "t" },
    ];
    expect(mergeRunData(execOrder, new Map())).toEqual({});
  });
});
