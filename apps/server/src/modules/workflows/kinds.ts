import { registry } from "../../plugins";

/**
 * Which trigger and action kinds this deployment can actually run (M44 P1).
 *
 * `workflowTriggerSchema`/`workflowActionSchema` used to pin `kind` to an enum
 * of the built-ins, which quietly made the M44 registries unreachable: a
 * deployment that installed a Slack-action package could dispatch it but never
 * *save* a workflow using it, because the request died at the schema. The
 * registry answers the same question better — it rejects the same nonsense, it
 * accepts what the deployment has installed, and it can say what those are,
 * which an enum could only do for the kinds the platform shipped with.
 *
 * Both doors go through here: the workflow routes, and the AI draft route,
 * which would otherwise hand back a workflow the save endpoint then refuses.
 */
export function unsupportedKind(workflow: {
  trigger?: { kind: string; typeId?: string; each?: unknown };
  actions?: { kind: string }[];
}): string | null {
  const listOf = (kinds: string[]) => (kinds.length > 0 ? kinds.join(", ") : "none");
  if (workflow.trigger && !registry.getWorkflowTrigger(workflow.trigger.kind)) {
    const known = registry.listWorkflowTriggers().map((trigger) => trigger.kind);
    return `unknown trigger kind "${workflow.trigger.kind}" — this deployment has: ${listOf(known)}`;
  }
  // B164 — `each` gives a record to a run that has none. A trigger that fires
  // on an event has one already, and two answers to "which record?" is none.
  if (workflow.trigger?.each !== undefined) {
    const { kind, typeId } = workflow.trigger;
    if (registry.getWorkflowTrigger(kind)?.events?.length)
      return `trigger "${kind}" is already about one record — "each" is for a schedule or a manual run`;
    if (!typeId) return '"each" needs the trigger\'s typeId: the table whose records it runs for';
  }
  for (const action of workflow.actions ?? []) {
    if (registry.getWorkflowAction(action.kind)) continue;
    const known = registry.listWorkflowActions().map((plugin) => plugin.kind);
    return `unknown action kind "${action.kind}" — this deployment has: ${listOf(known)}`;
  }
  return null;
}

/** The same lists, for teaching the workflow-draft model what exists here. */
export function workflowVocabulary() {
  const named = (plugin: { kind: string; label: string }) => ({
    kind: plugin.kind,
    label: plugin.label,
  });
  return {
    triggers: registry.listWorkflowTriggers().map(named),
    actions: registry.listWorkflowActions().map(named),
  };
}
