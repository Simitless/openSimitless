import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, type TypeNode } from "../api";
import { useT } from "../i18n";
import AiTierNote from "./AiTierNote";

/**
 * M36 builder AI inside the schema designer: "suggest fields" and
 * NL → formula. Both are dry runs server-side; the only writes happen here,
 * through the ordinary createType endpoint, when the user clicks Add.
 */
export default function AiSchemaTools({
  workspaceId,
  appId,
  table,
}: {
  workspaceId: string;
  appId: string;
  table: TypeNode;
}) {
  const t = useT();
  const queryClient = useQueryClient();
  const status = useQuery({
    queryKey: ["ai", workspaceId],
    queryFn: () => api.aiStatus(workspaceId),
  });

  const [suggestions, setSuggestions] = useState<
    { name: string; kind: string; config: Record<string, unknown> }[] | null
  >(null);
  const suggest = useMutation({
    mutationFn: () => api.aiSuggestFields(workspaceId, appId, table.id),
    onSuccess: (result) => setSuggestions(result.fields),
  });
  const invalidateTypes = () =>
    queryClient.invalidateQueries({ queryKey: ["types", workspaceId, appId] });
  const addSuggested = useMutation({
    mutationFn: (field: { name: string; kind: string; config: Record<string, unknown> }) =>
      api.createType(workspaceId, appId, {
        parentId: table.id,
        kind: field.kind,
        name: field.name,
        config: field.config,
      }),
    onSuccess: (_created, field) => {
      setSuggestions((previous) => previous?.filter((entry) => entry !== field) ?? null);
      void invalidateTypes();
      // M37 phase 0: only the client knows a suggestion was taken — the
      // server saw itself offer five fields and nothing after that. The
      // accept rate is what phase 1 exists to measure, and it is the number
      // that decides whether a small model is worth training at all.
      // Fire-and-forget: research bookkeeping must never fail a real action.
      void api.reportAiOutcome(workspaceId, {
        feature: "suggest-fields",
        outcome: "accepted",
        suggestion: { kind: field.kind, name: field.name },
      });
    },
  });

  const [description, setDescription] = useState("");
  const [fieldName, setFieldName] = useState("");
  const formula = useMutation({
    mutationFn: () => api.aiFormula(workspaceId, appId, table.id, description.trim()),
  });
  const addCalculation = useMutation({
    mutationFn: () =>
      api.createType(workspaceId, appId, {
        parentId: table.id,
        kind: "calculation",
        name: fieldName.trim() || t("ai.formulaTitle"),
        config: { formula: formula.data?.formula ?? "" },
      }),
    onSuccess: () => {
      setDescription("");
      setFieldName("");
      formula.reset();
      void invalidateTypes();
    },
  });

  if (!status.data?.configured) return null;

  return (
    <div className="mt-4 border-t pt-3">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <button
          className="rounded-lg border px-3 py-1.5 text-sm disabled:opacity-50"
          type="button"
          disabled={suggest.isPending}
          onClick={() => suggest.mutate()}
        >
          ✨ {suggest.isPending ? t("ai.generating") : t("ai.suggestFields")}
        </button>
      </div>
      {suggest.isError && <p className="mb-2 text-sm text-red-600">{suggest.error.message}</p>}
      {suggestions && (
        <ul className="mb-3 flex flex-wrap gap-2">
          {suggestions.map((field, index) => (
            <li key={index} className="flex items-center gap-1 rounded-lg border px-2 py-1 text-sm">
              <span>
                {field.name}{" "}
                <span className="text-xs text-gray-500 dark:text-gray-400">· {field.kind}</span>
              </span>
              <button
                className="text-blue-600 hover:underline disabled:opacity-50"
                type="button"
                disabled={addSuggested.isPending}
                onClick={() => addSuggested.mutate(field)}
              >
                {t("ai.add")}
              </button>
            </li>
          ))}
          {suggestions.length === 0 && (
            <li className="text-sm text-gray-500 dark:text-gray-400">{t("ai.suggestNone")}</li>
          )}
        </ul>
      )}
      {suggest.data && <AiTierNote tier={suggest.data.tier} degraded={suggest.data.degraded} />}

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (description.trim()) formula.mutate();
        }}
      >
        <span className="text-sm text-gray-500">✨ {t("ai.formulaTitle")}</span>
        <input
          className="min-w-56 flex-1 rounded-lg border px-3 py-1.5 text-sm"
          placeholder={t("ai.formulaPlaceholder")}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
        <button
          className="rounded-lg border px-3 py-1.5 text-sm disabled:opacity-50"
          disabled={formula.isPending || !description.trim()}
          type="submit"
        >
          {formula.isPending ? t("ai.generating") : t("ai.generate")}
        </button>
      </form>
      {formula.isError && <p className="mt-1 text-sm text-red-600">{formula.error.message}</p>}
      {formula.data && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <code className="rounded bg-gray-100 px-2 py-1 dark:bg-gray-800">
            {formula.data.formula}
          </code>
          <input
            className="rounded-lg border px-2 py-1"
            placeholder={t("ai.formulaFieldName")}
            value={fieldName}
            onChange={(event) => setFieldName(event.target.value)}
          />
          <button
            className="rounded-lg bg-blue-600 px-3 py-1 text-white disabled:opacity-50"
            type="button"
            disabled={addCalculation.isPending}
            onClick={() => addCalculation.mutate()}
          >
            {t("ai.addCalculation")}
          </button>
          <AiTierNote tier={formula.data.tier} degraded={formula.data.degraded} />
        </div>
      )}
    </div>
  );
}
