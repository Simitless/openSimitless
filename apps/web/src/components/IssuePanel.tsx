import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";
import { useT } from "../i18n";

/**
 * B179 — whether a record is issued, and the button that issues it.
 *
 * Asked once more first, in the page: it is the one thing done to a record
 * that nobody can undo, and the sentence says what follows from it.
 */
export default function IssuePanel({
  workspaceId,
  appId,
  typeId,
  entryId,
  number,
  canIssue,
}: {
  workspaceId: string;
  appId: string;
  typeId: string;
  entryId: string;
  /** What it was issued as, or null. */
  number: string | null;
  canIssue: boolean;
}) {
  const t = useT();
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState(false);
  const issue = useMutation({
    mutationFn: () => api.issueEntry(workspaceId, appId, typeId, entryId),
    onSuccess: () => {
      setAsking(false);
      void queryClient.invalidateQueries({ queryKey: ["entries", workspaceId, appId] });
    },
  });
  if (number)
    return (
      <p
        className="mb-3 rounded-lg border border-green-600 bg-green-50 px-3 py-2 text-sm dark:bg-green-950"
        data-testid="issued"
      >
        <span aria-hidden="true">🔒</span> {t("issue.done", { number })}
      </p>
    );
  if (!canIssue) return null;
  return (
    <div className="mb-3 rounded-lg border px-3 py-2 text-sm" data-testid="issue">
      <div className="flex flex-wrap items-center gap-3">
        {asking ? (
          <>
            <p className="min-w-60 flex-1">{t("issue.warning")}</p>
            <button
              type="button"
              className="rounded bg-blue-600 px-3 py-1 text-white disabled:opacity-50"
              disabled={issue.isPending}
              onClick={() => issue.mutate()}
            >
              {t("issue.confirm")}
            </button>
            <button type="button" className="hover:underline" onClick={() => setAsking(false)}>
              {t("recordPage.cancel")}
            </button>
          </>
        ) : (
          <>
            <p className="min-w-60 flex-1 text-gray-500 dark:text-gray-400">{t("issue.draft")}</p>
            <button
              type="button"
              className="rounded bg-blue-600 px-3 py-1 text-white"
              onClick={() => {
                issue.reset();
                setAsking(true);
              }}
            >
              {t("issue.button")}
            </button>
          </>
        )}
      </div>
      {issue.error && (
        <p className="mt-1 text-red-600 dark:text-red-400" role="alert">
          {issue.error.message}
        </p>
      )}
    </div>
  );
}
