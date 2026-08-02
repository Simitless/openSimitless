import type { WizardStep } from "@simitless/core";

/** One journal line of a wizard run (legacy workflow_run execOrder). */
export interface WizardExecEntry {
  stepId: string;
  /** Record the step produced or edited (absent for steps without one). */
  entryId?: string;
  doneBy: string;
  doneAt: string;
}

export interface WizardRunState {
  status: string;
  currentStep: number;
  execOrder: WizardExecEntry[];
}

/**
 * Validate and apply one step completion. Pure: returns the next run state
 * or a refusal message — the route does the IO around it.
 *
 * The invariants this protects:
 * - runs only move forward, one step at a time, in declared order;
 * - the reported step must be exactly the current one (a stale client
 *   can't double-complete or skip);
 * - a finished/cancelled run refuses further steps.
 */
export function advanceRun(
  run: WizardRunState,
  steps: WizardStep[],
  stepId: string,
  entryId: string | undefined,
  userId: string,
  now: Date,
): { run: WizardRunState } | { error: string } {
  if (run.status !== "active") return { error: `run is ${run.status}` };
  const step = steps[run.currentStep];
  if (!step) return { error: "run is already past the last step" };
  if (step.id !== stepId)
    return { error: `expected step "${step.id}" (#${run.currentStep + 1}), got "${stepId}"` };
  if ((step.kind === "create" || step.kind === "edit") && !entryId)
    return { error: `step "${step.id}" must report the record it produced` };
  const execOrder = [
    ...run.execOrder,
    {
      stepId,
      ...(entryId ? { entryId } : {}),
      doneBy: userId,
      doneAt: now.toISOString(),
    },
  ];
  const currentStep = run.currentStep + 1;
  const done = currentStep >= steps.length;
  return {
    run: { status: done ? "done" : "active", currentStep, execOrder },
  };
}

/**
 * The record an `edit` step operates on: produced by the earlier step it
 * names, resolved from the run journal.
 */
export function editTargetEntryId(step: WizardStep, execOrder: WizardExecEntry[]): string | null {
  if (step.kind !== "edit" || !step.targetStepId) return null;
  // Last occurrence wins — a resumed/repeated step supersedes older output.
  for (let i = execOrder.length - 1; i >= 0; i--) {
    const line = execOrder[i]!;
    if (line.stepId === step.targetStepId && line.entryId) return line.entryId;
  }
  return null;
}

/**
 * Definition-time validation beyond the zod shape: step ids unique, an edit
 * step's target must be an EARLIER create step of the same type (the record
 * must exist by the time the step runs), a create/edit step must name its
 * table, and a notify step must have somewhere to send.
 */
export function wizardStepErrors(steps: WizardStep[]): string[] {
  const errors: string[] = [];
  const seen = new Map<string, WizardStep>();
  steps.forEach((step, index) => {
    if (seen.has(step.id)) errors.push(`step #${index + 1}: duplicate step id "${step.id}"`);
    if (step.kind === "create" || step.kind === "edit") {
      if (!step.typeId) errors.push(`step #${index + 1}: a ${step.kind} step must name its table`);
    }
    if (step.kind === "edit") {
      if (!step.targetStepId) {
        errors.push(`step #${index + 1}: an edit step must name the step whose record it edits`);
      } else {
        const target = seen.get(step.targetStepId);
        if (!target)
          errors.push(`step #${index + 1}: target "${step.targetStepId}" is not an earlier step`);
        else if (target.typeId !== step.typeId)
          errors.push(`step #${index + 1}: target step creates a different type`);
      }
    }
    if (step.kind === "notify") {
      if (!step.notifyTo) errors.push(`step #${index + 1}: a notify step needs a "to" address`);
      if (!step.notifySubject) errors.push(`step #${index + 1}: a notify step needs a subject`);
    }
    if (step.kind !== "create" && step.silent)
      errors.push(`step #${index + 1}: only create steps can be silent`);
    seen.set(step.id, step);
  });
  return errors;
}

/**
 * A notify step's template source: every field of every record this run has
 * produced so far, merged (later steps win a field-id collision) — the same
 * "last occurrence wins" rule `editTargetEntryId` uses for one step's output.
 */
export function mergeRunData(
  execOrder: WizardExecEntry[],
  entryData: Map<string, Record<string, unknown>>,
): Record<string, unknown> {
  const merged: Record<string, unknown> = {};
  for (const line of execOrder) {
    if (!line.entryId) continue;
    const data = entryData.get(line.entryId);
    if (data) Object.assign(merged, data);
  }
  return merged;
}
