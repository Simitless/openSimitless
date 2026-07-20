import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { api } from "../api";
import { useSession } from "../auth-client";
import MembersPanel from "../components/MembersPanel";

/** Workspace settings: rename (admin+), member roles, danger zone (owner). */
export default function WorkspaceSettingsPage() {
  const { workspaceId } = useParams({ from: "/w/$workspaceId/settings" });
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const session = useSession();

  const workspaces = useQuery({ queryKey: ["workspaces"], queryFn: api.workspaces });
  const workspace = workspaces.data?.find((candidate) => candidate.id === workspaceId);
  const myRole = workspace?.role ?? "member";
  const isAdmin = myRole === "admin" || myRole === "owner";

  const [name, setName] = useState<string | null>(null);
  const rename = useMutation({
    mutationFn: () => api.updateWorkspace(workspaceId, { name: (name ?? "").trim() }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["workspaces"] }),
  });
  const remove = useMutation({
    mutationFn: () => api.deleteWorkspace(workspaceId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["workspaces"] });
      void navigate({ to: "/" });
    },
  });

  if (workspaces.isLoading) return <p className="text-gray-400">Loading…</p>;
  if (!workspace) return <p className="text-red-600">Workspace not found.</p>;

  return (
    <div className="mx-auto max-w-2xl">
      <Link
        className="text-sm text-blue-600 hover:underline"
        to="/w/$workspaceId"
        params={{ workspaceId }}
      >
        ← {workspace.name}
      </Link>
      <h2 className="mb-6 text-xl font-semibold">Workspace settings</h2>

      <section className="mb-6 rounded-lg border p-4">
        <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
          General
        </h3>
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if ((name ?? "").trim()) rename.mutate();
          }}
        >
          <input
            className="rounded-lg border px-3 py-1.5 text-sm disabled:bg-gray-50"
            value={name ?? workspace.name}
            disabled={!isAdmin}
            onChange={(event) => setName(event.target.value)}
          />
          <button
            className="rounded-lg bg-gray-800 px-3 py-1.5 text-sm text-white disabled:opacity-50"
            disabled={!isAdmin || rename.isPending}
            type="submit"
          >
            Rename
          </button>
          {rename.isSuccess && <span className="text-sm text-gray-500">Saved.</span>}
          {rename.isError && <span className="text-sm text-red-600">{rename.error.message}</span>}
        </form>
        <p className="mt-2 text-xs text-gray-400">
          Your role: <span className="font-medium">{myRole}</span>
        </p>
      </section>

      <MembersPanel
        workspaceId={workspaceId}
        myRole={myRole}
        myUserId={session.data?.user.id}
      />

      {myRole === "owner" && (
        <section className="mt-6 rounded-lg border border-red-200 p-4">
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-red-500">
            Danger zone
          </h3>
          <p className="mb-3 text-sm text-gray-500">
            Deleting a workspace permanently removes all its applications, records and history.
          </p>
          <button
            className="rounded-lg border border-red-300 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50"
            disabled={remove.isPending}
            type="button"
            onClick={() => {
              if (
                window.confirm(
                  `Really delete "${workspace.name}" and ALL of its data? This cannot be undone.`,
                )
              )
                remove.mutate();
            }}
          >
            Delete this workspace
          </button>
          {remove.isError && <p className="mt-2 text-sm text-red-600">{remove.error.message}</p>}
        </section>
      )}
    </div>
  );
}
