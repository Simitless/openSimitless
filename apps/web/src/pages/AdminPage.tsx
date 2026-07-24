import { useQuery } from "@tanstack/react-query";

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

async function fetchJson<T>(path: string): Promise<T> {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${response.status}`);
  return response.json() as Promise<T>;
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

      <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500">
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
