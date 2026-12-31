import type { ActionWriteResult, WorkflowActionContext } from "@simitless/plugin-sdk";
import { describe, expect, it } from "vitest";
import plugin from "./index";

/**
 * These are the first unit tests the workflow actions have ever had, and that
 * is the point of the refactor rather than a bonus.
 *
 * As a `switch` inside the engine they needed a database, a registry, an event
 * bus, an AI provider and a network to run at all, so nothing tested them —
 * `engine.test.ts` covers template resolution and the SSRF guard *around* them.
 * Against the capability contract an action is an ordinary function, and a fake
 * context is a few lines.
 */
function fakeContext(overrides: Partial<WorkflowActionContext> = {}) {
  const calls: { kind: string; args: unknown[] }[] = [];
  const record =
    (kind: string) =>
    (...args: unknown[]) => {
      calls.push({ kind, args });
      return undefined;
    };
  const context: WorkflowActionContext = {
    workspaceId: "ws_1",
    appId: "app_1",
    typeId: "typ_1",
    entryId: "ent_1",
    data: { typ_name: "Ada" },
    resolve: (template) =>
      Object.fromEntries(
        Object.entries(template).map(([key, value]) => [
          key,
          typeof value === "string" ? value.replace("{{typ_name}}", "Ada") : value,
        ]),
      ),
    resolveText: (template) => template.replace("{{typ_name}}", "Ada"),
    sendEmail: async (...args) => {
      calls.push({ kind: "sendEmail", args });
      return { ok: true };
    },
    createEntry: async (...args) => {
      calls.push({ kind: "createEntry", args });
      return { ok: true, id: "ent_new" } as ActionWriteResult;
    },
    updateEntry: async (...args) => {
      calls.push({ kind: "updateEntry", args });
      return { ok: true } as ActionWriteResult;
    },
    postWebhook: async (...args) => {
      calls.push({ kind: "postWebhook", args });
      return { status: 200 };
    },
    ai: async (...args) => {
      calls.push({ kind: "ai", args });
      return "an answer";
    },
    warn: record("warn") as (message: string) => void,
    ...overrides,
  };
  return { context, calls };
}

const action = (kind: string) => plugin.workflowActions!.find((a) => a.kind === kind)!;

describe("workflow actions", () => {
  it("registers the four the engine has always had, plus generateSeries (B43), stop and sendEmail (B167)", () => {
    expect(plugin.workflowActions?.map((a) => a.kind)).toEqual([
      "createEntry",
      "updateEntry",
      "sendEmail",
      "webhook",
      "ai",
      "generateSeries",
      "stop",
    ]);
  });

  it("every action that needs configuring says what to collect", () => {
    // M45's visual editor renders each step's form from `configFields`, so an
    // action that needs a table or a URL and does not declare it offers the
    // maker an empty box. `stop` is the one action with genuinely nothing to
    // collect — its condition is the engine's, on the step — and the editor
    // renders it as a header with a kind picker and no form, which is right.
    const missing = plugin
      .workflowActions!.filter((a) => (a.configFields ?? []).length === 0)
      .map((a) => a.kind);
    expect(missing).toEqual(["stop"]);
  });

  it("stop asks the engine to end the run", () => {
    const { context } = fakeContext();
    expect(action("stop").run({}, context)).toEqual({ stop: true });
  });

  it("createEntry resolves placeholders and writes through the pipeline", async () => {
    const { context, calls } = fakeContext();
    await action("createEntry").run(
      { typeId: "typ_log", data: { note: "hi {{typ_name}}" } },
      context,
    );
    expect(calls).toEqual([{ kind: "createEntry", args: ["typ_log", { note: "hi Ada" }] }]);
  });

  it("createEntry says why rather than writing when no table is configured", async () => {
    const { context, calls } = fakeContext();
    await action("createEntry").run({}, context);
    expect(calls.map((call) => call.kind)).toEqual(["warn"]);
  });

  it("reports a refused write instead of failing silently", async () => {
    const { context, calls } = fakeContext({
      createEntry: async () => ({
        ok: false,
        errors: ['"Stage": not one of the configured options'],
      }),
    });
    await action("createEntry").run({ typeId: "typ_log", data: {} }, context);
    expect(calls.at(-1)?.kind).toBe("warn");
    expect(String(calls.at(-1)?.args[0])).toContain("not one of the configured options");
  });

  it("updateEntry does nothing when there is no triggering record", async () => {
    const { context, calls } = fakeContext({ entryId: undefined });
    await action("updateEntry").run({ data: { a: 1 } }, context);
    expect(calls).toEqual([]);
  });

  it("webhook posts through the host's guarded sender, never its own fetch", async () => {
    const { context, calls } = fakeContext();
    await action("webhook").run({ url: "https://example.com/hook" }, context);
    expect(calls[0]?.kind).toBe("postWebhook");
    expect(calls[0]?.args[0]).toBe("https://example.com/hook");
  });

  it("webhook ignores a config that is not an http(s) URL", async () => {
    const { context, calls } = fakeContext();
    for (const url of ["file:///etc/passwd", "", 42]) {
      await action("webhook").run({ url }, context);
    }
    expect(calls).toEqual([]);
  });

  /**
   * The R2 finding, kept: record content reaches the prompt, so an attacker who
   * can type into a field can steer the answer. It must land through the same
   * validation as any other write rather than straight into the record.
   */
  it("ai writes its answer through the validated write path", async () => {
    const { context, calls } = fakeContext();
    await action("ai").run({ prompt: "summarise {{typ_name}}", targetFieldId: "typ_out" }, context);
    expect(calls.map((call) => call.kind)).toEqual(["ai", "updateEntry"]);
    expect(calls[0]?.args[0], "the prompt is resolved before it is sent").toBe("summarise Ada");
    expect(calls[1]?.args[0]).toEqual({ typ_out: "an answer" });
  });

  it("ai writes nothing when the host reports no provider", async () => {
    // The override replaces the recording `ai`, so the assertion is about what
    // did NOT happen: the host already logged the reason, and the record must
    // not be touched with a non-answer.
    const { context, calls } = fakeContext({ ai: async () => null });
    await action("ai").run({ prompt: "x", targetFieldId: "typ_out" }, context);
    expect(calls).toEqual([]);
  });

  it("ai reports an answer the field refuses instead of losing it silently", async () => {
    const { context, calls } = fakeContext({
      updateEntry: async () => ({ ok: false, errors: ["not a number"] }),
    });
    await action("ai").run({ prompt: "x", targetFieldId: "typ_out" }, context);
    expect(calls.at(-1)?.kind).toBe("warn");
    expect(String(calls.at(-1)?.args[0])).toContain("rejected by field validation");
  });
});
