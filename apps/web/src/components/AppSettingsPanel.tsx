import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { api, type Application } from "../api";

/** App settings (M24): rename, icon, export definition, danger-zone delete. */
export default function AppSettingsPanel({
  workspaceId,
  application,
}: {
  workspaceId: string;
  application: Application;
}) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState<string | null>(null);
  const [icon, setIcon] = useState<string | null>(null);

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["applications", workspaceId] });
  const save = useMutation({
    mutationFn: () =>
      api.updateApplication(workspaceId, application.id, {
        name: (name ?? application.name).trim(),
        icon: (icon ?? application.icon ?? "").trim() || null,
      }),
    onSuccess: () => void invalidate(),
  });
  const remove = useMutation({
    mutationFn: () => api.deleteApplication(workspaceId, application.id),
    onSuccess: () => {
      void invalidate();
      void navigate({ to: "/w/$workspaceId", params: { workspaceId } });
    },
  });

  return (
    <section className="rounded-lg border p-4">
      <button
        className="text-sm font-semibold uppercase tracking-wide text-gray-500 hover:text-gray-700"
        type="button"
        onClick={() => setOpen((previous) => !previous)}
      >
        {open ? "▾" : "▸"} App settings
      </button>
      {open && (
        <div className="mt-3 space-y-3 text-sm">
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if ((name ?? application.name).trim()) save.mutate();
            }}
          >
            <input
              className="w-14 rounded-lg border px-2 py-1.5 text-center"
              placeholder="🗂️"
              title="icon (emoji)"
              value={icon ?? application.icon ?? ""}
              onChange={(event) => setIcon(event.target.value)}
            />
            <input
              className="rounded-lg border px-3 py-1.5"
              value={name ?? application.name}
              onChange={(event) => setName(event.target.value)}
            />
            <button
              className="rounded-lg bg-gray-800 px-3 py-1.5 text-white disabled:opacity-50"
              disabled={save.isPending}
              type="submit"
            >
              Save
            </button>
            {save.isSuccess && <span className="text-green-700">Saved.</span>}
            {save.isError && <span className="text-red-600">{save.error.message}</span>}
          </form>

          <p>
            <a
              className="text-blue-600 hover:underline"
              href={`/api/workspaces/${workspaceId}/applications/${application.id}/definition`}
            >
              Export app definition (.json) ↓
            </a>
            <span className="ml-2 text-gray-400">
              schema, views, dashboards and workflows — no records
            </span>
          </p>

          <div className="rounded-lg border border-red-200 p-3">
            <p className="mb-2 text-gray-500">
              Deleting this app permanently removes its tables, records, views, dashboards and
              workflows.
            </p>
            <button
              className="rounded-lg border border-red-300 px-3 py-1.5 text-red-600 hover:bg-red-50 disabled:opacity-50"
              disabled={remove.isPending}
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    `Really delete "${application.name}" and ALL of its data? This cannot be undone.`,
                  )
                )
                  remove.mutate();
              }}
            >
              Delete this app
            </button>
            {remove.isError && <p className="mt-2 text-red-600">{remove.error.message}</p>}
          </div>
        </div>
      )}
    </section>
  );
}
