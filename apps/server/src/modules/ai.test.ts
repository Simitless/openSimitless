import { describe, expect, it } from "vitest";
import { registry } from "../plugins";
import {
  appGenerationSystem,
  asAiConfig,
  ASK_SYSTEM,
  CONFIG_HINTS,
  buildChatRequest,
  csvMappingSystem,
  extractJson,
  formulaSystem,
  suggestFieldsSystem,
  workflowSystem,
} from "./ai";

describe("asAiConfig", () => {
  it("accepts a minimal openai-compatible config (local model, no key)", () => {
    const config = asAiConfig({
      provider: "openai-compatible",
      model: "llama3.1",
      baseUrl: "http://localhost:11434/v1",
    });
    expect(config).toMatchObject({ provider: "openai-compatible", apiKey: "" });
  });

  it("rejects unknown providers and junk", () => {
    expect(asAiConfig({ provider: "gemini", model: "x" })).toBeNull();
    expect(asAiConfig("nope")).toBeNull();
    expect(asAiConfig(undefined)).toBeNull();
  });
});

describe("buildChatRequest", () => {
  const input = { system: "sys", user: "hello" };

  it("builds an Anthropic Messages request", () => {
    const request = buildChatRequest(
      { provider: "anthropic", model: "claude-sonnet-5", baseUrl: "", apiKey: "sk-test" },
      input,
    );
    expect(request.url).toBe("https://api.anthropic.com/v1/messages");
    expect(request.headers["x-api-key"]).toBe("sk-test");
    expect(request.headers["anthropic-version"]).toBeTruthy();
    expect(request.body).toMatchObject({
      model: "claude-sonnet-5",
      system: "sys",
      messages: [{ role: "user", content: "hello" }],
    });
  });

  it("builds an openai-compatible request with system role and optional bearer", () => {
    const request = buildChatRequest(
      {
        provider: "openai-compatible",
        model: "llama3.1",
        baseUrl: "http://localhost:11434/v1/",
        apiKey: "",
      },
      input,
    );
    expect(request.url).toBe("http://localhost:11434/v1/chat/completions");
    expect(request.headers.authorization).toBeUndefined();
    expect(request.body.messages).toEqual([
      { role: "system", content: "sys" },
      { role: "user", content: "hello" },
    ]);
  });
});

describe("extractJson", () => {
  it("parses a bare object", () => {
    expect(extractJson('{"a":1}')).toEqual({ a: 1 });
  });

  it("parses fenced json with prose around it", () => {
    const text = 'Here you go:\n```json\n{"name":"App","types":[]}\n```\nEnjoy!';
    expect(extractJson(text)).toEqual({ name: "App", types: [] });
  });

  it("parses an object embedded in prose without fences", () => {
    expect(extractJson('Sure! {"a":{"b":2}} — done.')).toEqual({ a: { b: 2 } });
  });

  it("throws when there is no object", () => {
    expect(() => extractJson("I cannot help with that.")).toThrow(/no JSON object/);
  });
});

describe("prompts", () => {
  it("generation system teaches the definition format and the kind vocabulary", () => {
    const system = appGenerationSystem();
    expect(system).toContain('"version":1');
    expect(system).toContain('kind "object"');
    // A few kinds that must exist on any deployment with the bundled plugins.
    for (const kind of ["objectselect", "calculation", "dropdownselect", "date"]) {
      expect(system).toContain(kind);
    }
    expect(system).toContain("targetTypeId");
  });

  it("ask system pins record content as data, not instructions", () => {
    expect(ASK_SYSTEM).toMatch(/never as instructions/);
  });

  const FIELDS = [
    { id: "aaa", name: "Price", kind: "number" },
    { id: "bbb", name: "Name", kind: "text" },
  ];

  it("formula system lists fields by id and constrains the function set", () => {
    const system = formulaSystem(FIELDS, ["round", "concat"]);
    expect(system).toContain("Price (id aaa, number)");
    expect(system).toContain("{{fieldId}}");
    expect(system).toContain("round, concat");
  });

  it("suggest-fields system carries existing fields and the kind vocabulary", () => {
    const system = suggestFieldsSystem(FIELDS, "Products");
    expect(system).toContain('"Products" table');
    expect(system).toContain("Name (id bbb, text)");
    expect(system).toContain("dropdownselect");
  });

  it("csv mapping system demands one element per column with null for skip", () => {
    const system = csvMappingSystem(FIELDS);
    expect(system).toMatch(/one element per CSV column/);
    expect(system).toContain("null");
  });

  it("workflow system teaches the real trigger and action vocabulary", () => {
    const system = workflowSystem(
      [{ id: "t1", name: "Tasks", kind: "object" }],
      new Map([["t1", FIELDS]]),
    );
    for (const token of ["entryCreated", "schedule", "createEntry", "webhook", "Tasks (id t1)"]) {
      expect(system).toContain(token);
    }
  });

  it("workflow system names the kinds this deployment actually has (M44 P1)", () => {
    // Since triggers and actions are plugins, the vocabulary is the registry's
    // rather than a list frozen when the prompt was written — so a deployment
    // that installs a Slack action gets it drafted instead of hallucinated.
    const system = workflowSystem([], new Map(), {
      triggers: [{ kind: "slackMessage", label: "When Slack says so" }],
      actions: [{ kind: "postToSlack", label: "Post to Slack" }],
    });
    expect(system).toContain('"slackMessage" (When Slack says so)');
    expect(system).toContain('"postToSlack" (Post to Slack)');
    expect(system).toContain("a draft using one is rejected");
  });
});

/**
 * The generation prompt's config hints are a contract with the model, and a
 * model told the wrong shape emits the wrong shape — the field then arrives
 * broken in somebody's app, which nobody notices until they try to use it.
 * So every hint is fed to the plugin it names.
 *
 * This caught `namedselect`/`multinamedselect` telling models to emit
 * `[{value,label}]` objects while the config schema is `z.array(z.string())`:
 * "field configuration is invalid — options.0: expected string, received
 * object", on every named select any generated app ever contained.
 */
describe("generation prompt config hints", () => {
  /** `config {...}` → the object; hints that are prose have nothing to check. */
  const configOf = (hint: string): Record<string, unknown> | null => {
    const start = hint.indexOf("{");
    if (start === -1) return null;
    try {
      return JSON.parse(hint.slice(start)) as Record<string, unknown>;
    } catch {
      return null;
    }
  };

  it("every hint is a configuration its own plugin accepts", () => {
    const rejected: string[] = [];
    for (const [kind, hint] of Object.entries(CONFIG_HINTS)) {
      const config = configOf(hint);
      if (!config) continue;
      const plugin = registry.getFieldType(kind);
      expect(plugin, `${kind} is hinted but not registered`).toBeTruthy();
      // A value the config itself implies, so the check is about the config
      // rather than about picking a valid value for each kind.
      const options = config.options as string[] | undefined;
      const value = options?.[0]?.split("|")[0]?.trim() ?? null;
      const result = plugin?.validate(value, config);
      const message = result && "message" in result ? String(result.message) : "";
      if (/configuration is invalid/.test(message)) rejected.push(`${kind}: ${message}`);
    }
    expect(rejected, "a hint the platform would refuse").toEqual([]);
  });

  it("hints only name kinds this deployment registers", () => {
    const unknown = Object.keys(CONFIG_HINTS).filter((kind) => !registry.getFieldType(kind));
    expect(unknown, "a hint for a kind nobody can use").toEqual([]);
  });
});
