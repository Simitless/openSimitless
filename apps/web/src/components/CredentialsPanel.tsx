import { HelpTip } from "@simitless/plugin-sdk/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";
import SettingsSection from "./SettingsSection";

/**
 * Workspace API credentials (for enrichment fields and connectors).
 *
 * Write-only by design: the server never returns a secret, so this panel can
 * only show the name, a ••••-hint, and offer rotate/delete. Configs reference
 * a credential as `{secret:NAME}` — the UI teaches that syntax here, because
 * this is the one screen where the name is chosen.
 */
export default function CredentialsPanel({ workspaceId }: { workspaceId: string }) {
  const queryClient = useQueryClient();
  const list = useQuery({
    queryKey: ["credentials", workspaceId],
    queryFn: () => api.listCredentials(workspaceId),
  });
  const [name, setName] = useState("");
  const [secret, setSecret] = useState("");
  const [extraSecrets, setExtraSecrets] = useState("");
  const [limitMax, setLimitMax] = useState("");
  const [limitWindow, setLimitWindow] = useState("60");
  const [strategy, setStrategy] = useState<"spill" | "roundrobin">("spill");
  const [rotatingId, setRotatingId] = useState<string | null>(null);
  const [rotateSecret, setRotateSecret] = useState("");

  const parsedExtras = extraSecrets
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
  const parsedLimit =
    limitMax.trim() !== "" && Number(limitMax) >= 1
      ? {
          max: Math.floor(Number(limitMax)),
          windowSeconds: Math.max(1, Math.floor(Number(limitWindow) || 60)),
          strategy,
        }
      : null;

  const refresh = () =>
    void queryClient.invalidateQueries({ queryKey: ["credentials", workspaceId] });
  const create = useMutation({
    mutationFn: () =>
      api.createCredential(workspaceId, {
        name: name.trim(),
        secret,
        ...(parsedExtras.length > 0 ? { extraSecrets: parsedExtras } : {}),
        ...(parsedLimit ? { rateLimit: parsedLimit } : {}),
      }),
    onSuccess: () => {
      setName("");
      setSecret("");
      setExtraSecrets("");
      setLimitMax("");
      refresh();
    },
  });
  const rotate = useMutation({
    mutationFn: (credentialId: string) =>
      api.updateCredential(workspaceId, credentialId, { secret: rotateSecret }),
    onSuccess: () => {
      setRotatingId(null);
      setRotateSecret("");
      refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (credentialId: string) => api.deleteCredential(workspaceId, credentialId),
    onSuccess: refresh,
  });

  return (
    <SettingsSection title="API credentials">
      <p className="mb-3 text-sm text-gray-500">
        Keys for enrichment fields and connectors. Stored encrypted, never shown again after saving;
        reference one from a field's URL or headers as{" "}
        <code className="text-xs">{"{secret:NAME}"}</code>.
      </p>

      <ul className="mb-3 space-y-1">
        {(list.data ?? []).map((credential) => (
          <li key={credential.id} className="flex flex-wrap items-center gap-2 text-sm">
            <code className="rounded bg-gray-100 px-2 py-0.5">{credential.name}</code>
            <span className="font-mono text-xs text-gray-500 dark:text-gray-400">
              ••••{credential.hint}
              {credential.extraHints.map((hint) => ` / ••••${hint}`).join("")}
            </span>
            {credential.rateLimit && (
              <span
                className="rounded bg-amber-50 px-1.5 py-0.5 text-[0.6875rem] text-amber-700"
                title={`At most ${credential.rateLimit.max} uses per key per ${credential.rateLimit.windowSeconds}s (${credential.rateLimit.strategy ?? "spill"}); extra requests queue.`}
              >
                {credential.keyCount} key{credential.keyCount > 1 ? "s" : ""} ·{" "}
                {credential.rateLimit.max}/{credential.rateLimit.windowSeconds}s
              </span>
            )}
            {rotatingId === credential.id ? (
              <>
                <input
                  type="password"
                  className="rounded border px-2 py-1 text-xs"
                  placeholder="new secret"
                  value={rotateSecret}
                  onChange={(event) => setRotateSecret(event.target.value)}
                />
                <button
                  type="button"
                  className="rounded border px-2 py-0.5 text-xs disabled:opacity-50"
                  disabled={rotate.isPending || rotateSecret === ""}
                  onClick={() => rotate.mutate(credential.id)}
                >
                  Save
                </button>
                <button
                  type="button"
                  className="text-xs text-gray-500 hover:underline"
                  onClick={() => {
                    setRotatingId(null);
                    setRotateSecret("");
                  }}
                >
                  cancel
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="text-xs text-blue-600 hover:underline"
                  title="Replace the secret; the name and every config using it stay unchanged"
                  onClick={() => setRotatingId(credential.id)}
                >
                  rotate
                </button>
                <button
                  type="button"
                  className="text-xs text-red-600 dark:text-red-400 hover:underline"
                  onClick={() => {
                    if (
                      window.confirm(
                        `Delete "${credential.name}"? Fields referencing it will fail to fetch.`,
                      )
                    )
                      remove.mutate(credential.id);
                  }}
                >
                  delete
                </button>
              </>
            )}
          </li>
        ))}
        {list.data?.length === 0 && (
          <li className="text-sm text-gray-500 dark:text-gray-400">No credentials yet.</li>
        )}
      </ul>

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim() && secret) create.mutate();
        }}
      >
        <input
          className="rounded-lg border px-3 py-1.5 font-mono text-sm uppercase"
          placeholder="NAME (e.g. INSEE_KEY)"
          value={name}
          onChange={(event) => setName(event.target.value.toUpperCase())}
        />
        <input
          type="password"
          className="rounded-lg border px-3 py-1.5 text-sm"
          placeholder="secret"
          autoComplete="off"
          value={secret}
          onChange={(event) => setSecret(event.target.value)}
        />
        <button
          className="rounded-lg border px-3 py-1.5 text-sm disabled:opacity-50"
          disabled={create.isPending}
          type="submit"
        >
          Add credential
        </button>
        <div className="w-full" />
        <textarea
          className="w-72 rounded-lg border px-3 py-1.5 font-mono text-xs"
          rows={2}
          placeholder={"additional keys for the same service,\none per line (optional)"}
          value={extraSecrets}
          onChange={(event) => setExtraSecrets(event.target.value)}
        />
        <label className="flex items-center gap-1 text-xs text-gray-500">
          max
          <input
            type="number"
            min={1}
            className="w-20 rounded-lg border px-2 py-1"
            placeholder="∞"
            value={limitMax}
            onChange={(event) => setLimitMax(event.target.value)}
          />
          per
          <input
            type="number"
            min={1}
            className="w-16 rounded-lg border px-2 py-1"
            value={limitWindow}
            onChange={(event) => setLimitWindow(event.target.value)}
          />
          s
          <select
            className="rounded-lg border px-1 py-1"
            value={strategy}
            aria-label="Key rotation strategy"
            onChange={(event) => setStrategy(event.target.value as "spill" | "roundrobin")}
          >
            <option value="spill">spill</option>
            <option value="roundrobin">round-robin</option>
          </select>
        </label>
        <HelpTip label="Help about rate limiting">
          <p>
            At most this many uses per key per window; requests beyond every key's allowance wait
            their turn instead of failing.
          </p>
          <p className="mt-1">
            <b>spill</b> — key 1 carries the load and the others absorb bursts. <b>round-robin</b> —
            spread evenly across keys.
          </p>
        </HelpTip>
      </form>
      {create.isError && <p className="mt-1 text-sm text-red-600">{create.error.message}</p>}
      {rotate.isError && <p className="mt-1 text-sm text-red-600">{rotate.error.message}</p>}
    </SettingsSection>
  );
}
