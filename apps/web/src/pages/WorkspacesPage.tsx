import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { api, slugify } from "../api";

export default function WorkspacesPage() {
  const queryClient = useQueryClient();
  const workspaces = useQuery({ queryKey: ["workspaces"], queryFn: api.workspaces });
  const [name, setName] = useState("");

  const create = useMutation({
    mutationFn: () => api.createWorkspace({ name: name.trim(), slug: slugify(name) }),
    onSuccess: () => {
      setName("");
      void queryClient.invalidateQueries({ queryKey: ["workspaces"] });
    },
  });

  return (
    <div className="mx-auto max-w-2xl">
      <h2 className="mb-4 text-lg font-semibold">Your workspaces</h2>
      <ul className="mb-4 divide-y rounded-lg border">
        {(workspaces.data ?? []).map((workspace) => (
          <li key={workspace.id}>
            <Link
              className="flex justify-between px-4 py-3 hover:bg-gray-50"
              to="/w/$workspaceId"
              params={{ workspaceId: workspace.id }}
            >
              <span className="font-medium">{workspace.name}</span>
              <span className="text-sm text-gray-400">{workspace.role}</span>
            </Link>
          </li>
        ))}
        {workspaces.data?.length === 0 && (
          <li className="px-4 py-3 text-gray-400">No workspaces yet — create one below.</li>
        )}
      </ul>

      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim()) create.mutate();
        }}
      >
        <input
          className="flex-1 rounded-lg border px-3 py-2"
          placeholder="New workspace name"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <button
          className="rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
          disabled={create.isPending}
          type="submit"
        >
          Create
        </button>
      </form>
      {create.isError && <p className="mt-2 text-sm text-red-600">{create.error.message}</p>}
    </div>
  );
}
