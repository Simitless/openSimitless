import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { api, type Application } from "../api";

/** Public/open access controls (M26, legacy open apps + passphrase). */
function PublicAccessSection({
  workspaceId,
  application,
}: {
  workspaceId: string;
  application: Application;
}) {
  const queryClient = useQueryClient();
  const [passphrase, setPassphrase] = useState("");
  const save = useMutation({
    mutationFn: (input: { open?: boolean; openSubmit?: boolean; openPassphrase?: string | null }) =>
      api.updateApplication(workspaceId, application.id, input),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["applications", workspaceId] }),
  });
  const publicUrl = `${window.location.origin}/open/${workspaceId}/${application.id}`;

  return (
    <div className="rounded-lg border p-3">
      <p className="mb-2 font-medium text-gray-600">Public access</p>
      <div className="flex flex-col gap-2">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={application.open === true}
            onChange={(event) => save.mutate({ open: event.target.checked })}
          />
          Publicly viewable (read-only) at{" "}
          <a className="text-blue-600 hover:underline" href={publicUrl} target="_blank" rel="noreferrer">
            {publicUrl}
          </a>
        </label>
        {application.open && (
          <>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={application.openSubmit === true}
                onChange={(event) => save.mutate({ openSubmit: event.target.checked })}
              />
              Allow public submissions (guests can add records)
            </label>
            <span className="flex items-center gap-2">
              <input
                className="rounded-lg border px-3 py-1.5"
                type="password"
                autoComplete="new-password"
                placeholder={application.hasOpenPassphrase ? "passphrase set — type to replace" : "optional passphrase"}
                value={passphrase}
                onChange={(event) => setPassphrase(event.target.value)}
              />
              <button
                className="rounded-lg border px-3 py-1.5"
                type="button"
                onClick={() => {
                  save.mutate({ openPassphrase: passphrase || null });
                  setPassphrase("");
                }}
              >
                {passphrase ? "Set passphrase" : "Clear passphrase"}
              </button>
            </span>
          </>
        )}
        {save.isError && <p className="text-red-600">{save.error.message}</p>}
      </div>
    </div>
  );
}

/** Member allow-list (M26, legacy per-app role groups simplified). */
function RestrictedAccessSection({
  workspaceId,
  application,
}: {
  workspaceId: string;
  application: Application;
}) {
  const queryClient = useQueryClient();
  const members = useQuery({
    queryKey: ["workspaces", workspaceId, "members"],
    queryFn: () => api.members(workspaceId),
  });
  const save = useMutation({
    mutationFn: (restrictedTo: string[] | null) =>
      api.updateApplication(workspaceId, application.id, { restrictedTo }),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["applications", workspaceId] }),
  });
  const allowList = Array.isArray(application.restrictedTo) ? application.restrictedTo : null;

  return (
    <div className="rounded-lg border p-3">
      <p className="mb-2 font-medium text-gray-600">Member access</p>
      <label className="mb-2 flex items-center gap-2">
        <input
          type="checkbox"
          checked={allowList !== null}
          onChange={(event) => save.mutate(event.target.checked ? [] : null)}
        />
        Restrict to selected members (admins always have access)
      </label>
      {allowList !== null && (
        <div className="flex flex-wrap gap-3">
          {(members.data ?? [])
            .filter((member) => member.role !== "admin" && member.role !== "owner")
            .map((member) => (
              <label key={member.userId} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={allowList.includes(member.userId)}
                  onChange={(event) =>
                    save.mutate(
                      event.target.checked
                        ? [...allowList, member.userId]
                        : allowList.filter((id) => id !== member.userId),
                    )
                  }
                />
                {member.name || member.email}
              </label>
            ))}
        </div>
      )}
      {save.isError && <p className="text-red-600">{save.error.message}</p>}
    </div>
  );
}

/** Per-app stylesheet (M27, legacy updateAppCss). */
function CustomCssSection({
  workspaceId,
  application,
}: {
  workspaceId: string;
  application: Application;
}) {
  const queryClient = useQueryClient();
  const [css, setCss] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: () =>
      api.updateApplication(workspaceId, application.id, {
        customCss: (css ?? application.customCss ?? "").trim() || null,
      }),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["applications", workspaceId] }),
  });
  return (
    <div className="rounded-lg border p-3">
      <p className="mb-2 font-medium text-gray-600">Custom CSS</p>
      <textarea
        className="h-24 w-full rounded-lg border p-2 font-mono text-xs"
        placeholder={".my-app h2 { color: rebeccapurple }"}
        value={css ?? application.customCss ?? ""}
        onChange={(event) => setCss(event.target.value)}
      />
      <button
        className="mt-1 rounded-lg bg-gray-800 px-3 py-1.5 text-white disabled:opacity-50"
        disabled={save.isPending}
        type="button"
        onClick={() => save.mutate()}
      >
        Save CSS
      </button>
      <span className="ml-2 text-xs text-gray-400">
        applied to this app's pages, including the public one
      </span>
      {save.isError && <p className="text-red-600">{save.error.message}</p>}
    </div>
  );
}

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

          <PublicAccessSection workspaceId={workspaceId} application={application} />
          <RestrictedAccessSection workspaceId={workspaceId} application={application} />
          <CustomCssSection workspaceId={workspaceId} application={application} />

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
