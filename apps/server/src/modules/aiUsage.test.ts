import { describe, expect, it } from "vitest";
import { startOfDay, usageOf } from "./aiUsage";

describe("usageOf", () => {
  it("reads Anthropic's counts", () => {
    expect(usageOf({ usage: { input_tokens: 1200, output_tokens: 340 } })).toEqual({
      inputTokens: 1200,
      outputTokens: 340,
    });
  });

  it("reads OpenAI-compatible counts", () => {
    expect(
      usageOf({ usage: { prompt_tokens: 90, completion_tokens: 12, total_tokens: 102 } }),
    ).toEqual({ inputTokens: 90, outputTokens: 12 });
  });

  it("counts the call at zero when a local provider reports nothing", () => {
    // Ollama/vLLM may omit usage entirely — the call still happened, and the
    // per-user call limit must still see it.
    expect(usageOf({ choices: [] })).toEqual({ inputTokens: 0, outputTokens: 0 });
    expect(usageOf(null)).toEqual({ inputTokens: 0, outputTokens: 0 });
    expect(usageOf({ usage: {} })).toEqual({ inputTokens: 0, outputTokens: 0 });
  });

  it("ignores nonsense rather than storing it", () => {
    expect(usageOf({ usage: { input_tokens: -5, output_tokens: "many" } })).toEqual({
      inputTokens: 0,
      outputTokens: 0,
    });
    expect(usageOf({ usage: { input_tokens: 10.6 } }).inputTokens).toBe(11);
  });
});

describe("startOfDay", () => {
  it("is midnight UTC, so a budget resets on a stated boundary", () => {
    const start = startOfDay(new Date("2026-07-27T23:59:59.999Z"));
    expect(start.toISOString()).toBe("2026-07-27T00:00:00.000Z");
    // A moment later is a different day — the reset the message promises.
    expect(startOfDay(new Date("2026-07-28T00:00:00.000Z")).toISOString()).toBe(
      "2026-07-28T00:00:00.000Z",
    );
  });
});
