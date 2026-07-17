import { describe, expect, it } from "vitest";
import {
  appGenerationSystem,
  asAiConfig,
  ASK_SYSTEM,
  buildChatRequest,
  extractJson,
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
      { provider: "openai-compatible", model: "llama3.1", baseUrl: "http://localhost:11434/v1/", apiKey: "" },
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
});
