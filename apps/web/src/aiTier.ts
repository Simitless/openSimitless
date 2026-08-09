/**
 * Whether to say anything about which model answered, and which thing to say.
 *
 * Pure and separate from the component because it is a *policy* rather than a
 * rendering detail: when the platform speaks up about tiers is a commercial
 * decision, and the two ways of getting it wrong are both quiet. Saying it on
 * every call trains people to stop reading the line; never saying it makes a
 * budget fallback indistinguishable from the product getting worse.
 */
export type AiTierNoteKind = "degraded" | "free" | null;

export function aiTierNote(
  tier: string | undefined,
  degraded: boolean | undefined,
): AiTierNoteKind {
  // `degraded` first, and regardless of tier: it says *this call changed*,
  // which is the sentence worth an upgrade prompt. Reading the tier first
  // would report the steady state of a workspace that has just been bumped
  // off it — the less useful of the two facts, at the more useful moment.
  if (degraded) return "degraded";
  if (tier === "platform-free") return "free";
  // A paid tier or a workspace's own key: it got what it pays for, and a note
  // under every answer is noise.
  return null;
}
