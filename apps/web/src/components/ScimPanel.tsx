import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";
import { useT } from "../i18n";

/**
 * B6 P2 — the workspace's SCIM directory connections.
 *
 * B6 P1 gave a deployment one IdP to sign in through. This is the other half
 * of running a directory: who is a member at all, and — the half that
 * actually matters — who has stopped being one. Sign-in already fails once
 * an account is disabled upstream, but the membership, and every screen that
 * lists colleagues, goes on saying they belong until somebody remembers to
 * remove them.
 *
 * The token is shown once, on creation, and never again: only its hash is
 * stored, so there is nothing to show later. That is worth a visible
 * explanation rather than a silent one — an admin who expects to come back
 * for it will otherwise paste nothing into their IdP and blame the feature.
 */
export default function ScimPanel({ workspaceId }: { workspaceId: string }) {
  const t = useT();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [defaultRole, setDefaultRole] = useState("member");
  /** The plaintext, held only until this admin navigates away. */
  const [fresh, setFresh] = useState<{ name: string; token: string } | null>(null);

  const connections = useQuery({
    queryKey: ["scim-connections", workspaceId],
    queryFn: () => api.scimConnections(workspaceId),
  });
  const refresh = () =>
    void queryClient.invalidateQueries({ queryKey: ["scim-connections", workspaceId] });

  const create = useMutation({
    mutationFn: () => api.createScimConnection(workspaceId, { name: name.trim(), defaultRole }),
    onSuccess: (created) => {
      setFresh({ name: created.name, token: created.token });
      setName("");
      refresh();
    },
  });
  const revoke = useMutation({
    mutationFn: (connectionId: string) => api.revokeScimConnection(workspaceId, connectionId),
    onSuccess: refresh,
  });

  const rows = connections.data ?? [];
  const scimUrl = `${window.location.origin}/api/scim/v2`;

  return (
    <section className="mt-6 rounded-lg border p-4" data-testid="scim-panel">
      <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
        {t("scim.title")}
      </h3>
      <p className="mb-3 text-xs text-gray-400">{t("scim.hint")}</p>
      <p className="mb-3 text-xs text-gray-500">
        {t("scim.endpoint")}{" "}
        <code className="rounded bg-gray-100 px-1 dark:bg-gray-800">{scimUrl}</code>
      </p>

      {fresh && (
        <div
          className="mb-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950"
          data-testid="scim-token"
        >
          <p className="mb-1 font-medium">{t("scim.tokenOnce", { name: fresh.name })}</p>
          <code className="block break-all rounded bg-white px-2 py-1 text-xs dark:bg-gray-900">
            {fresh.token}
          </code>
        </div>
      )}

      {rows.length === 0 && <p className="text-sm text-gray-400">{t("scim.empty")}</p>}
      <ul className="flex flex-col gap-2">
        {rows.map((connection) => (
          <li
            key={connection.id}
            className="flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-sm"
            data-testid="scim-connection"
          >
            <span className="font-medium">{connection.name}</span>
            <span className="text-xs text-gray-400">
              {t("scim.provisionsAs", { role: connection.defaultRole })} ·{" "}
              {connection.lastUsedAt
                ? t("scim.lastUsed", { when: new Date(connection.lastUsedAt).toLocaleString() })
                : t("scim.neverUsed")}
            </span>
            <button
              type="button"
              className="ml-auto text-xs text-gray-500 hover:text-red-600"
              onClick={() => {
                if (window.confirm(t("scim.revokeConfirm", { name: connection.name })))
                  revoke.mutate(connection.id);
              }}
            >
              {t("scim.revoke")}
            </button>
          </li>
        ))}
      </ul>

      <form
        className="mt-3 flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim()) create.mutate();
        }}
      >
        <input
          className="min-w-48 flex-1 rounded-lg border px-3 py-1.5 text-sm"
          placeholder={t("scim.namePlaceholder")}
          value={name}
          onChange={(event) => setName(event.target.value)}
          data-testid="scim-name"
        />
        <select
          className="rounded-lg border px-2 py-1.5 text-sm"
          value={defaultRole}
          onChange={(event) => setDefaultRole(event.target.value)}
          data-testid="scim-role"
        >
          <option value="viewer">{t("members.role.viewer")}</option>
          <option value="member">{t("members.role.member")}</option>
          <option value="admin">{t("members.role.admin")}</option>
        </select>
        <button
          type="submit"
          disabled={create.isPending}
          className="rounded-lg border px-3 py-1.5 text-sm disabled:opacity-50"
        >
          {t("scim.create")}
        </button>
      </form>
      {create.isError && <p className="mt-2 text-sm text-red-600">{create.error.message}</p>}
      {revoke.isError && <p className="mt-2 text-sm text-red-600">{revoke.error.message}</p>}
    </section>
  );
}
