import { describe, expect, it } from "vitest";
import { costOf, DEFAULT_PRICES, formatMicrocents, type ModelPrice, priceOf } from "./pricing";

/**
 * The arithmetic that turns tokens into money.
 *
 * Pure and pinned hard, because it is the number a hosted plan bills on and a
 * budget refuses on. The table itself is deliberately NOT asserted against
 * real rate cards — those change, and a test that encoded today's Anthropic
 * prices would fail for a reason that is not a bug. What is pinned is the
 * behaviour: prefix matching, rounding, and what happens to a model nobody
 * priced.
 */

const TABLE: Record<string, ModelPrice> = {
  // $1 / Mtok in, $5 / Mtok out.
  cheap: { input: 100_000, output: 500_000 },
  "cheap-plus": { input: 200_000, output: 1_000_000 },
};

describe("priceOf", () => {
  it("matches a model by prefix, so a dated revision still prices", () => {
    // Providers append dates: `claude-haiku-4-5-20251001`. A table keyed on
    // exact ids stops matching the day a model is refreshed, and nothing looks
    // wrong — the calls just silently become free.
    expect(priceOf("cheap-9-9-20260101", TABLE)).toEqual(TABLE.cheap);
  });

  it("prefers the longest matching prefix", () => {
    // Both `cheap` and `cheap-plus` match `cheap-plus-1`. The more specific
    // entry is the one the operator meant.
    expect(priceOf("cheap-plus-1", TABLE)).toEqual(TABLE["cheap-plus"]);
  });

  it("is case-insensitive", () => {
    expect(priceOf("CHEAP-2", TABLE)).toEqual(TABLE.cheap);
  });

  it("returns null for a model the table does not know", () => {
    expect(priceOf("llama3.2:1b", TABLE)).toBeNull();
  });

  it("prices every model in the built-in table", () => {
    // A sanity check on the shipped defaults rather than on their values: an
    // entry with a missing or zero side is a typo that meters half a call.
    for (const [model, price] of Object.entries(DEFAULT_PRICES)) {
      expect(price.input, `${model} input`).toBeGreaterThan(0);
      expect(price.output, `${model} output`).toBeGreaterThan(0);
      expect(price.output, `${model} output should exceed input`).toBeGreaterThanOrEqual(
        price.input,
      );
    }
  });
});

describe("costOf", () => {
  it("charges input and output at their own rates", () => {
    // 1M in at $1 + 1M out at $5 = $6 = 600¢ = 600_000 µ¢.
    expect(costOf("cheap", { inputTokens: 1_000_000, outputTokens: 1_000_000 }, TABLE)).toBe(
      600_000,
    );
  });

  it("scales linearly below a million tokens", () => {
    // 10k in + 2k out = 10_000×100_000/1e6 + 2_000×500_000/1e6 = 1000 + 1000.
    expect(costOf("cheap", { inputTokens: 10_000, outputTokens: 2_000 }, TABLE)).toBe(2_000);
  });

  it("rounds a fraction of a micro-cent UP, never to nothing", () => {
    // One input token is 0.1 µ¢. Flooring it makes a runaway loop of tiny
    // calls read as zero spend, which is exactly the thing a budget exists to
    // catch.
    expect(costOf("cheap", { inputTokens: 1, outputTokens: 0 }, TABLE)).toBe(1);
  });

  it("is zero for a call that used nothing", () => {
    // A provider that reports no usage (a local Ollama) still gets a row.
    expect(costOf("cheap", { inputTokens: 0, outputTokens: 0 }, TABLE)).toBe(0);
  });

  it("treats negative counts as zero rather than a credit", () => {
    // Nothing should send these, and a provider that did must not be able to
    // reduce a workspace's metered spend by reporting one.
    expect(costOf("cheap", { inputTokens: -5_000_000, outputTokens: 0 }, TABLE)).toBe(0);
  });

  it("costs nothing for an unpriced model, by default", () => {
    // The default fallback is zero because the open build's typical unpriced
    // model is a local one that genuinely costs nothing per token. An operator
    // who sells AI sets AI_PRICE_DEFAULT_* so an unrecognised model is bounded
    // instead — see the module doc.
    expect(costOf("llama3.2:1b", { inputTokens: 1_000_000, outputTokens: 1_000_000 }, TABLE)).toBe(
      0,
    );
  });
});

describe("formatMicrocents", () => {
  it("reads as money", () => {
    expect(formatMicrocents(0)).toBe("$0.00");
    expect(formatMicrocents(1_000_000)).toBe("$10.00");
    expect(formatMicrocents(123_456)).toBe("$1.23");
  });

  it("does not report a real cost as nothing", () => {
    // $0.00 next to "12 calls" reads as broken. A cost too small to show is
    // still worth distinguishing from no cost at all.
    expect(formatMicrocents(1)).toBe("<$0.01");
    expect(formatMicrocents(999)).toBe("<$0.01");
  });
});
