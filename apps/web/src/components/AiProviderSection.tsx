import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";
import { useT } from "../i18n";

/**
 * Workspace AI provider settings (M35, admin+). The key is write-only:
 * blank on save keeps the stored one, mirroring the per-app SMTP pattern.
 */
export default function AiProviderSection({ workspaceId }: { workspaceId: string }) {
  const t = useT();
  const queryClient = useQueryClient();
  const status = useQuery({
    queryKey: ["ai", workspaceId],
    queryFn: () => api.aiStatus(workspaceId),
  });

  const [provider, setProvider] = useState<string | null>(null);
  const [model, setModel] = useState<string | null>(null);
  const [baseUrl, setBaseUrl] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState("");

  const effectiveProvider = provider ?? status.data?.provider ?? "anthropic";
  const effectiveModel =
    model ?? status.data?.model ?? (effectiveProvider === "anthropic" ? "claude-sonnet-5" : "");
  const effectiveBaseUrl = baseUrl ?? status.data?.baseUrl ?? "";

  const save = useMutation({
    mutationFn: () =>
      api.setAiConfig(workspaceId, {
        provider: effectiveProvider,
        model: effectiveModel.trim(),
        baseUrl: effectiveBaseUrl.trim(),
        apiKey,
      }),
    onSuccess: () => {
      setApiKey("");
      void queryClient.invalidateQueries({ queryKey: ["ai", workspaceId] });
    },
  });
  const clear = useMutation({
    mutationFn: () => api.clearAiConfig(workspaceId),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["ai", workspaceId] }),
  });

  return (
    <section className="mt-6 rounded-lg border p-4">
      <h3 className="mb-2 font-semibold">✨ {t("ai.settingsTitle")}</h3>
      {status.data?.configured && (
        <p className="mb-3 text-sm text-green-700 dark:text-green-400">
          {t("ai.configured", {
            provider: status.data.provider ?? "",
            model: status.data.model ?? "",
          })}
        </p>
      )}
      <form
        className="grid gap-2 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (effectiveModel.trim()) save.mutate();
        }}
      >
        <label className="text-sm">
          {t("ai.provider")}
          <select
            className="mt-1 w-full rounded-lg border px-3 py-2"
            value={effectiveProvider}
            onChange={(event) => setProvider(event.target.value)}
          >
            <option value="anthropic">Anthropic</option>
            <option value="openai-compatible">OpenAI-compatible (OpenAI, Ollama, vLLM…)</option>
          </select>
        </label>
        <label className="text-sm">
          {t("ai.model")}
          <input
            className="mt-1 w-full rounded-lg border px-3 py-2"
            placeholder={effectiveProvider === "anthropic" ? "claude-sonnet-5" : "llama3.1"}
            value={effectiveModel}
            onChange={(event) => setModel(event.target.value)}
          />
        </label>
        <label className="text-sm">
          {t("ai.baseUrl")}
          <input
            className="mt-1 w-full rounded-lg border px-3 py-2"
            placeholder={
              effectiveProvider === "anthropic"
                ? "https://api.anthropic.com"
                : "http://localhost:11434/v1"
            }
            value={effectiveBaseUrl}
            onChange={(event) => setBaseUrl(event.target.value)}
          />
        </label>
        <label className="text-sm">
          {t("ai.apiKey")}
          <input
            className="mt-1 w-full rounded-lg border px-3 py-2"
            type="password"
            autoComplete="off"
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
          />
        </label>
        <div className="flex gap-2 sm:col-span-2">
          <button
            className="rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
            disabled={save.isPending || !effectiveModel.trim()}
            type="submit"
          >
            {t("ai.save")}
          </button>
          {status.data?.configured && (
            <button
              className="rounded-lg border px-4 py-2 text-red-600 disabled:opacity-50"
              disabled={clear.isPending}
              type="button"
              onClick={() => clear.mutate()}
            >
              {t("ai.clear")}
            </button>
          )}
        </div>
      </form>
      {save.isError && <p className="mt-2 text-sm text-red-600">{save.error.message}</p>}
      {save.isSuccess && <p className="mt-2 text-sm text-green-600">{t("wsSettings.saved")}</p>}
    </section>
  );
}
