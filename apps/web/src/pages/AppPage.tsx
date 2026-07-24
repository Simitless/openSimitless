import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { api, OBJECT_KIND } from "../api";
import AppSettingsPanel from "../components/AppSettingsPanel";
import AskAiPanel from "../components/AskAiPanel";
import AppSmtpPanel from "../components/AppSmtpPanel";
import DocTemplatesPanel from "../components/DocTemplatesPanel";
import EntriesArea from "../components/EntriesArea";
import QuickTour from "../components/QuickTour";
import SchemaPanel from "../components/SchemaPanel";
import { useT } from "../i18n";

export default function AppPage() {
  const { workspaceId, appId } = useParams({ from: "/w/$workspaceId/a/$appId" });
  const queryClient = useQueryClient();
  const t = useT();

  const applications = useQuery({
    queryKey: ["applications", workspaceId],
    queryFn: () => api.applications(workspaceId),
  });
  const application = applications.data?.find((candidate) => candidate.id === appId);

  const types = useQuery({
    queryKey: ["types", workspaceId, appId],
    queryFn: () => api.types(workspaceId, appId),
  });

  const tables = (types.data ?? []).filter(
    (node) => node.kind === OBJECT_KIND && node.parentId === null,
  );
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const selectedTable = tables.find((table) => table.id === selectedTableId) ?? tables[0];
  const fields = (types.data ?? []).filter(
    (node) => selectedTable && node.parentId === selectedTable.id && node.kind !== OBJECT_KIND,
  );

  const [newTableName, setNewTableName] = useState("");
  const createTable = useMutation({
    mutationFn: () =>
      api.createType(workspaceId, appId, { kind: OBJECT_KIND, name: newTableName.trim() }),
    onSuccess: (created) => {
      setNewTableName("");
      setSelectedTableId(created.id);
      void queryClient.invalidateQueries({ queryKey: ["types", workspaceId, appId] });
    },
  });

  return (
    <div className="mx-auto max-w-5xl">
      {application?.customCss && <style>{application.customCss}</style>}
      <QuickTour />
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-y-1">
        <h2 className="text-lg font-semibold">
          {application?.icon && <span className="mr-1">{application.icon}</span>}
          {application?.name ?? "App"}
        </h2>
        <span className="flex flex-wrap gap-4">
          <Link
            className="text-sm text-blue-600 hover:underline"
            to="/w/$workspaceId/a/$appId/dashboards"
            params={{ workspaceId, appId }}
          >
            {t("app.dashboards")} →
          </Link>
          <Link
            className="text-sm text-blue-600 hover:underline"
            to="/w/$workspaceId/a/$appId/workflows"
            params={{ workspaceId, appId }}
          >
            {t("app.workflows")} →
          </Link>
          <a
            className="text-sm text-blue-600 hover:underline"
            href={`/api/workspaces/${workspaceId}/applications/${appId}/export.zip`}
          >
            .zip ↓
          </a>
        </span>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {tables.map((table) => (
          <button
            key={table.id}
            type="button"
            className={`rounded-lg px-3 py-1.5 text-sm ${
              selectedTable?.id === table.id
                ? "bg-gray-800 text-white"
                : "border hover:bg-gray-50"
            }`}
            onClick={() => setSelectedTableId(table.id)}
          >
            {table.name}
          </button>
        ))}
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (newTableName.trim()) createTable.mutate();
          }}
        >
          <input
            className="rounded-lg border px-3 py-1.5 text-sm"
            placeholder={t("app.newTablePlaceholder")}
            value={newTableName}
            onChange={(event) => setNewTableName(event.target.value)}
          />
          <button className="rounded-lg border px-3 py-1.5 text-sm" type="submit">
            {t("app.addTable")}
          </button>
        </form>
      </div>
      {createTable.isError && (
        <p className="mb-3 text-sm text-red-600">{createTable.error.message}</p>
      )}

      {selectedTable ? (
        <div className="flex flex-col gap-4">
          <SchemaPanel
            workspaceId={workspaceId}
            appId={appId}
            table={selectedTable}
            fields={fields}
            subTables={(types.data ?? []).filter(
              (node) => node.parentId === selectedTable.id && node.kind === OBJECT_KIND,
            )}
            allTables={(types.data ?? [])
              .filter((node) => node.kind === OBJECT_KIND)
              .map((node) => ({ id: node.id, name: node.name }))}
          />
          <EntriesArea
            workspaceId={workspaceId}
            appId={appId}
            table={selectedTable}
            fields={fields}
            subTables={(types.data ?? []).filter(
              (node) => node.parentId === selectedTable.id && node.kind === OBJECT_KIND,
            )}
          />
          <AskAiPanel workspaceId={workspaceId} appId={appId} table={selectedTable} />
          <DocTemplatesPanel
            workspaceId={workspaceId}
            appId={appId}
            table={selectedTable}
            fields={fields}
          />
          <AppSmtpPanel workspaceId={workspaceId} appId={appId} />
          {application && (
            <AppSettingsPanel workspaceId={workspaceId} application={application} />
          )}
        </div>
      ) : (
        <p className="text-gray-400">{types.isLoading ? t("shell.loading") : t("app.noTables")}</p>
      )}
    </div>
  );
}
