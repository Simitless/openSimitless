import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { api, OBJECT_KIND } from "../api";
import EntriesArea from "../components/EntriesArea";
import SchemaPanel from "../components/SchemaPanel";

export default function AppPage() {
  const { workspaceId, appId } = useParams({ from: "/w/$workspaceId/a/$appId" });
  const queryClient = useQueryClient();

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
      <div className="mb-4 flex items-baseline justify-between">
        <h2 className="text-lg font-semibold">{application?.name ?? "App"}</h2>
        <span className="flex gap-4">
          <Link
            className="text-sm text-blue-600 hover:underline"
            to="/w/$workspaceId/a/$appId/dashboards"
            params={{ workspaceId, appId }}
          >
            Dashboards →
          </Link>
          <Link
            className="text-sm text-blue-600 hover:underline"
            to="/w/$workspaceId/a/$appId/workflows"
            params={{ workspaceId, appId }}
          >
            Workflows →
          </Link>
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
            placeholder="New table name"
            value={newTableName}
            onChange={(event) => setNewTableName(event.target.value)}
          />
          <button className="rounded-lg border px-3 py-1.5 text-sm" type="submit">
            Add table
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
        </div>
      ) : (
        <p className="text-gray-400">
          {types.isLoading ? "Loading…" : "Create a table to define your first data structure."}
        </p>
      )}
    </div>
  );
}
