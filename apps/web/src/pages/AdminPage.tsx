import { HelpTip } from "@simitless/plugin-sdk/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { formatBytes } from "../formatBytes";

/** `GET /api/admin/readiness` — see `modules/readiness.ts` for the three states. */
interface ReadinessReport {
  checks: {
    id: string;
    title: string;
    state: "ready" | "notReady" | "decide";
    detail: string;
    docs?: string;
  }[];
  summary: { ready: number; notReady: number; decide: number; blocking: string[] };
}

type ActivationStepKey = "app" | "record" | "invite" | "returned";

/** `GET /api/admin/activation` — see `modules/activation.ts` for the meaning. */
interface ActivationReport {
  window: number;
  /** Accounts in the window, before the row cap — see `truncated`. */
  cohort: number;
  truncated: boolean;
  rows: {
    userId: string;
    email: string;
    signedUpAt: string;
    reached: Record<ActivationStepKey, string | null>;
    firstAppFrom: "template" | "scratch" | null;
  }[];
  funnel: {
    signedUp: number;
    reached: Record<ActivationStepKey, number>;
    medianHoursTo: Record<ActivationStepKey, number | null>;
    firstAppFromTemplate: number;
    firstAppFromScratch: number;
  };
}

interface AdminStats {
  users: number;
  workspaces: number;
  applications: number;
  entries: number;
  emailsSent: number;
  quota: number | null;
  /** Which driver — "local" or "s3". */
  storage: string;
  storageBytes: number;
  storageObjects: number;
  bandwidthBytesThisMonth: number;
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
  storageBytes: number;
  /** Null when the figure has never been checked against the store. */
  storageMeasuredAt: string | null;
  /** Egress month-to-date, UTC. */
  bandwidthBytesThisMonth: number;
  quotaStorageMb: number | null;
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

interface ServerStatus {
  cpu: {
    utilization: number | null;
    cores: number;
    coresSource: "cgroup" | "host";
    loadAvg: [number, number, number];
    windowMs: number;
  };
  memory: {
    limitBytes: number;
    usedBytes: number;
    limitSource: "cgroup" | "host";
    processRssBytes: number;
    heapUsedBytes: number;
    heapTotalBytes: number;
  };
  uptime: { systemSeconds: number; processSeconds: number };
  versions: { node: string; v8: string; platform: string; arch: string };
}

interface AdminSessions {
  counts: {
    connections: number;
    connectedUsers: number;
    multiDevice: number;
    signedIn: number;
    signedInAway: number;
  };
  sessions: {
    id: string;
    userId: string;
    name: string;
    email: string;
    ipAddress: string | null;
    userAgent: string | null;
    createdAt: string;
    updatedAt: string;
    expiresAt: string;
    connections: number;
    connectedSince: string | null;
  }[];
}

const gigabytes = (bytes: number) => `${(bytes / 1024 ** 3).toFixed(2)} GB`;

/** Whole units, largest first — "3d 4h", "12m". Uptime does not need seconds. */
function duration(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

/**
 * B32 live-ops: what the machine is doing and who is on it. Both poll, because
 * a status screen that needs a manual refresh is a status screen you stop
 * trusting; 5s matches how fast either number meaningfully moves.
 */
function LiveOpsSections() {
  const server = useQuery({
    queryKey: ["admin", "server"],
    queryFn: () => fetchJson<ServerStatus>("/api/admin/server"),
    refetchInterval: 5000,
  });
  const sessions = useQuery({
    queryKey: ["admin", "sessions"],
    queryFn: () => fetchJson<AdminSessions>("/api/admin/sessions"),
    refetchInterval: 5000,
  });

  const status = server.data;
  const memoryPercent = status ? (status.memory.usedBytes / status.memory.limitBytes) * 100 : 0;

  return (
    <>
      <h3 className="mb-2 mt-8 flex items-center gap-1 text-sm font-semibold uppercase tracking-wide text-gray-500">
        Server status
        <HelpTip label="Help about server status">
          Memory and CPU are read from the container's cgroup limits where there are any, so the
          numbers are the ones this process is actually held to rather than the whole machine's.
          Load average is always the host's — a container cannot measure its own.
        </HelpTip>
      </h3>
      {status ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="server-status">
          <div className="rounded-lg border p-4">
            <p className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">CPU</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">
              {status.cpu.utilization === null
                ? "—"
                : `${(status.cpu.utilization * 100).toFixed(1)}%`}
            </p>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {status.cpu.cores.toFixed(status.cpu.cores % 1 === 0 ? 0 : 1)} cores
              {status.cpu.coresSource === "cgroup" && " (limit)"}
            </p>
          </div>
          <div className="rounded-lg border p-4">
            <p className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
              Memory
            </p>
            <p
              className={`mt-1 text-2xl font-semibold tabular-nums ${
                memoryPercent > 90 ? "text-red-600" : ""
              }`}
            >
              {memoryPercent.toFixed(0)}%
            </p>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {gigabytes(status.memory.usedBytes)} of {gigabytes(status.memory.limitBytes)}{" "}
              {status.memory.limitSource === "cgroup" ? "(cgroup)" : "(host)"}
            </p>
          </div>
          <div className="rounded-lg border p-4">
            <p className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
              Load average
            </p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">
              {status.cpu.loadAvg[0].toFixed(2)}
            </p>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {status.cpu.loadAvg[1].toFixed(2)} · {status.cpu.loadAvg[2].toFixed(2)}
            </p>
          </div>
          <div className="rounded-lg border p-4">
            <p className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
              Uptime
            </p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">
              {duration(status.uptime.processSeconds)}
            </p>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              host {duration(status.uptime.systemSeconds)}
            </p>
          </div>
        </div>
      ) : (
        <p className="text-sm text-gray-500 dark:text-gray-400">Reading…</p>
      )}
      {status && (
        <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
          Node {status.versions.node} · V8 {status.versions.v8} · {status.versions.platform}/
          {status.versions.arch} · heap {gigabytes(status.memory.heapUsedBytes)} of{" "}
          {gigabytes(status.memory.heapTotalBytes)} · RSS {gigabytes(status.memory.processRssBytes)}
        </p>
      )}

      <h3 className="mb-2 mt-8 flex items-center gap-1 text-sm font-semibold uppercase tracking-wide text-gray-500">
        Sessions
        <HelpTip label="Help about sessions">
          Connected means a websocket is open — the app is on somebody's screen. Signed in counts
          unexpired sessions, whether or not a tab is open. The difference is people who are signed
          in but away.
        </HelpTip>
      </h3>
      {sessions.data && (
        <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-5" data-testid="session-counts">
          {(
            [
              ["Connections", sessions.data.counts.connections],
              ["Connected users", sessions.data.counts.connectedUsers],
              ["Multi-device", sessions.data.counts.multiDevice],
              ["Signed in", sessions.data.counts.signedIn],
              ["Away", sessions.data.counts.signedInAway],
            ] as [string, number][]
          ).map(([label, value]) => (
            <div key={label} className="rounded-lg border p-3">
              <p className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {label}
              </p>
              <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
            </div>
          ))}
        </div>
      )}
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
              <th className="px-3 py-2">Who</th>
              <th className="px-3 py-2">State</th>
              <th className="px-3 py-2">IP</th>
              <th className="px-3 py-2">Device</th>
              <th className="px-3 py-2">Last seen</th>
            </tr>
          </thead>
          <tbody className="divide-y" data-testid="session-list">
            {(sessions.data?.sessions ?? []).map((session) => (
              <tr key={session.id}>
                <td className="px-3 py-2">
                  <span className="font-medium">{session.name || "—"}</span>
                  <span className="ml-1 text-xs text-gray-500 dark:text-gray-400">
                    {session.email}
                  </span>
                </td>
                <td className="whitespace-nowrap px-3 py-2">
                  {session.connections > 0 ? (
                    <span className="text-green-700">
                      connected
                      {session.connections > 1 && ` ×${session.connections}`}
                    </span>
                  ) : (
                    <span className="text-gray-500 dark:text-gray-400">away</span>
                  )}
                </td>
                <td className="px-3 py-2 font-mono text-xs">{session.ipAddress ?? "—"}</td>
                <td className="max-w-64 truncate px-3 py-2 text-xs text-gray-500">
                  {session.userAgent ?? "—"}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-gray-500 dark:text-gray-400">
                  {new Date(session.updatedAt).toLocaleString()}
                </td>
              </tr>
            ))}
            {sessions.data?.sessions.length === 0 && (
              <tr>
                <td className="px-3 py-3 text-gray-500 dark:text-gray-400" colSpan={5}>
                  Nobody is signed in.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

interface MetricSummary {
  p50: number | null;
  p75: number | null;
  p95: number | null;
  count: number;
}

interface TimingReport {
  since: string;
  days: number;
  rankBy: string;
  samples: number;
  truncated: boolean;
  signedInShare: number | null;
  routes: {
    route: string;
    samples: number;
    metrics: Record<string, MetricSummary>;
  }[];
}

const TIMING_COLUMNS: [string, string][] = [
  ["ttfbMs", "TTFB"],
  ["responseMs", "Response"],
  ["domCompleteMs", "DOM"],
  ["loadCompleteMs", "Load"],
];

const millis = (value: number | null) => (value === null ? "—" : `${value} ms`);

/**
 * B32 perf archive: what real browsers measured, as percentiles per route.
 * Legacy listed the raw rows, which answers nothing — "is it slow" is a
 * percentile question, and a mean hides exactly the tail people complain about.
 */
function PerfSection() {
  const [days, setDays] = useState(7);
  const report = useQuery({
    queryKey: ["admin", "page-timings", days],
    queryFn: () => fetchJson<TimingReport>(`/api/admin/page-timings?days=${days}`),
  });

  return (
    <>
      <div className="mb-2 mt-8 flex items-baseline justify-between">
        <h3 className="flex items-center gap-1 text-sm font-semibold uppercase tracking-wide text-gray-500">
          Page load times
          <HelpTip label="Help about page load times">
            Measured by real browsers on real connections, not by a synthetic check. p95 is the slow
            tail — the experience one visitor in twenty gets, and the one people describe when they
            say the app feels slow. Paths are stored as route patterns, so a timing says which
            screen was slow and never whose data was on it.
          </HelpTip>
        </h3>
        <label className="text-sm text-gray-500">
          <span className="sr-only">Window</span>
          <select
            className="rounded border px-2 py-1"
            value={days}
            onChange={(event) => setDays(Number(event.target.value))}
          >
            <option value={1}>Last day</option>
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
        </label>
      </div>
      {report.data && report.data.samples > 0 && (
        <p className="mb-2 text-xs text-gray-500 dark:text-gray-400">
          {report.data.samples} page load{report.data.samples === 1 ? "" : "s"}
          {report.data.signedInShare !== null &&
            ` · ${Math.round(report.data.signedInShare * 100)}% signed in`}
          {report.data.truncated && " · sample capped, showing the most recent"}
        </p>
      )}
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
              <th className="px-3 py-2">Route</th>
              <th className="px-3 py-2">Loads</th>
              {TIMING_COLUMNS.map(([key, label]) => (
                <th key={key} className="px-3 py-2">
                  {label} p50 / p95
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y" data-testid="timing-report">
            {(report.data?.routes ?? []).map((entry) => (
              <tr key={entry.route}>
                <td className="px-3 py-2 font-mono text-xs">{entry.route}</td>
                <td className="px-3 py-2 tabular-nums">{entry.samples}</td>
                {TIMING_COLUMNS.map(([key]) => {
                  const summary = entry.metrics[key];
                  return (
                    <td key={key} className="whitespace-nowrap px-3 py-2 tabular-nums">
                      {millis(summary?.p50 ?? null)}
                      <span className="text-gray-300"> / </span>
                      <span className={(summary?.p95 ?? 0) > 3000 ? "text-red-600" : ""}>
                        {millis(summary?.p95 ?? null)}
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
            {report.data?.routes.length === 0 && (
              <tr>
                <td
                  className="px-3 py-3 text-gray-500 dark:text-gray-400"
                  colSpan={2 + TIMING_COLUMNS.length}
                >
                  No page loads recorded in this window yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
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
            className="text-sm text-red-600 dark:text-red-400 hover:underline"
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
            <tr className="border-b text-left text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
              <th className="px-3 py-2">When</th>
              <th className="px-3 py-2">Request</th>
              <th className="px-3 py-2">Message</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {(errors.data ?? []).map((error) => (
              <tr key={error.id} className="align-top">
                <td className="whitespace-nowrap px-3 py-2 text-gray-500 dark:text-gray-400">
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
                <td className="px-3 py-3 text-gray-500 dark:text-gray-400" colSpan={3}>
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
            className="text-sm text-red-600 dark:text-red-400 hover:underline"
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
            <tr className="border-b text-left text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
              <th className="px-3 py-2">When</th>
              <th className="px-3 py-2">Workflow</th>
              <th className="px-3 py-2">URL</th>
              <th className="px-3 py-2">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {(webhooks.data ?? []).map((call) => (
              <tr key={call.id}>
                <td className="whitespace-nowrap px-3 py-2 text-gray-500 dark:text-gray-400">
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
                <td className="px-3 py-3 text-gray-500 dark:text-gray-400" colSpan={4}>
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
      quotaStorageMb,
    }: {
      workspaceId: string;
      quotaEntries: number | null;
      quotaStorageMb?: number | null;
    }) =>
      fetchJson<{ ok: boolean }>(`/api/admin/workspaces/${workspaceId}/quota`, {
        method: "PATCH",
        // `quotaStorageMb` is omitted rather than sent as null when it is not
        // being edited: null clears the override, and editing the entry quota
        // must not silently lift somebody's storage cap.
        body: JSON.stringify(
          quotaStorageMb === undefined ? { quotaEntries } : { quotaEntries, quotaStorageMb },
        ),
      }),
    onSuccess: () => void invalidate(),
  });
  const [quotaDrafts, setQuotaDrafts] = useState<Record<string, string>>({});
  const [storageDrafts, setStorageDrafts] = useState<Record<string, string>>({});
  const anyError = deleteUser.error ?? deleteWorkspace.error ?? setQuota.error ?? protect.error;

  return (
    <>
      <h3 className="mb-2 mt-8 text-sm font-semibold uppercase tracking-wide text-gray-500">
        Workspaces
      </h3>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
              <th className="px-3 py-2">Name</th>
              <th className="px-3 py-2">Members</th>
              <th className="px-3 py-2">Entries</th>
              <th className="px-3 py-2">Storage</th>
              <th className="px-3 py-2">Served (MTD)</th>
              <th className="px-3 py-2">Last backup</th>
              <th className="px-3 py-2">Entry quota</th>
              <th className="px-3 py-2">Storage MB</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {(workspaces.data ?? []).map((workspace) => (
              <tr key={workspace.id}>
                <td className="px-3 py-2 font-medium">{workspace.name}</td>
                <td className="px-3 py-2 tabular-nums">{workspace.memberCount}</td>
                <td className="px-3 py-2 tabular-nums">{workspace.entryCount}</td>
                <td
                  className="px-3 py-2 tabular-nums"
                  title={
                    workspace.storageMeasuredAt
                      ? `Measured ${new Date(workspace.storageMeasuredAt).toLocaleString()}`
                      : "Never checked against the store — this is an accumulated total. The nightly audit measures it."
                  }
                >
                  {formatBytes(workspace.storageBytes)}
                  {/* An unmeasured figure is not the same claim as a measured
                      one, and the difference is exactly what somebody is about
                      to be billed on. */}
                  {workspace.storageMeasuredAt ? null : (
                    <span className="ml-1 text-gray-500 dark:text-gray-400">~</span>
                  )}
                </td>
                <td
                  className="px-3 py-2 tabular-nums"
                  title="Bytes served on this workspace's behalf so far this month (UTC)"
                >
                  {formatBytes(workspace.bandwidthBytesThisMonth)}
                </td>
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
                <td className="px-3 py-2">
                  <input
                    className="w-24 rounded border px-2 py-1 tabular-nums"
                    type="number"
                    min={0}
                    placeholder="default"
                    value={storageDrafts[workspace.id] ?? workspace.quotaStorageMb ?? ""}
                    onChange={(event) =>
                      setStorageDrafts((previous) => ({
                        ...previous,
                        [workspace.id]: event.target.value,
                      }))
                    }
                    onBlur={(event) => {
                      const raw = event.target.value.trim();
                      const next = raw === "" ? null : Number(raw);
                      if (next !== (workspace.quotaStorageMb ?? null))
                        setQuota.mutate({
                          workspaceId: workspace.id,
                          quotaEntries: workspace.quotaEntries,
                          quotaStorageMb: next,
                        });
                    }}
                  />
                </td>
                <td className="px-3 py-2 text-right">
                  <button
                    className="text-red-600 dark:text-red-400 hover:underline"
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
            <tr className="border-b text-left text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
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
                <td className="whitespace-nowrap px-3 py-2 text-gray-500 dark:text-gray-400">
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
                    className="text-red-600 dark:text-red-400 hover:underline"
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

/**
 * Launch readiness (LAUNCH.md §2): the settings that fail silently.
 *
 * At the top of the page, above every level and every feed, because it is the
 * only section that can be *wrong right now* — the rest describe what
 * happened. It hides itself when there is nothing to say, so a healthy
 * deployment does not train its operator to scroll past a permanent green
 * banner and stop seeing it.
 */
function ReadinessSection() {
  const readiness = useQuery({
    queryKey: ["admin", "readiness"],
    queryFn: () => fetchJson<ReadinessReport>("/api/admin/readiness"),
    retry: false,
  });
  const [openAnyway, setOpenAnyway] = useState(false);

  const report = readiness.data;
  if (!report) return null;
  const quiet = report.summary.notReady === 0 && !openAnyway;

  return (
    <section className="mb-8" data-testid="readiness">
      <h3 className="mb-2 flex items-center gap-3 font-semibold text-gray-500 text-sm uppercase tracking-wide">
        Launch readiness
        {report.summary.notReady > 0 ? (
          <span
            className="rounded-full bg-amber-100 px-2 py-0.5 font-normal text-amber-800 text-xs normal-case dark:bg-amber-950 dark:text-amber-200"
            data-testid="readiness-blocking"
          >
            {report.summary.notReady} would fail silently
          </span>
        ) : (
          <button
            type="button"
            className="font-normal text-gray-500 dark:text-gray-400 text-xs normal-case hover:text-blue-600"
            onClick={() => setOpenAnyway((open) => !open)}
          >
            {openAnyway ? "hide" : `configured · ${report.summary.decide} to confirm`}
          </button>
        )}
      </h3>

      {!quiet && (
        <ul className="grid gap-2 sm:grid-cols-2">
          {report.checks
            // A configured deployment still shows what only a person can
            // answer: those are the two that stay open by their nature.
            .filter((check) => (openAnyway ? true : check.state !== "ready"))
            .map((check) => (
              <li
                key={check.id}
                className="rounded-lg border p-3 text-sm"
                data-testid={`readiness-${check.id}`}
              >
                <p className="font-medium">
                  <span className="mr-1">
                    {check.state === "ready" ? "✓" : check.state === "decide" ? "?" : "!"}
                  </span>
                  {check.title}
                </p>
                <p className="mt-0.5 text-gray-500">{check.detail}</p>
                {check.docs && (
                  <p className="mt-1 text-gray-500 dark:text-gray-400 text-xs">docs/{check.docs}</p>
                )}
              </li>
            ))}
        </ul>
      )}
    </section>
  );
}

/** `GET /api/admin/update` — see `modules/updateCheck.ts` (B151). */
type UpdateReport = { running: string } & (
  | { status: "off" | "pending" }
  | { status: "current"; latest: string; checkedAt: string }
  | {
      status: "behind";
      latest: string;
      date: string | null;
      security: boolean;
      notes: string | null;
      checkedAt: string;
    }
  | { status: "failed"; error: string; checkedAt: string }
);

/**
 * B151 — the running version, and whether a newer one exists.
 *
 * Always shown, the "off" state included: an operator who has not turned the
 * check on should still see which version this is and where releases are
 * announced, rather than meet a section that appears only once they have
 * agreed to it.
 */
function UpdateSection() {
  const update = useQuery({
    queryKey: ["admin", "update"],
    queryFn: () => fetchJson<UpdateReport>("/api/admin/update"),
    retry: false,
  });
  const report = update.data;
  if (!report) return null;
  const releases = "https://github.com/Simitless/openSimitless/releases";

  return (
    <section className="mb-8" data-testid="update-check">
      <h3 className="mb-2 font-semibold text-gray-500 text-sm uppercase tracking-wide">Version</h3>
      <div className="rounded-lg border p-3 text-sm">
        <p className="font-medium">
          Running {report.running}
          {report.status === "behind" && (
            <span
              className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 font-normal text-amber-800 text-xs dark:bg-amber-950 dark:text-amber-200"
              data-testid="update-available"
            >
              {report.latest} is available
              {report.date ? ` (${report.date})` : ""}
            </span>
          )}
          {report.status === "behind" && report.security && (
            <span
              className="ml-2 rounded-full bg-red-100 px-2 py-0.5 font-normal text-red-800 text-xs dark:bg-red-950 dark:text-red-200"
              data-testid="update-security"
            >
              fixes a security issue
            </span>
          )}
        </p>
        <p className="mt-0.5 text-gray-500">
          {report.status === "off" &&
            "The update check is off, so this server contacts nobody about it. UPDATE_CHECK=true asks simitless.org once a day, sending the running version and nothing else (docs/OPERATIONS.md)."}
          {report.status === "pending" &&
            "The update check is on; the first answer arrives a minute after the server starts."}
          {report.status === "current" &&
            `Up to date (checked ${new Date(report.checkedAt).toLocaleString()}).`}
          {report.status === "behind" && (
            <>
              A newer release exists.{" "}
              <a
                className="text-blue-600 hover:underline"
                href={report.notes ?? releases}
                rel="noreferrer"
                target="_blank"
              >
                Read its notes
              </a>{" "}
              before upgrading (docs/SELF-HOSTING.md).
            </>
          )}
          {report.status === "failed" &&
            `The last check failed (${report.error}, ${new Date(report.checkedAt).toLocaleString()}). It tries again tomorrow.`}
        </p>
        {report.status !== "behind" && (
          <p className="mt-1 text-gray-500 dark:text-gray-400 text-xs">
            Releases:{" "}
            <a className="hover:underline" href={releases} rel="noreferrer" target="_blank">
              {releases.replace("https://", "")}
            </a>
          </p>
        )}
      </div>
    </section>
  );
}

/**
 * The activation funnel (LAUNCH.md §3): of the people who signed up, how many
 * built something, and how many came back.
 *
 * Beside the cards rather than inside them, because it answers a different
 * kind of question. A card is a level — "entries: 412" — and every card on
 * this page can be large while nobody is activating. This is the cohort.
 */
function ActivationSection() {
  const [days, setDays] = useState(30);
  const funnel = useQuery({
    queryKey: ["admin", "activation", days],
    queryFn: () => fetchJson<ActivationReport>(`/api/admin/activation?days=${days}`),
    retry: false,
  });

  const report = funnel.data;
  const percent = (count: number) =>
    report && report.funnel.signedUp > 0
      ? `${Math.round((count / report.funnel.signedUp) * 100)}%`
      : "—";
  /** Hours are the honest unit for a day-one funnel; days once it is not. */
  const elapsed = (hours: number | null) =>
    hours === null ? "—" : hours < 48 ? `${Math.round(hours)}h` : `${Math.round(hours / 24)}d`;

  const steps: [ActivationStepKey, string][] = [
    ["app", "Built an app"],
    ["record", "Added a record"],
    ["invite", "Invited somebody"],
    ["returned", "Came back another day"],
  ];

  return (
    <>
      <h3 className="mt-8 mb-2 flex items-center gap-3 font-semibold text-gray-500 text-sm uppercase tracking-wide">
        Activation
        <select
          className="rounded border px-1.5 py-0.5 font-normal text-xs normal-case"
          data-testid="activation-window"
          value={days}
          onChange={(event) => setDays(Number(event.target.value))}
        >
          <option value={7}>last 7 days</option>
          <option value={30}>last 30 days</option>
          <option value={90}>last 90 days</option>
        </select>
      </h3>

      <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-5" data-testid="activation-funnel">
        <div className="rounded-lg border p-3">
          <p className="text-gray-500 dark:text-gray-400 text-xs uppercase tracking-wide">
            Signed up
          </p>
          <p className="mt-1 font-semibold text-2xl" data-testid="activation-signed-up">
            {report ? report.funnel.signedUp : "…"}
          </p>
        </div>
        {steps.map(([key, label]) => (
          <div key={key} className="rounded-lg border p-3">
            <p className="text-gray-500 dark:text-gray-400 text-xs uppercase tracking-wide">
              {label}
            </p>
            <p className="mt-1 font-semibold text-2xl" data-testid={`activation-${key}`}>
              {report ? report.funnel.reached[key] : "…"}
              {report && (
                <span className="ml-1 font-normal text-gray-500 dark:text-gray-400 text-sm">
                  {percent(report.funnel.reached[key])}
                </span>
              )}
            </p>
            <p className="text-gray-500 dark:text-gray-400 text-xs">
              {report ? `median ${elapsed(report.funnel.medianHoursTo[key])}` : ""}
            </p>
          </div>
        ))}
      </div>

      {report?.truncated && (
        // Said rather than left implied: the percentages above describe the
        // rows below, and on an instance large enough to hit the cap that is
        // a sample rather than the cohort.
        <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-2 text-amber-900 text-sm dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
          Showing the {report.rows.length} most recent of {report.cohort} accounts in this window —
          the figures above describe those, not the whole cohort.
        </p>
      )}

      {report && report.funnel.reached.app > 0 && (
        // Which door works. A product decision rather than a vanity number:
        // if nobody starts from scratch, the empty state is the problem.
        <p className="mb-3 text-gray-500 text-sm">
          First app: <strong>{report.funnel.firstAppFromTemplate}</strong> from a template,{" "}
          <strong>{report.funnel.firstAppFromScratch}</strong> from scratch.
        </p>
      )}

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-gray-500 dark:text-gray-400 text-xs uppercase tracking-wide">
              <th className="px-3 py-2">Account</th>
              <th className="px-3 py-2">Signed up</th>
              {steps.map(([key, label]) => (
                <th key={key} className="px-3 py-2">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {(report?.rows ?? []).map((row) => (
              <tr key={row.userId} data-testid="activation-row">
                <td className="px-3 py-2">{row.email}</td>
                <td className="whitespace-nowrap px-3 py-2 text-gray-500 dark:text-gray-400">
                  {new Date(row.signedUpAt).toLocaleDateString()}
                </td>
                {steps.map(([key]) => (
                  <td key={key} className="whitespace-nowrap px-3 py-2">
                    {row.reached[key] ? (
                      <span className="text-green-600" title={row.reached[key] as string}>
                        ✓{key === "app" && row.firstAppFrom ? ` ${row.firstAppFrom}` : ""}
                      </span>
                    ) : (
                      <span className="text-gray-300">—</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
            {report?.rows.length === 0 && (
              <tr>
                <td className="px-3 py-3 text-gray-500 dark:text-gray-400" colSpan={6}>
                  Nobody signed up in this window.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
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

  // The server's own refusal when it names the remedy: an address that is
  // listed but not yet verified is refused too, and only the server knows which
  // case this is — the generic line would send somebody to add an address that
  // is already there.
  if (stats.isError)
    return (
      <p className="text-red-600">
        {stats.error instanceof Error && stats.error.message.includes("ADMIN_EMAILS")
          ? stats.error.message
          : "Platform admin only — add your email to ADMIN_EMAILS on the server."}
      </p>
    );

  /**
   * The cards wait for `/admin/stats`; **the rest of the page does not.**
   *
   * That endpoint walks every workspace to count entries and applications, so
   * it gets slower as the platform grows — and gating the whole screen on it
   * meant an operator opening /admin during an incident waited on a
   * full-platform entry count before seeing whether the server was even
   * healthy. Exactly backwards. (Found by an e2e assertion that started timing
   * out once the suite had created enough workspaces; the flake was the symptom
   * and this was the cause.)
   *
   * Rendering the sections before we know the answer is safe: every endpoint
   * behind them enforces platform-admin on its own, so a non-admin sees empty
   * sections for a moment and then the refusal above — never data.
   */
  const cards: [string, string | number][] = stats.data
    ? [
        ["Users", stats.data.users],
        ["Workspaces", stats.data.workspaces],
        ["Apps", stats.data.applications],
        ["Entries", stats.data.entries],
        ["Emails sent", stats.data.emailsSent],
        ["Entry quota", stats.data.quota ?? "unlimited"],
        ["Storage", stats.data.storage],
        [
          "Files stored",
          `${formatBytes(stats.data.storageBytes)} · ${stats.data.storageObjects} object${
            stats.data.storageObjects === 1 ? "" : "s"
          }`,
        ],
        // The flow beside the level: storage creeps, bandwidth arrives.
        ["Served this month", formatBytes(stats.data.bandwidthBytesThisMonth)],
        ["Locks", stats.data.locks],
        ["Monitoring", stats.data.monitoring],
      ]
    : [
        ["Users", "…"],
        ["Workspaces", "…"],
        ["Apps", "…"],
        ["Entries", "…"],
        ["Emails sent", "…"],
        ["Entry quota", "…"],
        ["Storage", "…"],
        ["Locks", "…"],
        ["Monitoring", "…"],
      ];

  return (
    <div className="mx-auto max-w-4xl">
      <h2 className="mb-6 text-xl font-semibold">Platform administration</h2>

      <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {cards.map(([label, value]) => (
          <div key={label} className="rounded-lg border p-4">
            <p className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
              {label}
            </p>
            <p className="mt-1 text-2xl font-semibold">{value}</p>
          </div>
        ))}
      </div>

      <ReadinessSection />

      <UpdateSection />

      <ActivationSection />

      <LiveOpsSections />

      <PerfSection />

      <ManagementSections />

      <OpsSections />

      <h3 className="mb-2 mt-8 text-sm font-semibold uppercase tracking-wide text-gray-500">
        Recent activity
      </h3>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
              <th className="px-3 py-2">When</th>
              <th className="px-3 py-2">Action</th>
              <th className="px-3 py-2">Detail</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {(activity.data ?? []).map((action) => (
              <tr key={action.id}>
                <td className="whitespace-nowrap px-3 py-2 text-gray-500 dark:text-gray-400">
                  {new Date(action.at).toLocaleString()}
                </td>
                <td className="px-3 py-2 font-medium">{action.kind}</td>
                <td className="px-3 py-2 text-gray-500">{JSON.stringify(action.detail)}</td>
              </tr>
            ))}
            {activity.data?.length === 0 && (
              <tr>
                <td className="px-3 py-3 text-gray-500 dark:text-gray-400" colSpan={3}>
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
