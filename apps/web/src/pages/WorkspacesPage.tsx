import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { api, slugify } from "../api";
import { EntityIcon } from "../icons";
import { useT } from "../i18n";

export default function WorkspacesPage() {
  const queryClient = useQueryClient();
  const t = useT();
  const workspaces = useQuery({ queryKey: ["workspaces"], queryFn: api.workspaces });
  const [name, setName] = useState("");

  const create = useMutation({
    mutationFn: () => api.createWorkspace({ name: name.trim(), slug: slugify(name) }),
    onSuccess: () => {
      setName("");
      void queryClient.invalidateQueries({ queryKey: ["workspaces"] });
    },
  });

  const isEmpty = workspaces.data?.length === 0;

  return (
    <div className="mx-auto max-w-2xl">
      {isEmpty ? (
        <div className="mb-6 rounded-xl border border-blue-200 bg-blue-50/40 p-6">
          <h2 className="mb-2 text-lg font-semibold">{t("workspaces.welcomeTitle")}</h2>
          <p className="text-sm text-gray-600">{t("workspaces.welcomeBody")}</p>
        </div>
      ) : (
        <h2 className="mb-4 text-lg font-semibold">{t("workspaces.title")}</h2>
      )}
      {/* Pre-launch sweep: an empty bordered box under the welcome card was
          the first thing a brand-new account saw — a rule across the page
          framing nothing. The list earns its border once it has a row. */}
      <ul
        className={`mb-4 divide-y rounded-lg ${(workspaces.data ?? []).length > 0 ? "border" : ""}`}
      >
        {(workspaces.data ?? []).map((workspace) => (
          <li key={workspace.id}>
            <Link
              className="flex justify-between px-4 py-3 hover:bg-gray-50"
              to="/w/$workspaceId"
              params={{ workspaceId: workspace.id }}
            >
              <span className="flex items-center gap-2 font-medium">
                <EntityIcon
                  icon={workspace.settings?.icon}
                  imageUrl={workspace.settings?.iconUrl}
                  size={22}
                />
                {workspace.name}
              </span>
              <span className="text-sm text-gray-500 dark:text-gray-400">{workspace.role}</span>
            </Link>
          </li>
        ))}
      </ul>

      <form
        className="flex flex-wrap gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim()) create.mutate();
        }}
      >
        <input
          className="min-w-48 flex-1 rounded-lg border px-3 py-2"
          placeholder={t("workspaces.newPlaceholder")}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <button
          className="rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
          disabled={create.isPending}
          type="submit"
        >
          {t("workspaces.create")}
        </button>
      </form>
      {create.isError && <p className="mt-2 text-sm text-red-600">{create.error.message}</p>}
    </div>
  );
}
