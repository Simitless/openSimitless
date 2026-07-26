import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";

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
  const [rotatingId, setRotatingId] = useState<string | null>(null);
  const [rotateSecret, setRotateSecret] = useState("");

  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["credentials", workspaceId] });
  const create = useMutation({
    mutationFn: () => api.createCredential(workspaceId, name.trim(), secret),
    onSuccess: () => {
      setName("");
      setSecret("");
      refresh();
    },
  });
  const rotate = useMutation({
    mutationFn: (credentialId: string) => api.rotateCredential(workspaceId, credentialId, rotateSecret),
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
    <section className="mt-6 rounded-lg border p-4">
      <h3 className="mb-1 text-sm font-semibold uppercase tracking-wide text-gray-500">
        API credentials
      </h3>
      <p className="mb-3 text-sm text-gray-500">
        Keys for enrichment fields and connectors. Stored encrypted, never shown again after
        saving; reference one from a field's URL or headers as{" "}
        <code className="text-xs">{"{secret:NAME}"}</code>.
      </p>

      <ul className="mb-3 space-y-1">
        {(list.data ?? []).map((credential) => (
          <li key={credential.id} className="flex flex-wrap items-center gap-2 text-sm">
            <code className="rounded bg-gray-100 px-2 py-0.5">{credential.name}</code>
            <span className="font-mono text-xs text-gray-400">••••{credential.hint}</span>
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
                  className="text-xs text-red-500 hover:underline"
                  onClick={() => {
                    if (window.confirm(`Delete "${credential.name}"? Fields referencing it will fail to fetch.`))
                      remove.mutate(credential.id);
                  }}
                >
                  delete
                </button>
              </>
            )}
          </li>
        ))}
        {list.data?.length === 0 && <li className="text-sm text-gray-400">No credentials yet.</li>}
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
      </form>
      {create.isError && <p className="mt-1 text-sm text-red-600">{create.error.message}</p>}
      {rotate.isError && <p className="mt-1 text-sm text-red-600">{rotate.error.message}</p>}
    </section>
  );
}
