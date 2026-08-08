import { env } from "../../config";
import { formatMicrocents, logPricingSource } from "./pricing";

/**
 * What this deployment offers as AI, said out loud at boot.
 *
 * Every part of this is something an operator can be wrong about silently for
 * months: whether AI works at all for a new signup, whose rate card the spend
 * is priced against, and whether anything bounds it. None of them fails — a
 * platform with no key just shows every user an "AI is not configured"
 * message and looks like a product decision, and an unpriced model meters
 * every call at zero and looks like nobody used it.
 */
export function logAiProvisioning(): void {
  if (env.AI_PROVIDER && env.AI_MODEL) {
    const key = env.AI_API_KEY ? "with a key" : "without a key (local provider?)";
    console.log(
      `[ai] platform provider: ${env.AI_PROVIDER} ${env.AI_MODEL} ${key} — workspaces get AI without configuring one, and may still override it with their own`,
    );
  } else {
    console.log(
      "[ai] no platform provider (AI_PROVIDER/AI_MODEL unset) — every workspace must configure its own key before any AI feature works",
    );
  }
  logPricingSource();

  const limits: string[] = [];
  if (env.AI_MAX_SPEND_PER_DAY_PER_WORKSPACE > 0)
    limits.push(`${formatMicrocents(env.AI_MAX_SPEND_PER_DAY_PER_WORKSPACE)}/day per workspace`);
  if (env.AI_TOKENS_PER_DAY_PER_WORKSPACE > 0)
    limits.push(
      `${env.AI_TOKENS_PER_DAY_PER_WORKSPACE.toLocaleString("en")} tokens/day per workspace`,
    );
  if (env.AI_CALLS_PER_HOUR_PER_USER > 0)
    limits.push(`${env.AI_CALLS_PER_HOUR_PER_USER} calls/hour per user`);

  if (limits.length > 0) {
    console.log(`[ai] budgets: ${limits.join(", ")}`);
  } else if (env.AI_PROVIDER) {
    // The one combination that costs real money by surprise: the platform is
    // paying, and nothing caps what a workspace may spend of it.
    console.warn(
      "[ai] no AI budget configured while the PLATFORM key pays — one workspace can spend without limit. Set AI_MAX_SPEND_PER_DAY_PER_WORKSPACE.",
    );
  }
}
