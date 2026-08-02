import { definePlugin, type WorkflowActionPlugin } from "@simitless/plugin-sdk";

/**
 * The four actions the workflow engine has always had, as plugins (M44 P1).
 *
 * They were a `switch` inside the engine with the whole server in scope. Moving
 * them here is what makes an action an extension point rather than a case
 * label: a Slack post, a connector sync or an email send is now the same kind
 * of thing the platform itself ships, written against the same contract, and
 * the visual editor (M45) can render any of them from `configFields`.
 *
 * Nothing here touches a database, a network socket or an AI provider directly.
 * Everything goes through the capabilities on `WorkflowActionContext`, each of
 * which carries a check the built-ins used to perform inline — the write
 * pipeline, the SSRF guard, the AI budget. That is the difference between an
 * extension point and a hole.
 */

const createEntry: WorkflowActionPlugin = {
  kind: "createEntry",
  label: "Create a record",
  configFields: [
    { key: "typeId", label: "Table", kind: "type", required: true },
    { key: "data", label: "Values", kind: "template", help: "Use {{fieldId}} to copy a value." },
  ],
  async run(config, context) {
    const typeId = typeof config.typeId === "string" ? config.typeId : null;
    if (!typeId) return context.warn("createEntry skipped — no table configured");
    const result = await context.createEntry(
      typeId,
      context.resolve((config.data ?? {}) as Record<string, unknown>),
    );
    if (!result.ok) context.warn(`createEntry skipped — invalid data: ${result.errors.join("; ")}`);
  },
};

const updateEntry: WorkflowActionPlugin = {
  kind: "updateEntry",
  label: "Update the triggering record",
  configFields: [
    { key: "data", label: "Values", kind: "template", help: "Use {{fieldId}} to copy a value." },
  ],
  async run(config, context) {
    if (!context.entryId) return;
    const result = await context.updateEntry(
      context.resolve((config.data ?? {}) as Record<string, unknown>),
    );
    if (!result.ok) context.warn(`updateEntry skipped — invalid data: ${result.errors.join("; ")}`);
  },
};

const webhook: WorkflowActionPlugin = {
  kind: "webhook",
  label: "Call a webhook",
  configFields: [{ key: "url", label: "URL", kind: "url", required: true }],
  async run(config, context) {
    const url = typeof config.url === "string" ? config.url : null;
    // The host still refuses anything the SSRF guard dislikes; this only keeps
    // an obviously unusable value from reaching it.
    if (!url || !/^https?:\/\//.test(url)) return;
    await context.postWebhook(url, {
      workspaceId: context.workspaceId,
      appId: context.appId,
      typeId: context.typeId,
      entryId: context.entryId,
      data: context.data,
    });
  },
};

const ai: WorkflowActionPlugin = {
  kind: "ai",
  label: "Ask the AI about this record",
  configFields: [
    { key: "prompt", label: "Prompt", kind: "template", required: true },
    { key: "targetFieldId", label: "Write the answer to", kind: "field", required: true },
  ],
  async run(config, context) {
    if (!context.entryId) return;
    const prompt = typeof config.prompt === "string" ? config.prompt : null;
    const targetFieldId = typeof config.targetFieldId === "string" ? config.targetFieldId : null;
    if (!prompt || !targetFieldId) return;

    const answer = await context.ai(context.resolveText(prompt));
    if (answer === null) return; // the host already said why

    // The answer is written through `updateEntry`, so it meets the same
    // validation every other write does. Record content reaches the prompt, so
    // an attacker who can type into a field can steer the answer — it must not
    // land unchecked. (R2 red-team finding, kept.)
    const result = await context.updateEntry({ [targetFieldId]: answer.trim() });
    if (!result.ok)
      context.warn(`AI answer rejected by field validation — ${result.errors.join("; ")}`);
  },
};

export default definePlugin({
  name: "@simitless/workflow-actions",
  version: "0.1.0",
  workflowActions: [createEntry, updateEntry, webhook, ai],
});
