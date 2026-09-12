import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, type WorkspaceBackup } from "../api";
import { formatBytes } from "../formatBytes";
import SettingsSection from "./SettingsSection";
import { useStepUpGate } from "./StepUpGate";

/** The apps inside one snapshot, each restorable as a new app. */
function SnapshotApps({ workspaceId, backup }: { workspaceId: string; backup: WorkspaceBackup }) {
  const queryClient = useQueryClient();
  const manifest = useQuery({
    queryKey: ["workspaces", workspaceId, "backups", backup.id, "manifest"],
    queryFn: () => api.backupManifest(workspaceId, backup.id),
  });
  const [restored, setRestored] = useState<Record<string, string>>({});
  const restore = useMutation({
    mutationFn: (appId: string) => api.restoreBackup(workspaceId, backup.id, appId),
    onSuccess: (application, appId) => {
      setRestored((previous) => ({ ...previous, [appId]: application.name }));
      void queryClient.invalidateQueries({
        queryKey: ["workspaces", workspaceId, "applications"],
      });
    },
  });

  if (manifest.isLoading)
    return <p className="px-3 py-2 text-xs text-gray-500 dark:text-gray-400">Loading…</p>;
  if (!manifest.data)
    return <p className="px-3 py-2 text-xs text-red-600">Could not read this snapshot.</p>;
  if (manifest.data.apps.length === 0)
    return (
      <p className="px-3 py-2 text-xs text-gray-500 dark:text-gray-400">
        This snapshot contains no apps.
      </p>
    );
  return (
    <ul className="divide-y border-t bg-gray-50 text-xs">
      {manifest.data.apps.map((snapshotApp) => (
        <li
          key={snapshotApp.id}
          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
        >
          <span>
            <span className="font-medium">{snapshotApp.name}</span>
            <span className="ml-2 text-gray-500 dark:text-gray-400">
              {snapshotApp.entryCount} record{snapshotApp.entryCount === 1 ? "" : "s"}
            </span>
          </span>
          {restored[snapshotApp.id] ? (
            <span className="text-green-700">Restored as “{restored[snapshotApp.id]}”</span>
          ) : (
            <button
              className="rounded-lg border px-2 py-1 hover:bg-white disabled:opacity-50"
              type="button"
              disabled={restore.isPending}
              onClick={() => restore.mutate(snapshotApp.id)}
            >
              Restore as new app
            </button>
          )}
        </li>
      ))}
      {restore.isError && <li className="px-3 py-2 text-red-600">{restore.error.message}</li>}
    </ul>
  );
}

/**
 * Workspace backups (admin+): the snapshot catalog with "back up now",
 * download, and per-app restore — always as a NEW app, never in place.
 */
export default function BackupsPanel({ workspaceId }: { workspaceId: string }) {
  const queryClient = useQueryClient();
  const backups = useQuery({
    queryKey: ["workspaces", workspaceId, "backups"],
    queryFn: () => api.backups(workspaceId),
  });
  const take = useMutation({
    mutationFn: () => api.takeBackup(workspaceId),
    onSuccess: () =>
      void queryClient.invalidateQueries({
        queryKey: ["workspaces", workspaceId, "backups"],
      }),
  });
  const [openId, setOpenId] = useState<string | null>(null);
  // B57 — the prompt in front of the download links below.
  const stepUp = useStepUpGate();

  return (
    <SettingsSection title="Backups">
      <div className="mb-2 flex items-center justify-end">
        <button
          className="rounded-lg bg-gray-800 px-3 py-1.5 text-sm text-white disabled:opacity-50"
          type="button"
          disabled={take.isPending}
          onClick={() => take.mutate()}
        >
          {take.isPending ? "Backing up…" : "Back up now"}
        </button>
      </div>
      <p className="mb-3 text-xs text-gray-500 dark:text-gray-400">
        Snapshots of every app’s configuration and records. Restoring creates a new app — it never
        overwrites existing data.
      </p>
      {take.isError && <p className="mb-2 text-sm text-red-600">{take.error.message}</p>}
      {backups.data && backups.data.length === 0 && (
        <p className="text-sm text-gray-500 dark:text-gray-400">No backups yet.</p>
      )}
      <ul className="divide-y rounded-lg border text-sm">
        {(backups.data ?? []).map((backup) => (
          <li key={backup.id}>
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <span>
                {new Date(backup.takenAt).toLocaleString()}
                <span className="ml-2 text-xs text-gray-500 dark:text-gray-400">
                  {backup.status === "ok"
                    ? `${backup.appCount} app${backup.appCount === 1 ? "" : "s"}, ${backup.entryCount} record${backup.entryCount === 1 ? "" : "s"}, ${formatBytes(backup.bytes)}`
                    : (backup.error ?? "failed")}
                </span>
                {backup.trigger === "manual" && (
                  <span className="ml-2 rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-500">
                    manual
                  </span>
                )}
                {backup.status !== "ok" && (
                  <span className="ml-2 rounded bg-red-50 px-1.5 py-0.5 text-xs text-red-600">
                    failed
                  </span>
                )}
              </span>
              {backup.status === "ok" && (
                <span className="flex gap-2 text-xs">
                  <a
                    className="text-blue-600 hover:underline"
                    href={`/api/workspaces/${workspaceId}/backups/${backup.id}/download`}
                    // B57: a backup is the whole workspace in one file.
                    onClick={(event) =>
                      stepUp.guard(
                        event,
                        `/api/workspaces/${workspaceId}/backups/${backup.id}/download`,
                      )
                    }
                    data-testid={`backup-download-${backup.id}`}
                  >
                    Download
                  </a>
                  <button
                    className="text-blue-600 hover:underline"
                    type="button"
                    onClick={() => setOpenId(openId === backup.id ? null : backup.id)}
                  >
                    {openId === backup.id ? "Close" : "Restore…"}
                  </button>
                </span>
              )}
            </div>
            {openId === backup.id && <SnapshotApps workspaceId={workspaceId} backup={backup} />}
          </li>
        ))}
      </ul>
      {stepUp.dialog}
    </SettingsSection>
  );
}
