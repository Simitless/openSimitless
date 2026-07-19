import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { api, slugify } from "../api";
import { useSession } from "../auth-client";
import BuildWithAiPanel from "../components/BuildWithAiPanel";
import MembersPanel from "../components/MembersPanel";
import TemplateGallery from "../components/TemplateGallery";
import { EntityIcon } from "../icons";
import { useT } from "../i18n";

export default function WorkspacePage() {
  const { workspaceId } = useParams({ from: "/w/$workspaceId" });
  const queryClient = useQueryClient();
  const session = useSession();
  const t = useT();

  const workspaces = useQuery({ queryKey: ["workspaces"], queryFn: api.workspaces });
  const workspace = workspaces.data?.find((candidate) => candidate.id === workspaceId);

  const applications = useQuery({
    queryKey: ["applications", workspaceId],
    queryFn: () => api.applications(workspaceId),
  });

  const [name, setName] = useState("");
  const create = useMutation({
    mutationFn: () => api.createApplication(workspaceId, { name: name.trim(), slug: slugify(name) }),
    onSuccess: () => {
      setName("");
      void queryClient.invalidateQueries({ queryKey: ["applications", workspaceId] });
    },
  });
  const navigate = useNavigate();
  const importApp = useMutation({
    mutationFn: (definition: unknown) => api.importApplication(workspaceId, definition),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["applications", workspaceId] }),
  });
  const pickDefinitionFile = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/json,.json";
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      void file.text().then((text) => {
        try {
          importApp.mutate(JSON.parse(text));
        } catch {
          window.alert("That file is not valid JSON.");
        }
      });
    };
    input.click();
  };

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4 flex items-baseline justify-between">
        <h2 className="text-lg font-semibold">
          {workspace?.name ?? "Workspace"} — {t("workspace.apps")}
        </h2>
        <Link
          className="text-sm text-blue-600 hover:underline"
          to="/w/$workspaceId/settings"
          params={{ workspaceId }}
        >
          {t("workspace.settings")}
        </Link>
      </div>
      <ul className="mb-4 divide-y rounded-lg border">
        {(applications.data ?? []).map((application) => (
          <li key={application.id}>
            <Link
              className="flex justify-between px-4 py-3 hover:bg-gray-50"
              to="/w/$workspaceId/a/$appId"
              params={{ workspaceId, appId: application.id }}
            >
              <span className="flex items-center gap-2 font-medium">
                <EntityIcon icon={application.icon} imageUrl={application.config?.iconUrl} size={22} />
                {application.name}
              </span>
              <span className="text-sm text-gray-400">/{application.slug}</span>
            </Link>
          </li>
        ))}
        {applications.data?.length === 0 && (
          <li className="px-4 py-3 text-gray-400">{t("workspace.noApps")}</li>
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
          placeholder={t("workspace.newAppPlaceholder")}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <button
          className="rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
          disabled={create.isPending}
          type="submit"
        >
          {t("workspace.create")}
        </button>
        <button
          className="rounded-lg border px-4 py-2 disabled:opacity-50"
          disabled={importApp.isPending}
          type="button"
          title="Create an app from an exported .simitless.json definition"
          onClick={pickDefinitionFile}
        >
          Import .json
        </button>
      </form>
      {create.isError && <p className="mt-2 text-sm text-red-600">{create.error.message}</p>}
      {importApp.isError && <p className="mt-2 text-sm text-red-600">{importApp.error.message}</p>}

      <TemplateGallery
        workspaceId={workspaceId}
        onCreated={(application) => {
          void queryClient.invalidateQueries({ queryKey: ["applications", workspaceId] });
          void navigate({
            to: "/w/$workspaceId/a/$appId",
            params: { workspaceId, appId: application.id },
          });
        }}
      />

      <BuildWithAiPanel
        workspaceId={workspaceId}
        isAdmin={workspace?.role === "admin" || workspace?.role === "owner"}
      />

      <MembersPanel
        workspaceId={workspaceId}
        myRole={workspace?.role}
        myUserId={session.data?.user.id}
      />
    </div>
  );
}
