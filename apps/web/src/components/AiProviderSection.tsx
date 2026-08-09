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

  // Only this workspace's OWN configuration pre-fills the form. When AI comes
  // from the platform, `status` describes the operator's provider — filling
  // the form with it would make "Save" adopt somebody else's model as this
  // workspace's config, with no key behind it, and break AI that was working.
  const own = status.data?.source === "workspace" ? status.data : undefined;
  const fromPlatform = status.data?.configured === true && status.data.source === "platform";

  const effectiveProvider = provider ?? own?.provider ?? "anthropic";
  const effectiveModel =
    model ?? own?.model ?? (effectiveProvider === "anthropic" ? "claude-sonnet-5" : "");
  const effectiveBaseUrl = baseUrl ?? own?.baseUrl ?? "";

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
      {fromPlatform && (
        <p className="mb-3 rounded-lg bg-blue-50 p-2 text-sm text-blue-800 dark:bg-blue-950/40 dark:text-blue-200">
          {t("ai.fromPlatform", { model: status.data?.model ?? "" })}
        </p>
      )}
      {own && (
        <p className="mb-3 text-sm text-green-700 dark:text-green-400">
          {t("ai.configured", { provider: own.provider ?? "", model: own.model ?? "" })}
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
          {/* Only offered when there is a workspace config to clear. On the
              platform's key it would be a button that does nothing. */}
          {own && (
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
