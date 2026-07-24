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
}

interface AdminWorkspace {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
  memberCount: number;
  entryCount: number;
  quotaEntries: number | null;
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
  const setQuota = useMutation({
    mutationFn: ({ workspaceId, quotaEntries }: { workspaceId: string; quotaEntries: number | null }) =>
      fetchJson<{ ok: boolean }>(`/api/admin/workspaces/${workspaceId}/quota`, {
        method: "PATCH",
        body: JSON.stringify({ quotaEntries }),
      }),
    onSuccess: () => void invalidate(),
  });
  const [quotaDrafts, setQuotaDrafts] = useState<Record<string, string>>({});
  const anyError = deleteUser.error ?? deleteWorkspace.error ?? setQuota.error;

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
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {(users.data ?? []).map((user) => (
              <tr key={user.id}>
                <td className="px-3 py-2 font-medium">{user.name || "—"}</td>
                <td className="px-3 py-2">
                  {user.email}
                  {!user.emailVerified && <span className="ml-1 text-xs text-amber-600">unverified</span>}
                </td>
                <td className="px-3 py-2">{user.locale}</td>
                <td className="px-3 py-2 tabular-nums">{user.workspaceCount}</td>
                <td className="whitespace-nowrap px-3 py-2 text-gray-400">
                  {new Date(user.createdAt).toLocaleDateString()}
                </td>
                <td className="px-3 py-2 text-right">
                  <button
                    className="text-red-500 hover:underline"
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Delete the account ${user.email}? Sole-member workspaces are purged with it.`))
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

      <div className="mb-8">
        <button
          className="rounded-lg border px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-50"
          type="button"
          onClick={() => {
            void fetch("/api/admin/webhook-logs", { method: "DELETE" })
              .then((response) => response.json())
              .then((result: { deleted: number }) =>
                window.alert(`${result.deleted} webhook log rows deleted`),
              );
          }}
        >
          Clear webhook logs
        </button>
      </div>

      <ManagementSections />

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
