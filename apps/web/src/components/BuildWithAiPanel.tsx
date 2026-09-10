import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { api, OBJECT_KIND, type AppDefinition } from "../api";
import { useT } from "../i18n";
import AiTierNote from "./AiTierNote";

/** Schema preview of a generated definition — nothing exists server-side yet. */
function DefinitionPreview({ definition }: { definition: AppDefinition }) {
  const t = useT();
  const tables = definition.types.filter((node) => node.kind === OBJECT_KIND);
  const fieldsOf = (tableId: string) =>
    definition.types.filter((node) => node.parentId === tableId && node.kind !== OBJECT_KIND);
  const renderTable = (table: AppDefinition["types"][number], depth: number) => (
    <div key={table.id} className={depth > 0 ? "ml-4 mt-2" : "mt-2"}>
      <p className="font-medium">
        {depth > 0 && <span className="text-gray-500 dark:text-gray-400">↳ </span>}
        {table.name}
        <span className="ml-2 text-xs text-gray-500 dark:text-gray-400">
          {fieldsOf(table.id).length} {t("ai.fields")}
        </span>
      </p>
      <ul className="ml-4 list-disc text-sm text-gray-600 dark:text-gray-300">
        {fieldsOf(table.id).map((field) => (
          <li key={field.id}>
            {field.name}{" "}
            <span className="text-xs text-gray-500 dark:text-gray-400">· {field.kind}</span>
          </li>
        ))}
      </ul>
      {tables
        .filter((child) => child.parentId === table.id)
        .map((child) => renderTable(child, depth + 1))}
    </div>
  );
  return (
    <div>
      <p className="font-semibold">
        {definition.icon && <span className="mr-1">{definition.icon}</span>}
        {definition.name}
      </p>
      {tables.filter((table) => table.parentId === null).map((table) => renderTable(table, 0))}
    </div>
  );
}

export default function BuildWithAiPanel({
  workspaceId,
  isAdmin,
}: {
  workspaceId: string;
  isAdmin: boolean;
}) {
  const t = useT();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const status = useQuery({
    queryKey: ["ai", workspaceId],
    queryFn: () => api.aiStatus(workspaceId),
  });

  const [prompt, setPrompt] = useState("");
  const [definition, setDefinition] = useState<AppDefinition | null>(null);
  const generate = useMutation({
    mutationFn: () => api.aiGenerateApp(workspaceId, prompt.trim()),
    onSuccess: (result) => setDefinition(result.definition),
  });
  const create = useMutation({
    mutationFn: () => api.importApplication(workspaceId, definition),
    onSuccess: (application) => {
      setDefinition(null);
      setPrompt("");
      void queryClient.invalidateQueries({ queryKey: ["applications", workspaceId] });
      void navigate({
        to: "/w/$workspaceId/a/$appId",
        params: { workspaceId, appId: application.id },
      });
    },
  });

  return (
    <section className="mt-6 rounded-lg border p-4">
      <h3 className="mb-2 font-semibold">✨ {t("ai.buildTitle")}</h3>
      {status.data && !status.data.configured ? (
        <p className="text-sm text-gray-500">
          {t("ai.notConfigured")}{" "}
          {isAdmin && (
            <Link
              className="text-blue-600 hover:underline"
              to="/w/$workspaceId/settings"
              params={{ workspaceId }}
            >
              {t("ai.configureLink")}
            </Link>
          )}
        </p>
      ) : (
        <>
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (prompt.trim()) generate.mutate();
            }}
          >
            <input
              className="flex-1 rounded-lg border px-3 py-2"
              placeholder={t("ai.promptPlaceholder")}
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
            />
            <button
              className="rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
              disabled={generate.isPending || !prompt.trim()}
              type="submit"
            >
              {generate.isPending ? t("ai.generating") : t("ai.generate")}
            </button>
          </form>
          {generate.isError && (
            <p className="mt-2 text-sm text-red-600">{generate.error.message}</p>
          )}
          {definition && (
            <div className="mt-3 rounded-lg border border-blue-200 bg-blue-50 p-3 dark:border-blue-900 dark:bg-blue-950">
              <p className="mb-1 text-xs uppercase tracking-wide text-gray-500">
                {t("ai.previewTitle")} — {t("ai.previewHint")}
              </p>
              <DefinitionPreview definition={definition} />
              <AiTierNote tier={generate.data?.tier} degraded={generate.data?.degraded} />
              <div className="mt-3 flex gap-2">
                <button
                  className="rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
                  disabled={create.isPending}
                  type="button"
                  onClick={() => create.mutate()}
                >
                  {t("ai.create")}
                </button>
                <button
                  className="rounded-lg border px-4 py-2"
                  type="button"
                  onClick={() => setDefinition(null)}
                >
                  {t("ai.discard")}
                </button>
              </div>
              {create.isError && (
                <p className="mt-2 text-sm text-red-600">{create.error.message}</p>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
