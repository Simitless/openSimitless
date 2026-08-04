import { HelpTip } from "@simitless/plugin-sdk/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

interface AdminStats {
  users: number;
  workspaces: number;
  applications: number;
  entries: number;
  emailsSent: number;
  quota: number | null;
  storage: string;
  locks: string;
  monitoring: string;
}

interface AdminAction {
  id: string;
  userId: string | null;
  workspaceId: string | null;
  kind: string;
  detail: Record<string, unknown>;
  at: string;
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? `${response.status}`);
  }
  return response.json() as Promise<T>;
}

interface AdminUser {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  locale: string;
  createdAt: string;
  workspaceCount: number;
  /** B23 P2: excluded from the dormant-account sweep. */
  undeletable?: boolean;
  dormantNotifiedAt?: string | null;
}

interface AdminWorkspace {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
  memberCount: number;
  entryCount: number;
  quotaEntries: number | null;
  lastBackupAt: string | null;
  lastBackupStatus: "ok" | "error" | null;
}

interface AdminError {
  id: string;
  method: string;
  path: string;
  message: string;
  stack: string | null;
  userId: string | null;
  at: string;
}

interface AdminWebhookCall {
  id: string;
  workspaceId: string;
  appId: string;
  workflowName: string;
  url: string;
  status: number | null;
  error: string | null;
  at: string;
}

/** B26 ops screens: server error log + webhook call log. */
function OpsSections() {
  const queryClient = useQueryClient();
  const [openStack, setOpenStack] = useState<string | null>(null);
  const errors = useQuery({
    queryKey: ["admin", "errors"],
    queryFn: () => fetchJson<AdminError[]>("/api/admin/errors"),
  });
  const webhooks = useQuery({
    queryKey: ["admin", "webhooks"],
    queryFn: () => fetchJson<AdminWebhookCall[]>("/api/admin/webhook-logs"),
  });
  const clearErrors = useMutation({
    mutationFn: () => fetchJson<{ deleted: number }>("/api/admin/errors", { method: "DELETE" }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["admin", "errors"] }),
  });
  const clearWebhooks = useMutation({
    mutationFn: () =>
      fetchJson<{ deleted: number }>("/api/admin/webhook-logs", { method: "DELETE" }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["admin", "webhooks"] }),
  });

  return (
    <>
      <div className="mb-2 mt-8 flex items-baseline justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
          Server errors
        </h3>
        {(errors.data?.length ?? 0) > 0 && (
          <button
            className="text-sm text-red-500 hover:underline"
            type="button"
            disabled={clearErrors.isPending}
            onClick={() => clearErrors.mutate()}
          >
            Clear
          </button>
        )}
      </div>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs uppercase tracking-wide text-gray-400">
              <th className="px-3 py-2">When</th>
              <th className="px-3 py-2">Request</th>
              <th className="px-3 py-2">Message</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {(errors.data ?? []).map((error) => (
              <tr key={error.id} className="align-top">
                <td className="whitespace-nowrap px-3 py-2 text-gray-400">
                  {new Date(error.at).toLocaleString()}
                </td>
                <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">
                  {error.method} {error.path}
                </td>
                <td className="px-3 py-2">
                  {error.message}
                  {error.stack && (
                    <>
                      {" "}
                      <button
                        className="text-xs text-blue-600 hover:underline"
                        type="button"
                        onClick={() =>
                          setOpenStack((current) => (current === error.id ? null : error.id))
                        }
                      >
                        {openStack === error.id ? "hide stack" : "stack"}
                      </button>
                      {openStack === error.id && (
                        <pre className="mt-1 overflow-x-auto rounded bg-gray-50 p-2 text-xs text-gray-600">
                          {error.stack}
                        </pre>
                      )}
                    </>
                  )}
                </td>
              </tr>
            ))}
            {errors.data?.length === 0 && (
              <tr>
                <td className="px-3 py-3 text-gray-400" colSpan={3}>
                  No server errors recorded. Good.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mb-2 mt-8 flex items-baseline justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
          Webhook calls
        </h3>
        {(webhooks.data?.length ?? 0) > 0 && (
          <button
            className="text-sm text-red-500 hover:underline"
            type="button"
            disabled={clearWebhooks.isPending}
            onClick={() => clearWebhooks.mutate()}
          >
            Clear
          </button>
        )}
      </div>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs uppercase tracking-wide text-gray-400">
              <th className="px-3 py-2">When</th>
              <th className="px-3 py-2">Workflow</th>
              <th className="px-3 py-2">URL</th>
              <th className="px-3 py-2">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {(webhooks.data ?? []).map((call) => (
              <tr key={call.id}>
                <td className="whitespace-nowrap px-3 py-2 text-gray-400">
                  {new Date(call.at).toLocaleString()}
                </td>
                <td className="px-3 py-2">{call.workflowName}</td>
                <td className="max-w-64 truncate px-3 py-2 font-mono text-xs">{call.url}</td>
                <td className="px-3 py-2">
                  {call.error ? (
                    <span className="text-red-600" title={call.error}>
                      {call.status ?? "error"}
                    </span>
                  ) : (
                    <span className="text-green-700">{call.status}</span>
                  )}
                </td>
              </tr>
            ))}
            {webhooks.data?.length === 0 && (
              <tr>
                <td className="px-3 py-3 text-gray-400" colSpan={4}>
                  No webhook calls logged.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** Self-hosted management (M30): accounts, workspaces, per-workspace quotas. */
function ManagementSections() {
  const queryClient = useQueryClient();
  const users = useQuery({
    queryKey: ["admin", "users"],
    queryFn: () => fetchJson<AdminUser[]>("/api/admin/users"),
  });
  const workspaces = useQuery({
    queryKey: ["admin", "workspaces"],
    queryFn: () => fetchJson<AdminWorkspace[]>("/api/admin/workspaces"),
  });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["admin"] });
  const deleteUser = useMutation({
    mutationFn: (userId: string) =>
      fetchJson<{ ok: boolean }>(`/api/admin/users/${userId}`, { method: "DELETE" }),
    onSuccess: () => void invalidate(),
  });
  const deleteWorkspace = useMutation({
    mutationFn: (workspaceId: string) =>
      fetchJson<{ ok: boolean }>(`/api/admin/workspaces/${workspaceId}`, { method: "DELETE" }),
    onSuccess: () => void invalidate(),
  });
  const protect = useMutation({
    mutationFn: ({ userId, undeletable }: { userId: string; undeletable: boolean }) =>
      fetchJson<{ ok: boolean }>(`/api/admin/users/${userId}/protect`, {
        method: "PATCH",
        body: JSON.stringify({ undeletable }),
      }),
    onSuccess: () => void invalidate(),
  });
  const setQuota = useMutation({
    mutationFn: ({
      workspaceId,
      quotaEntries,
    }: {
      workspaceId: string;
      quotaEntries: number | null;
    }) =>
      fetchJson<{ ok: boolean }>(`/api/admin/workspaces/${workspaceId}/quota`, {
        method: "PATCH",
        body: JSON.stringify({ quotaEntries }),
      }),
    onSuccess: () => void invalidate(),
  });
  const [quotaDrafts, setQuotaDrafts] = useState<Record<string, string>>({});
  const anyError = deleteUser.error ?? deleteWorkspace.error ?? setQuota.error ?? protect.error;

  return (
    <>
      <h3 className="mb-2 mt-8 text-sm font-semibold uppercase tracking-wide text-gray-500">
        Workspaces
      </h3>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs uppercase tracking-wide text-gray-400">
              <th className="px-3 py-2">Name</th>
              <th className="px-3 py-2">Members</th>
              <th className="px-3 py-2">Entries</th>
              <th className="px-3 py-2">Last backup</th>
              <th className="px-3 py-2">Quota override</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {(workspaces.data ?? []).map((workspace) => (
              <tr key={workspace.id}>
                <td className="px-3 py-2 font-medium">{workspace.name}</td>
                <td className="px-3 py-2 tabular-nums">{workspace.memberCount}</td>
                <td className="px-3 py-2 tabular-nums">{workspace.entryCount}</td>
                <td className="px-3 py-2 text-xs">
                  {workspace.lastBackupAt ? (
                    <span
                      className={
                        workspace.lastBackupStatus === "ok" ? "text-gray-500" : "text-red-600"
                      }
                    >
                      {new Date(workspace.lastBackupAt).toLocaleString()}
                      {workspace.lastBackupStatus !== "ok" && " (failed)"}
                    </span>
                  ) : (
                    <span className="text-gray-300">never</span>
                  )}
                </td>
                <td className="px-3 py-2">
                  <input
                    className="w-24 rounded border px-2 py-1 tabular-nums"
                    type="number"
                    min={0}
                    placeholder="default"
                    value={quotaDrafts[workspace.id] ?? workspace.quotaEntries ?? ""}
                    onChange={(event) =>
                      setQuotaDrafts((previous) => ({
                        ...previous,
                        [workspace.id]: event.target.value,
                      }))
                    }
                    onBlur={(event) => {
                      const raw = event.target.value.trim();
                      const next = raw === "" ? null : Number(raw);
                      if (next !== (workspace.quotaEntries ?? null))
                        setQuota.mutate({ workspaceId: workspace.id, quotaEntries: next });
                    }}
                  />
                </td>
                <td className="px-3 py-2 text-right">
                  <button
                    className="text-red-500 hover:underline"
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Delete workspace "${workspace.name}" and ALL its data?`))
                        deleteWorkspace.mutate(workspace.id);
                    }}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 className="mb-2 mt-8 text-sm font-semibold uppercase tracking-wide text-gray-500">
        Users
      </h3>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs uppercase tracking-wide text-gray-400">
              <th className="px-3 py-2">Name</th>
              <th className="px-3 py-2">Email</th>
              <th className="px-3 py-2">Locale</th>
              <th className="px-3 py-2">Workspaces</th>
              <th className="px-3 py-2">Since</th>
              <th className="px-3 py-2">
                <span className="flex items-center gap-1">
                  Protected
                  <HelpTip label="Help about protected accounts">
                    Protected accounts are never swept by the dormant-account cycle.
                  </HelpTip>
                </span>
              </th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {(users.data ?? []).map((user) => (
              <tr key={user.id}>
                <td className="px-3 py-2 font-medium">{user.name || "—"}</td>
                <td className="px-3 py-2">
                  {user.email}
                  {!user.emailVerified && (
                    <span className="ml-1 text-xs text-amber-600">unverified</span>
                  )}
                  {user.dormantNotifiedAt && (
                    <span
                      className="ml-1 text-xs text-orange-600"
                      title={`Dormancy warning sent ${new Date(user.dormantNotifiedAt).toLocaleDateString()}`}
                    >
                      dormant
                    </span>
                  )}
                </td>
                <td className="px-3 py-2">{user.locale}</td>
                <td className="px-3 py-2 tabular-nums">{user.workspaceCount}</td>
                <td className="whitespace-nowrap px-3 py-2 text-gray-400">
                  {new Date(user.createdAt).toLocaleDateString()}
                </td>
                <td className="px-3 py-2">
                  <input
                    type="checkbox"
                    checked={user.undeletable === true}
                    onChange={(event) =>
                      protect.mutate({ userId: user.id, undeletable: event.target.checked })
                    }
                  />
                </td>
                <td className="px-3 py-2 text-right">
                  <button
                    className="text-red-500 hover:underline"
                    type="button"
                    onClick={() => {
                      if (
                        window.confirm(
                          `Delete the account ${user.email}? Sole-member workspaces are purged with it.`,
                        )
                      )
                        deleteUser.mutate(user.id);
                    }}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {anyError && <p className="mt-2 text-sm text-red-600">{anyError.message}</p>}
    </>
  );
}

/** Platform admin dashboard (ADMIN_EMAILS): stats + activity feed. */
export default function AdminPage() {
  const stats = useQuery({
    queryKey: ["admin", "stats"],
    queryFn: () => fetchJson<AdminStats>("/api/admin/stats"),
    retry: false,
  });
  const activity = useQuery({
    queryKey: ["admin", "activity"],
    queryFn: () => fetchJson<AdminAction[]>("/api/admin/activity"),
    retry: false,
    enabled: stats.isSuccess,
  });

  if (stats.isError)
    return (
      <p className="text-red-600">
        Platform admin only — add your email to ADMIN_EMAILS on the server.
      </p>
    );
  if (!stats.data) return <p className="text-gray-400">Loading…</p>;

  const cards: [string, string | number][] = [
    ["Users", stats.data.users],
    ["Workspaces", stats.data.workspaces],
    ["Apps", stats.data.applications],
    ["Entries", stats.data.entries],
    ["Emails sent", stats.data.emailsSent],
    ["Entry quota", stats.data.quota ?? "unlimited"],
    ["Storage", stats.data.storage],
    ["Locks", stats.data.locks],
    ["Monitoring", stats.data.monitoring],
  ];

  return (
    <div className="mx-auto max-w-4xl">
      <h2 className="mb-6 text-xl font-semibold">Platform administration</h2>

      <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {cards.map(([label, value]) => (
          <div key={label} className="rounded-lg border p-4">
            <p className="text-xs uppercase tracking-wide text-gray-400">{label}</p>
            <p className="mt-1 text-2xl font-semibold">{value}</p>
          </div>
        ))}
      </div>

      <ManagementSections />

      <OpsSections />

      <h3 className="mb-2 mt-8 text-sm font-semibold uppercase tracking-wide text-gray-500">
        Recent activity
      </h3>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs uppercase tracking-wide text-gray-400">
              <th className="px-3 py-2">When</th>
              <th className="px-3 py-2">Action</th>
              <th className="px-3 py-2">Detail</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {(activity.data ?? []).map((action) => (
              <tr key={action.id}>
                <td className="whitespace-nowrap px-3 py-2 text-gray-400">
                  {new Date(action.at).toLocaleString()}
                </td>
                <td className="px-3 py-2 font-medium">{action.kind}</td>
                <td className="px-3 py-2 text-gray-500">{JSON.stringify(action.detail)}</td>
              </tr>
            ))}
            {activity.data?.length === 0 && (
              <tr>
                <td className="px-3 py-3 text-gray-400" colSpan={3}>
                  No recorded activity.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
