import { and, eq, gte, sql } from "drizzle-orm";
import { controlSchema } from "@simitless/core";
import { env } from "../config";
import { controlDb } from "../db/control";
import { costOf, formatMicrocents } from "./ai/pricing";
import { limitFor } from "./entitlements";
import { rateLimit } from "./rateLimit";

const { aiUsage } = controlSchema;

/**
 * AI usage accounting and budgets.
 *
 * Every AI path used to be unbounded: any workspace member could call the
 * assistant endpoints as often as they liked, the workflow AI step fires once
 * per matching record write, and the provider's own token counts were parsed
 * and thrown away. On a BYO key that is someone's invoice; on a hosted plan it
 * is the product's margin. Two independent guards, both opt-in through the
 * environment like every other limit:
 *
 * - `AI_CALLS_PER_HOUR_PER_USER` — bounds a runaway loop or a stuck retry
 *   quickly, before it can spend much.
 * - `AI_TOKENS_PER_DAY_PER_WORKSPACE` — bounds the *cost*, which is what the
 *   bill is actually made of, across everyone in the workspace.
 *
 * Usage is recorded per call whether or not a budget is configured: an
 * operator who has never set a limit still gets the numbers needed to choose
 * one, and `/admin` shows them.
 */

/** What a provider reported for one completion. */
export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
}

const asCount = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.round(value) : 0;

/**
 * Read the token counts out of a completion response. Anthropic reports
 * `usage.{input_tokens,output_tokens}`; OpenAI-compatible endpoints report
 * `usage.{prompt_tokens,completion_tokens}` — and a local Ollama/vLLM may
 * report neither, which is fine: the call is still counted, at zero tokens.
 */
export function usageOf(payload: unknown): TokenUsage {
  const usage = (payload as { usage?: Record<string, unknown> } | null)?.usage;
  if (!usage) return { inputTokens: 0, outputTokens: 0 };
  return {
    inputTokens: asCount(usage.input_tokens ?? usage.prompt_tokens),
    outputTokens: asCount(usage.output_tokens ?? usage.completion_tokens),
  };
}

export interface AiCallContext {
  workspaceId: string;
  /** Null for a workflow step: the platform is acting, not a person. */
  userId: string | null;
  /** Which surface spent this — "ask", "generate-app", "workflow"… */
  feature: string;
  model: string;
  /**
   * Whose key paid, and on which tier. `platform-free` is the platform's own
   * key on the cheap provider — a distinct value rather than folded into
   * `platform` because the whole question a free tier's economics turn on is
   * how much of the spend was the *expensive* model.
   */
  billedTo?: "platform" | "platform-free" | "workspace";
}

/**
 * Persist one call's usage. Never throws: accounting must not fail a feature.
 *
 * Returns what the call cost in micro-cents, so a caller that meters against
 * a balance does not have to price it a second time — two independent
 * pricings of the same call is exactly how a meter and a bill come to
 * disagree.
 */
export async function recordAiUsage(context: AiCallContext, usage: TokenUsage): Promise<number> {
  const costMicrocents = costOf(context.model, usage);
  try {
    await controlDb.insert(aiUsage).values({
      workspaceId: context.workspaceId,
      userId: context.userId,
      feature: context.feature,
      model: context.model,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      costMicrocents,
      billedTo: context.billedTo ?? null,
    });
  } catch (error) {
    console.error("[ai] could not record usage:", (error as Error).message);
  }
  return costMicrocents;
}

/**
 * Micro-cents a workspace has spent since `since`.
 *
 * Summed as `bigint` and returned as a JS number: the per-row column is a
 * 32-bit integer, and a busy workspace's yearly total can pass 2^31 µ¢ (about
 * $21,000) even though no single call ever could. `Number` is exact to 2^53,
 * which is $90bn — comfortably beyond an AI bill.
 */
export async function spendSince(workspaceId: string, since: Date): Promise<number> {
  const [row] = (await controlDb
    .select({
      total: sql<string>`coalesce(sum(${aiUsage.costMicrocents}), 0)::bigint`,
    })
    .from(aiUsage)
    .where(and(eq(aiUsage.workspaceId, workspaceId), gte(aiUsage.at, since)))) as {
    total: string;
  }[];
  return Number(row?.total ?? 0);
}

/** Tokens a workspace has spent since `since`. */
export async function tokensSince(workspaceId: string, since: Date): Promise<number> {
  const [row] = (await controlDb
    .select({
      total: sql<number>`coalesce(sum(${aiUsage.inputTokens} + ${aiUsage.outputTokens}), 0)::int`,
    })
    .from(aiUsage)
    .where(and(eq(aiUsage.workspaceId, workspaceId), gte(aiUsage.at, since)))) as {
    total: number;
  }[];
  return row?.total ?? 0;
}

export function startOfDay(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/**
 * Why a call was refused.
 *
 * The two kinds are not interchangeable, and one caller depends on the
 * difference. **`budget`** means this workspace has spent its allowance —
 * a commercial state, and one a cheaper model can still serve, which is the
 * soft landing COMMERCIAL.md §3.1 argues for. **`rate`** means one *user* is
 * making too many requests too fast, which is an abuse control: serving those
 * requests on a cheaper model would defeat it entirely, since the limit exists
 * to bound what a stolen session or a runaway script can do rather than what
 * it costs.
 */
export interface AiRefusal {
  kind: "rate" | "budget";
  message: string;
}

/**
 * Whether this call is allowed. Returns a refusal when it is not, or null to
 * proceed.
 *
 * Deliberately checked BEFORE the provider request: refusing after spending
 * the tokens would defeat the purpose.
 */
export async function aiRefusal(
  context: Pick<AiCallContext, "workspaceId" | "userId">,
  now = new Date(),
): Promise<AiRefusal | null> {
  if (env.AI_CALLS_PER_HOUR_PER_USER > 0 && context.userId) {
    const { limited } = await rateLimit(
      `ai-calls:${context.userId}`,
      60 * 60 * 1000,
      env.AI_CALLS_PER_HOUR_PER_USER,
    );
    if (limited)
      return {
        kind: "rate",
        message: `too many AI requests in the last hour (limit ${env.AI_CALLS_PER_HOUR_PER_USER}) — try again later`,
      };
  }

  if (env.AI_TOKENS_PER_DAY_PER_WORKSPACE > 0) {
    const spent = await tokensSince(context.workspaceId, startOfDay(now));
    if (spent >= env.AI_TOKENS_PER_DAY_PER_WORKSPACE)
      return {
        kind: "budget",
        message: `this workspace has reached today's AI budget (${env.AI_TOKENS_PER_DAY_PER_WORKSPACE.toLocaleString("en")} tokens) — it resets at midnight UTC`,
      };
  }

  // The same ceiling in the unit the bill is actually made of. Both may be
  // set; either tripping refuses the call, because an operator who configured
  // two limits meant both of them.
  //
  // Resolved like every other limit — plan, then the env default — because
  // `PLAN_LIMITS` accepted `aiSpendPerDay` and this line used to read the env
  // alone, so a plan that raised (or lowered) it was parsed and ignored.
  const spendCap = await limitFor(
    context.workspaceId,
    "aiSpendPerDay",
    undefined,
    env.AI_MAX_SPEND_PER_DAY_PER_WORKSPACE,
  );
  if (spendCap > 0) {
    const spent = await spendSince(context.workspaceId, startOfDay(now));
    if (spent >= spendCap)
      return {
        kind: "budget",
        message: `this workspace has reached today's AI budget (${formatMicrocents(spendCap)}) — it resets at midnight UTC`,
      };
  }

  return null;
}

/** The refusal's message, or null. The shape callers wanted before `AiRefusal`. */
export async function aiBudgetError(
  context: Pick<AiCallContext, "workspaceId" | "userId">,
  now = new Date(),
): Promise<string | null> {
  return (await aiRefusal(context, now))?.message ?? null;
}

/** Per-workspace totals for the admin screen, newest window first. */
export async function aiUsageByWorkspace(since: Date): Promise<
  {
    workspaceId: string;
    calls: number;
    inputTokens: number;
    outputTokens: number;
    /** Micro-cents. The column an operator selling AI actually reads. */
    costMicrocents: number;
  }[]
> {
  const rows = await controlDb
    .select({
      workspaceId: aiUsage.workspaceId,
      calls: sql<number>`count(*)::int`,
      inputTokens: sql<string>`coalesce(sum(${aiUsage.inputTokens}), 0)::bigint`,
      outputTokens: sql<string>`coalesce(sum(${aiUsage.outputTokens}), 0)::bigint`,
      costMicrocents: sql<string>`coalesce(sum(${aiUsage.costMicrocents}), 0)::bigint`,
    })
    .from(aiUsage)
    .where(gte(aiUsage.at, since))
    .groupBy(aiUsage.workspaceId);
  // Summed as bigint (a year of calls can pass a 32-bit total) and widened
  // here rather than in every caller.
  return rows.map((row) => ({
    ...row,
    inputTokens: Number(row.inputTokens),
    outputTokens: Number(row.outputTokens),
    costMicrocents: Number(row.costMicrocents),
  }));
}
