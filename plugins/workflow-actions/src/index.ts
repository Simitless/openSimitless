import { definePlugin, type WorkflowActionPlugin } from "@simitless/plugin-sdk";
import { MAX_SERIES, SERIES_STEPS, type SeriesStep, seriesDates, splitExactly } from "./series";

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
    { key: "data", label: "Values", kind: "record", help: "Use {{fieldId}} to copy a value." },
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
    { key: "data", label: "Values", kind: "record", help: "Use {{fieldId}} to copy a value." },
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

const sendEmail: WorkflowActionPlugin = {
  kind: "sendEmail",
  label: "Send an email",
  configFields: [
    {
      key: "to",
      label: "To",
      kind: "template",
      required: true,
      help: "an address, or {{fieldId}} of an email field",
    },
    { key: "subject", label: "Subject", kind: "template", required: true, help: "Subject" },
    {
      key: "body",
      label: "Message",
      kind: "template",
      required: true,
      multiline: true,
      help: "Message — {{fieldId}} writes a field's value",
    },
    { key: "fileFieldId", label: "Attach the files of", kind: "field" },
  ],
  async run(config, context) {
    const text = (key: string) => (typeof config[key] === "string" ? (config[key] as string) : "");
    if (!text("to").trim() || !text("subject").trim() || !text("body").trim())
      return context.warn("sendEmail skipped — it needs an address, a subject and a message");
    const result = await context.sendEmail({
      to: text("to"),
      subject: text("subject"),
      body: text("body"),
      ...(text("fileFieldId") ? { fileFieldIds: [text("fileFieldId")] } : {}),
    });
    if (!result.ok) context.warn(`sendEmail did not send — ${result.error}`);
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

/**
 * B43 — one source record fans out into a dated, exactly-divided schedule:
 * instalments under a loan, depreciation lines, a run of recurring invoices.
 *
 * Everything financial about it lives in `series.ts` (pure, unit-tested):
 * month steps clamp to short months without drifting, and a divided total
 * splits largest-remainder so the lines sum back exactly. This wrapper only
 * reads config, substitutes the per-line tokens, and writes each line
 * through the same guarded pipeline as every other action — which is why a
 * series into a posted group or a closed period is refused line-by-line
 * with the same words an API write would get.
 *
 * A refused line STOPS the series. Skipping it and continuing would leave a
 * schedule with a hole that still looks complete — worse than the half that
 * says where it stopped.
 */
const generateSeries: WorkflowActionPlugin = {
  kind: "generateSeries",
  label: "Generate a series of records",
  configFields: [
    { key: "typeId", label: "Table", kind: "type", required: true },
    {
      key: "count",
      label: "How many",
      kind: "template",
      required: true,
      help: `1 to ${MAX_SERIES}; {{fieldId}} works.`,
    },
    {
      key: "start",
      label: "First date",
      kind: "template",
      help: "YYYY-MM-DD or {{fieldId}} — needed with a date field.",
    },
    { key: "step", label: "Every", kind: "text", help: "day, week, month or year." },
    { key: "dateFieldId", label: "Date field to fill", kind: "field" },
    { key: "amountFieldId", label: "Amount field to fill", kind: "field" },
    {
      key: "total",
      label: "Total to split",
      kind: "template",
      help: "Divided exactly across the lines (largest remainder); {{fieldId}} works.",
    },
    {
      key: "attach",
      label: "Attach to the triggering record",
      kind: "text",
      help: "yes = the lines become its sub-table rows.",
    },
    {
      key: "data",
      label: "Other values",
      kind: "record",
      help: "Use {{fieldId}} to copy a value; {{n}} is the line number, {{seriesDate}} its date.",
    },
  ],
  async run(config, context) {
    const typeId = typeof config.typeId === "string" ? config.typeId : null;
    if (!typeId) return context.warn("generateSeries skipped — no table configured");

    const count = Number.parseInt(context.resolveText(String(config.count ?? "")), 10);
    if (!Number.isInteger(count) || count < 1 || count > MAX_SERIES)
      return context.warn(`generateSeries skipped — count must be 1 to ${MAX_SERIES}`);

    const stepRaw = typeof config.step === "string" ? config.step.trim().toLowerCase() : "";
    // A typo here would generate a plausible-looking schedule on the wrong
    // cadence, so an unknown step refuses instead of defaulting.
    if (stepRaw && !SERIES_STEPS.includes(stepRaw as SeriesStep))
      return context.warn(`generateSeries skipped — unknown step "${stepRaw}"`);
    const step = (stepRaw || "month") as SeriesStep;

    const dateFieldId = typeof config.dateFieldId === "string" ? config.dateFieldId : null;
    let dates: string[] | null = null;
    if (dateFieldId) {
      const start = context.resolveText(String(config.start ?? "")).trim();
      dates = seriesDates(start, step, count);
      if (!dates)
        return context.warn(`generateSeries skipped — "${start}" is not a usable first date`);
    }

    const amountFieldId = typeof config.amountFieldId === "string" ? config.amountFieldId : null;
    const totalRaw = typeof config.total === "string" ? config.total.trim() : "";
    let amounts: string[] | null = null;
    if (totalRaw) {
      if (!amountFieldId)
        return context.warn("generateSeries skipped — a total needs an amount field to land in");
      amounts = splitExactly(context.resolveText(totalRaw), count);
      if (!amounts)
        return context.warn("generateSeries skipped — the total did not resolve to a number");
    }

    const attach =
      typeof config.attach === "string" && config.attach.trim().toLowerCase() === "yes";
    if (attach && !context.entryId)
      return context.warn("generateSeries skipped — nothing to attach to on a scheduled run");

    const template = (config.data ?? {}) as Record<string, unknown>;
    for (let index = 0; index < count; index++) {
      // Per-line tokens first ({{n}}, {{seriesDate}}), because the host's
      // resolve turns any token it does not know into "".
      const withTokens = Object.fromEntries(
        Object.entries(template).map(([key, value]) => [
          key,
          typeof value === "string"
            ? value
                .replaceAll("{{n}}", String(index + 1))
                .replaceAll("{{seriesDate}}", dates?.[index] ?? "")
            : value,
        ]),
      );
      const data = context.resolve(withTokens);
      if (dateFieldId && dates) data[dateFieldId] = dates[index];
      // Numeric kinds store numbers, so the exact decimal string becomes one
      // here — the same handoff as a person typing "33.34" into the form,
      // and at two decimals the digits round-trip unchanged.
      if (amountFieldId && amounts) data[amountFieldId] = Number(amounts[index]);
      const result = await context.createEntry(typeId, data, { attachToTrigger: attach });
      if (!result.ok)
        return context.warn(
          `generateSeries stopped at line ${index + 1} of ${count} — ${result.errors.join("; ")}`,
        );
    }
  },
};

/**
 * Stop the run here.
 *
 * On its own it ends every run at the same point, which is useful only while
 * building one. Its purpose is the pair: a step condition plus this, which is
 * the guard — "stop unless the amount is over a thousand" — and the reason a
 * maker does not have to repeat the same condition on the six steps that
 * follow.
 *
 * It carries no config. The condition is the engine's, on the step, exactly
 * like every other step's — a `stop` with its own private notion of a
 * condition would be a second filter builder to learn, and a second reading of
 * what `gt` means.
 */
const stop: WorkflowActionPlugin = {
  kind: "stop",
  label: "Stop the automation",
  run() {
    return { stop: true };
  },
};

export default definePlugin({
  name: "@simitless/workflow-actions",
  version: "0.1.0",
  workflowActions: [createEntry, updateEntry, sendEmail, webhook, ai, generateSeries, stop],
});
