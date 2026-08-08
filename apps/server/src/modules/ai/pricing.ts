import { env } from "../../config";

/**
 * What an AI call cost, in money.
 *
 * `AI_TOKENS_PER_DAY_PER_WORKSPACE` was the first budget this platform had,
 * and it counts the wrong thing. A token is not a unit of cost: between a
 * small model and a frontier one the price of the same token differs by more
 * than an order of magnitude, and output tokens cost several times what input
 * tokens do. A workspace on a cheap model hits a token ceiling long before it
 * has spent anything worth bounding; a workspace on an expensive one blows
 * through a month's margin while still under it. Neither is the limit anybody
 * meant to set.
 *
 * So costs are computed here, per call, in **micro-cents** (µ¢, 1¢ = 1000 µ¢).
 * Integers throughout: money in floats accumulates error, and this is summed
 * over every call a workspace ever makes. Micro-cents rather than cents
 * because a single small completion genuinely costs a fraction of a cent, and
 * a unit that rounds it to zero is a meter that reads zero.
 *
 * ## The price table is a starting point, not a fact
 *
 * Provider rate cards change, and a table compiled into a server goes stale
 * silently — which, on a hosted plan, means billing people wrong for months.
 * The defaults below are a usable starting point and nothing more:
 * **`AI_PRICES` overrides them entirely**, and an operator selling AI should
 * set it from their provider's current rate card rather than trusting this.
 * The boot log says how many models are priced and from where, so "we never
 * configured that" is visible rather than inferred.
 *
 * An unpriced model costs `AI_PRICE_DEFAULT_*`, which defaults to **zero**.
 * Zero is the right default for the open build: a self-hoster on Ollama or a
 * local vLLM pays no per-token price at all, and inventing one for them would
 * refuse calls that cost nothing. An operator who charges sets the fallback so
 * an unrecognised model is expensive rather than free — the safe direction
 * when the alternative is unmetered spend.
 */

/** Prices for one model, in micro-cents per million tokens. */
export interface ModelPrice {
  input: number;
  output: number;
}

/**
 * Starting prices, µ¢ per million tokens. `$3 / Mtok` is `300 ¢` is
 * `300_000 µ¢`, so the numbers below read as dollars-per-million × 100_000.
 *
 * Keys are matched as a case-insensitive **prefix** of the model name, longest
 * first, because providers append dates and revisions
 * (`claude-haiku-4-5-20251001`) and a table keyed on exact ids would silently
 * stop matching the day a model is refreshed — falling back to the unpriced
 * default without anything looking wrong.
 *
 * VERIFY THESE against your provider before charging anyone. They are listed
 * so that a fresh deployment meters *something*, not because this file can
 * know what you are paying today.
 */
export const DEFAULT_PRICES: Record<string, ModelPrice> = {
  "claude-opus": { input: 1_500_000, output: 7_500_000 },
  "claude-sonnet": { input: 300_000, output: 1_500_000 },
  "claude-haiku": { input: 100_000, output: 500_000 },
  "gpt-4o-mini": { input: 15_000, output: 60_000 },
  "gpt-4o": { input: 250_000, output: 1_000_000 },
};

let cached: Record<string, ModelPrice> | null = null;

/**
 * Parse `AI_PRICES`, a JSON object of `{"<model prefix>": {"input": µ¢/Mtok,
 * "output": µ¢/Mtok}}`.
 *
 * A malformed value is a configuration error the operator needs told about,
 * but it must not stop the server booting: metering that fails open is bad,
 * a platform that will not start is worse. It logs loudly and falls back to
 * the defaults, which the boot line then reports.
 */
function parsePrices(source: string): Record<string, ModelPrice> | null {
  if (!source.trim()) return null;
  try {
    const parsed = JSON.parse(source) as Record<string, unknown>;
    const table: Record<string, ModelPrice> = {};
    for (const [model, value] of Object.entries(parsed)) {
      const price = value as Partial<ModelPrice>;
      if (typeof price?.input !== "number" || typeof price?.output !== "number") {
        throw new Error(`"${model}" needs numeric input and output prices`);
      }
      table[model.toLowerCase()] = { input: price.input, output: price.output };
    }
    return table;
  } catch (error) {
    console.error(
      `[ai] AI_PRICES could not be read (${(error as Error).message}) — falling back to the built-in table. AI spend will be metered at the default rates.`,
    );
    return null;
  }
}

/** The active table: `AI_PRICES` if it parses, the defaults otherwise. */
export function priceTable(): Record<string, ModelPrice> {
  if (!cached) cached = parsePrices(env.AI_PRICES) ?? DEFAULT_PRICES;
  return cached;
}

/** Test seam: forget the parsed table so a changed env is re-read. */
export function resetPriceTable(): void {
  cached = null;
}

/**
 * The price for a model, or null when nothing matches.
 *
 * Longest prefix wins, so `claude-haiku` beats `claude` if an operator lists
 * both — the more specific entry is the one they meant.
 */
export function priceOf(
  model: string,
  table: Record<string, ModelPrice> = priceTable(),
): ModelPrice | null {
  const name = model.toLowerCase();
  let best: { key: string; price: ModelPrice } | null = null;
  for (const [key, price] of Object.entries(table)) {
    if (!name.startsWith(key)) continue;
    if (!best || key.length > best.key.length) best = { key, price };
  }
  return best?.price ?? null;
}

/** Micro-cents one completion cost. Never negative, always an integer. */
export function costOf(
  model: string,
  usage: { inputTokens: number; outputTokens: number },
  table: Record<string, ModelPrice> = priceTable(),
): number {
  const price = priceOf(model, table) ?? {
    input: env.AI_PRICE_DEFAULT_INPUT,
    output: env.AI_PRICE_DEFAULT_OUTPUT,
  };
  const input = Math.max(0, usage.inputTokens) * price.input;
  const output = Math.max(0, usage.outputTokens) * price.output;
  // Rounded up: a call that cost a fraction of a micro-cent still cost
  // something, and a meter that floors every small call to zero is how an
  // unbounded workflow loop stays invisible.
  return Math.ceil((input + output) / 1_000_000);
}

/** Micro-cents as the money a person reads. `1_234_567` → `$1.23`. */
export function formatMicrocents(microcents: number): string {
  const cents = microcents / 1000;
  if (cents > 0 && cents < 1) return "<$0.01";
  return `$${(cents / 100).toFixed(2)}`;
}

/** One line at boot, so an unconfigured price table is visible not inferred. */
export function logPricingSource(): void {
  const custom = parsePrices(env.AI_PRICES) !== null;
  const count = Object.keys(priceTable()).length;
  const fallback =
    env.AI_PRICE_DEFAULT_INPUT === 0 && env.AI_PRICE_DEFAULT_OUTPUT === 0
      ? "unpriced models cost nothing"
      : "unpriced models fall back to AI_PRICE_DEFAULT_*";
  console.log(
    `[ai] pricing: ${count} model(s) from ${custom ? "AI_PRICES" : "the built-in table — verify against your provider before charging"}; ${fallback}`,
  );
}
