import { aiTierNote } from "../aiTier";
import { useT } from "../i18n";

/**
 * Which model answered, said out loud under the answer.
 *
 * COMMERCIAL.md §3.1 argues for degrading rather than refusing at a budget
 * ceiling, and the argument only works if the person is *told*: an upsell that
 * is visible at the moment of use converts, and a silently worse answer is
 * indistinguishable from the product getting worse. Until this, the server
 * knew which provider had answered and nothing carried it to the screen.
 *
 * Two different sentences, deliberately:
 *
 * - **on the free tier** — "answered by the free model", steady state, no
 *   alarm. Somebody on a free plan should know what they are judging, without
 *   being nagged on every interaction.
 * - **degraded** — "today's allowance is used up, this came from the free
 *   model", which is a *change* from what this workspace normally gets and is
 *   the moment an upgrade is worth mentioning.
 *
 * Renders nothing on a paid or bring-your-own-key call. A note under every
 * answer would be noise, and noise is what people learn to stop reading.
 */
export default function AiTierNote({ tier, degraded }: { tier?: string; degraded?: boolean }) {
  const t = useT();
  // The *policy* — whether to speak and which thing to say — lives in
  // `aiTier.ts` and is tested there. This is only how it looks.
  const kind = aiTierNote(tier, degraded);
  if (kind === "degraded")
    return (
      <p className="mt-2 text-xs text-amber-700 dark:text-amber-500">{t("ai.tierDegraded")}</p>
    );
  if (kind === "free")
    return <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">{t("ai.tierFree")}</p>;
  return null;
}
