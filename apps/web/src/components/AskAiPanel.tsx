import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api, type TypeNode } from "../api";
import { useT } from "../i18n";
import AiTierNote from "./AiTierNote";

/** Ask-your-data (M35): natural-language questions over the selected table. */
export default function AskAiPanel({
  workspaceId,
  appId,
  table,
  fields,
}: {
  workspaceId: string;
  appId: string;
  table: TypeNode;
  /** This table's fields — see the empty-table guard below. */
  fields: TypeNode[];
}) {
  const t = useT();
  const status = useQuery({
    queryKey: ["ai", workspaceId],
    queryFn: () => api.aiStatus(workspaceId),
  });
  const [question, setQuestion] = useState("");
  const ask = useMutation({
    mutationFn: () => api.aiAsk(workspaceId, appId, table.id, question.trim()),
  });

  if (!status.data?.configured) return null;
  /**
   * A table with no fields cannot hold a record, so there is nothing here to
   * ask about. The pre-launch sweep found this panel — bordered, headed, with
   * an input — to be the most prominent thing on the first screen a new table
   * ever shows, above a one-line empty state offering the thing that actually
   * needs doing. Prominence should follow what there is to do.
   */
  if (fields.length === 0) return null;

  return (
    <section className="rounded-lg border p-4">
      <h3 className="mb-2 font-semibold">
        ✨ {t("ai.askTitle")} — {table.name}
      </h3>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (question.trim()) ask.mutate();
        }}
      >
        <input
          className="flex-1 rounded-lg border px-3 py-2"
          placeholder={t("ai.askPlaceholder")}
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
        />
        <button
          className="rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
          disabled={ask.isPending || !question.trim()}
          type="submit"
        >
          {ask.isPending ? t("ai.generating") : t("ai.askButton")}
        </button>
      </form>
      {ask.isError && <p className="mt-2 text-sm text-red-600">{ask.error.message}</p>}
      {ask.data && (
        <div className="mt-3 rounded-lg bg-gray-50 p-3 text-sm whitespace-pre-wrap dark:bg-gray-800">
          {ask.data.answer}
          <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
            {t("ai.askRecords", { count: String(ask.data.records) })}
          </p>
          <AiTierNote tier={ask.data.tier} degraded={ask.data.degraded} />
        </div>
      )}
    </section>
  );
}
