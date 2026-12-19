import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { useI18n } from "../i18n";

/**
 * "Last update 19 December 2026 · 2026.12.19 · a1b2c3d" — when the running
 * deployment arrived and what it is (#525), as legacy's account drawer said
 * "Last update" from `lastDeployedDate`. The server decides what it knows
 * (`/api/health`, modules/version.ts): a stamped release and commit when the
 * deployment set them, its package version and start time when it did not.
 *
 * Asked once per page load: a deployment does not change under an open page
 * without the update banner saying so first.
 */
export default function BuildStamp({ className = "" }: { className?: string }) {
  const { t, language } = useI18n();
  const health = useQuery({
    queryKey: ["build-stamp"],
    queryFn: api.health,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
  const stamp = health.data;
  if (!stamp?.builtAt) return null;
  const when = new Date(stamp.builtAt);
  // Scots and Gaelic are not in every browser's date tables; their readers
  // read British English dates, which is what a fallback gives them.
  const format = (options: Intl.DateTimeFormatOptions) => {
    try {
      return new Intl.DateTimeFormat([language, "en-GB"], options).format(when);
    } catch {
      return when.toISOString();
    }
  };
  const parts = [
    t("stamp.lastUpdate", { date: format({ dateStyle: "long" }) }),
    stamp.release ?? (stamp.version ? `v${stamp.version}` : null),
    stamp.sha ? stamp.sha.slice(0, 7) : null,
  ].filter(Boolean);
  return (
    <p
      className={`text-xs text-gray-500 dark:text-gray-400 ${className}`}
      title={t("stamp.title", { datetime: format({ dateStyle: "full", timeStyle: "long" }) })}
      data-testid="build-stamp"
    >
      {parts.join(" · ")}
    </p>
  );
}
