import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { api, type LegacyImportReport } from "../api";
import { useSession } from "../auth-client";
import BuildWithAiPanel from "../components/BuildWithAiPanel";
import EditDrawer from "../components/EditDrawer";
import MembersPanel from "../components/MembersPanel";
import TemplateGallery from "../components/TemplateGallery";
import { EntityIcon } from "../icons";
import { useT } from "../i18n";
import { useUrlEnum } from "../urlState";
import { useAccess } from "../access";
import NotFoundPage from "./NotFoundPage";
import { WorkspaceSettingsPanel } from "./WorkspaceSettingsPage";

export default function WorkspacePage() {
  const { workspaceId } = useParams({ from: "/w/$workspaceId" });
  const queryClient = useQueryClient();
  const session = useSession();
  const t = useT();

  const [drawer, setDrawer] = useUrlEnum("edit", ["settings"] as const);
  // What this person may do here — so the screen offers that and no more.
  const access = useAccess(workspaceId);

  const workspaces = useQuery({ queryKey: ["workspaces"], queryFn: api.workspaces });
  const workspace = workspaces.data?.find((candidate) => candidate.id === workspaceId);

  const applications = useQuery({
    queryKey: ["applications", workspaceId],
    queryFn: () => api.applications(workspaceId),
  });

  /** App-count usage, so we can warn before creation starts failing. */
  const appUsage = useQuery({
    queryKey: ["app-usage", workspaceId],
    queryFn: () => api.appUsage(workspaceId),
  });

  // Category labels (M-labels): filter the list by label, and free-text search
  // by name — a workspace with many apps needs both.
  const [labelFilter, setLabelFilter] = useState<string | null>(null);
  const [appSearch, setAppSearch] = useState("");
  const allApps = applications.data ?? [];
  const allLabels = [...new Set(allApps.flatMap((application) => application.labels ?? []))].sort(
    (a, b) => a.localeCompare(b),
  );
  const search = appSearch.trim().toLowerCase();
  const visibleApps = allApps.filter((application) => {
    if (labelFilter && !(application.labels ?? []).includes(labelFilter)) return false;
    if (search && !application.name.toLowerCase().includes(search)) return false;
    return true;
  });

  const [name, setName] = useState("");
  const create = useMutation({
    mutationFn: () => api.createApplication(workspaceId, { name: name.trim() }),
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
  // COMMERCIAL.md §2bis win-back: a v1 `.simitless.zip`, straight in. The
  // report is kept in state rather than flashed, because "what did not come
  // across" is the part somebody needs to read twice and act on.
  const [legacyReport, setLegacyReport] = useState<LegacyImportReport | null>(null);
  const importLegacy = useMutation({
    mutationFn: (file: File) => api.importLegacyApplication(workspaceId, file),
    onSuccess: (application) => {
      setLegacyReport(application.report);
      void queryClient.invalidateQueries({ queryKey: ["applications", workspaceId] });
    },
  });
  const pickLegacyExport = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".zip,.json,application/zip,application/json";
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      setLegacyReport(null);
      importLegacy.mutate(file);
    };
    input.click();
  };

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

  // The list answered and this workspace is not in it: it does not exist, or
  // this account is not a member. Either way there is nothing here to show —
  // and before this check the screen rendered regardless, as an empty
  // "Workspace" with Create buttons that could only fail.
  if (workspaces.isSuccess && !workspace) return <NotFoundPage />;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4 flex items-baseline justify-between">
        <h1 className="text-lg font-semibold">
          {workspace?.name ?? "Workspace"} — {t("workspace.apps")}
        </h1>
        {/* M43 follow-up 4 — settings open over this page, as legacy's did,
            rather than navigating away from the list somebody is working in.
            `/w/:id/settings` remains its own address for anyone holding a link
            to it. */}
        {access.can("workspace.edit") && (
          <button
            type="button"
            className="text-sm text-blue-600 hover:underline"
            onClick={() => setDrawer("settings")}
          >
            {t("workspace.settings")}
          </button>
        )}
      </div>
      {/* Search + label filter appear only once there are enough apps to need them. */}
      {(allApps.length > 5 || allLabels.length > 0) && (
        <div className="mb-3 space-y-2">
          {allApps.length > 5 && (
            <input
              className="w-full rounded border px-3 py-1.5 text-sm"
              placeholder={t("workspace.searchApps")}
              value={appSearch}
              onChange={(event) => setAppSearch(event.target.value)}
            />
          )}
          {allLabels.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                className={`rounded-full border px-2.5 py-0.5 text-xs ${
                  labelFilter === null
                    ? "border-blue-500 bg-blue-50 text-blue-700"
                    : "text-gray-500"
                }`}
                onClick={() => setLabelFilter(null)}
              >
                {t("workspace.allLabels")}
              </button>
              {allLabels.map((label) => (
                <button
                  key={label}
                  type="button"
                  className={`rounded-full border px-2.5 py-0.5 text-xs ${
                    labelFilter === label
                      ? "border-blue-500 bg-blue-50 text-blue-700"
                      : "text-gray-500"
                  }`}
                  onClick={() => setLabelFilter(labelFilter === label ? null : label)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <ul className="mb-4 divide-y rounded-lg border">
        {visibleApps.map((application) => (
          <li key={application.id}>
            <Link
              className="flex justify-between px-4 py-3 hover:bg-gray-50"
              to="/w/$workspaceId/a/$appId"
              params={{ workspaceId, appId: application.id }}
            >
              <span className="flex items-center gap-2 font-medium">
                <EntityIcon
                  icon={application.icon}
                  imageUrl={application.config?.iconUrl}
                  size={22}
                />
                {application.name}
                {(application.labels ?? []).map((label) => (
                  <span
                    key={label}
                    className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-normal text-gray-600 dark:bg-gray-800 dark:text-gray-300"
                  >
                    {label}
                  </span>
                ))}
              </span>
              <span className="text-sm text-gray-500 dark:text-gray-400">/{application.slug}</span>
            </Link>
          </li>
        ))}
        {allApps.length === 0 && (
          <li className="px-4 py-3 text-gray-500 dark:text-gray-400">
            {/* "Create one below" is only true for somebody who can. */}
            {access.can("workspace.createApp") ? t("workspace.noApps") : t("app.nothingYet")}
          </li>
        )}
        {allApps.length > 0 && visibleApps.length === 0 && (
          <li className="px-4 py-3 text-gray-500 dark:text-gray-400">
            {t("workspace.noAppsMatch")}
          </li>
        )}
      </ul>
      {/* Quota warning: nudge at 80%, hard notice once full. */}
      {appUsage.data &&
        appUsage.data.quota > 0 &&
        appUsage.data.total >= Math.floor(appUsage.data.quota * 0.8) && (
          <p
            className={`mb-3 rounded border p-2 text-xs ${
              appUsage.data.total >= appUsage.data.quota
                ? "border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200"
                : "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200"
            }`}
          >
            {appUsage.data.total >= appUsage.data.quota
              ? `⚠️ App limit reached (${appUsage.data.total}/${appUsage.data.quota}). Delete an app, or ask an admin to raise the limit in workspace settings.`
              : `${appUsage.data.total} of ${appUsage.data.quota} apps used.`}
          </p>
        )}

      {/* Everything that makes a new app, together, for the people who may
          make one. A member opening a workspace is there to open an app; they
          were shown a name box, two import buttons, sixty-eight templates
          and an AI prompt, none of which they were allowed to use. */}
      {access.can("workspace.createApp") && (
        <>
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
            <button
              className="rounded-lg border px-4 py-2 disabled:opacity-50"
              data-testid="import-v1"
              disabled={importLegacy.isPending}
              type="button"
              title="Bring an app over from Simitless v1 (a .simitless.zip export)"
              onClick={pickLegacyExport}
            >
              {importLegacy.isPending ? t("importV1.working") : t("importV1.button")}
            </button>
          </form>
          {create.isError && <p className="mt-2 text-sm text-red-600">{create.error.message}</p>}
          {importApp.isError && (
            <p className="mt-2 text-sm text-red-600">{importApp.error.message}</p>
          )}
          {importLegacy.isError && (
            <p className="mt-2 text-sm text-red-600">{importLegacy.error.message}</p>
          )}
          {legacyReport && (
            <section
              className="mt-3 rounded-lg border border-green-200 bg-green-50 p-3 text-sm"
              data-testid="import-v1-report"
            >
              <p className="font-medium">
                {t("importV1.done", {
                  tables: String(legacyReport.tables),
                  fields: String(legacyReport.fields),
                  records: String(legacyReport.records),
                })}
              </p>
              {legacyReport.skipped.length > 0 && (
                <>
                  {/* Named, not buried: somebody moving years of work has to be
                  able to see what is missing before they throw the old one
                  away. */}
                  <p className="mt-2 text-gray-600">{t("importV1.notCarried")}</p>
                  <ul className="mt-1 list-disc pl-5 text-gray-600">
                    {legacyReport.skipped.map((skip) => (
                      <li key={skip.kind}>
                        {skip.detail} ({skip.count})
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}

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
        </>
      )}

      <MembersPanel
        workspaceId={workspaceId}
        myRole={workspace?.role}
        myUserId={session.data?.user.id}
      />

      {drawer === "settings" && (
        <EditDrawer title={t("workspace.settings")} wide onClose={() => setDrawer(null)}>
          <WorkspaceSettingsPanel workspaceId={workspaceId} />
        </EditDrawer>
      )}
    </div>
  );
}
