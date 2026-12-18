import { CommercialWordmark } from "@commercial";

/**
 * Neutral placeholder mark for the open-source platform (M32). Deliberately
 * generic: the branded/registered Simitless logo lives in the commercial
 * layer, not this AGPL repo (a trademark shipped in open source could be
 * redistributed under the brand). Self-hosters swap this for their own.
 * A pro build supplies the real one through `@commercial`, and every caller
 * of this component — the public pages and the signed-in header — gets it.
 */
export default function Wordmark({ size = 28 }: { size?: number }) {
  if (CommercialWordmark) return <CommercialWordmark size={size} />;
  return (
    <span className="inline-flex items-center gap-2 font-semibold">
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className="text-blue-600 dark:text-blue-400"
      >
        {/* A generic "stacked records" motif — clearly a placeholder mark. */}
        <rect x="4" y="5" width="24" height="6" rx="2" fill="currentColor" opacity="0.9" />
        <rect x="4" y="13" width="24" height="6" rx="2" fill="currentColor" opacity="0.6" />
        <rect x="4" y="21" width="24" height="6" rx="2" fill="currentColor" opacity="0.35" />
      </svg>
      <span>Simitless</span>
    </span>
  );
}
