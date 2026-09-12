import { useT } from "../i18n";
import type { Capture } from "./queue";

/**
 * What this device is holding that the server has not taken.
 *
 * Deliberately above the table rather than on a screen of its own. A capture
 * belongs beside the records it was going to become, and a separate screen is
 * one a person has no reason to open — which is how a held capture becomes a
 * lost one.
 *
 * Two states, said in different words on purpose. **Waiting** is the platform's
 * problem and needs nothing from anybody: it goes when the connection does.
 * **Not accepted** is a person's problem, carries the server's own sentence,
 * and offers the only two things that can actually resolve it.
 *
 * Nothing renders when there is nothing held. An empty panel explaining a
 * feature is a permanent cost paid by everybody who never goes offline.
 */
export function CapturesPanel({
  captures,
  queued,
  held,
  onRetry,
  onDiscard,
}: {
  captures: Capture[];
  queued: number;
  held: number;
  onRetry: (id: string) => void;
  onDiscard: (id: string) => void;
}) {
  const t = useT();
  if (queued === 0 && held === 0) return null;

  const refused = captures.filter((capture) => capture.state === "held");

  return (
    <section
      className="mb-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-700 dark:bg-amber-950"
      data-testid="captures-panel"
      // A region so a screen reader can find it, named by the heading below
      // rather than by a label nobody else sees.
      aria-labelledby="captures-panel-heading"
    >
      <h3 id="captures-panel-heading" className="font-semibold">
        {t("capture.heading")}
      </h3>
      <p className="mt-1 text-gray-700 dark:text-gray-200">{t("capture.notRecordsYet")}</p>

      {queued > 0 && (
        <p className="mt-2 text-gray-700 dark:text-gray-200" data-testid="captures-waiting">
          {t("capture.waiting", { count: String(queued) })}
        </p>
      )}

      {refused.length > 0 && (
        <>
          <h4 className="mt-3 font-semibold">{t("capture.refused", { count: String(held) })}</h4>
          <ul className="mt-1 flex flex-col gap-2">
            {refused.map((capture) => (
              <li
                key={capture.id}
                className="flex flex-wrap items-center gap-2 rounded border bg-white p-2 dark:bg-gray-900"
                data-testid="capture-held"
              >
                {/* The server's own words. Not translated, and not rewritten:
                    a validation message names a field and a rule, and putting
                    our own sentence in front of it would hide the only thing
                    that says what to change. */}
                <span className="flex-1">{capture.refusedBecause}</span>
                <button
                  className="rounded border px-2 py-0.5"
                  type="button"
                  onClick={() => onRetry(capture.id)}
                  data-testid="capture-retry"
                >
                  {t("capture.retry")}
                </button>
                <button
                  className="rounded border px-2 py-0.5 text-red-600 dark:text-red-400"
                  type="button"
                  onClick={() => onDiscard(capture.id)}
                  data-testid="capture-discard"
                >
                  {t("capture.discard")}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
