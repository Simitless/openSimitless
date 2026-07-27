import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { api, OBJECT_KIND, type Workflow } from "../api";
import WorkflowFlowchart, { TRIGGER_LABELS } from "../components/WorkflowFlowchart";
import WizardsSection from "../components/WizardsSection";
import { useT } from "../i18n";

/** M36: NL → workflow. Drafts are created DISABLED for human review. */
function AiWorkflowDraftPanel({
  workspaceId,
  appId,
  onCreated,
}: {
  workspaceId: string;
  appId: string;
  onCreated: () => void;
}) {
  const t = useT();
  const status = useQuery({
    queryKey: ["ai", workspaceId],
    queryFn: () => api.aiStatus(workspaceId),
  });
  const [description, setDescription] = useState("");
  const draft = useMutation({
    mutationFn: async () => {
      const { workflow } = await api.aiWorkflowDraft(workspaceId, appId, description.trim());
      return api.createWorkflow(workspaceId, appId, { ...workflow, enabled: false });
    },
    onSuccess: () => {
      setDescription("");
      onCreated();
    },
  });

  if (!status.data?.configured) return null;

  return (
    <div className="mb-6 rounded-lg border p-4">
      <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500">
        ✨ {t("ai.draftTitle")}
      </h3>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (description.trim()) draft.mutate();
        }}
      >
        <input
          className="min-w-64 flex-1 rounded-lg border px-3 py-1.5 text-sm"
          placeholder={t("ai.draftPlaceholder")}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
        <button
          className="rounded-lg border px-3 py-1.5 text-sm disabled:opacity-50"
          disabled={draft.isPending || !description.trim()}
          type="submit"
        >
          {draft.isPending ? t("ai.generating") : t("ai.draftButton")}
        </button>
      </form>
      {draft.isError && <p className="mt-2 text-sm text-red-600">{draft.error.message}</p>}
      {draft.isSuccess && <p className="mt-2 text-sm text-green-700">{t("ai.draftCreated")}</p>}
    </div>
  );
}

export default function WorkflowsPage() {
  const { workspaceId, appId } = useParams({ from: "/w/$workspaceId/a/$appId/workflows" });
  const queryClient = useQueryClient();

  const types = useQuery({
    queryKey: ["types", workspaceId, appId],
    queryFn: () => api.types(workspaceId, appId),
  });
  const tables = (types.data ?? []).filter(
    (node) => node.kind === OBJECT_KIND && node.parentId === null,
  );

  const workflows = useQuery({
    queryKey: ["workflows", workspaceId, appId],
    queryFn: () => api.workflows(workspaceId, appId),
  });
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["workflows", workspaceId, appId] });

  // Editor draft state — shared by "new" and "edit existing". editingId
  // null = creating; a workflow id = editing that workflow.
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [triggerKind, setTriggerKind] = useState<Workflow["trigger"]["kind"]>("entryCreated");
  const [triggerTypeId, setTriggerTypeId] = useState("");
  const [triggerCron, setTriggerCron] = useState("0 9 * * *");
  const [actions, setActions] = useState<Workflow["actions"]>([]);

  const appFields = (types.data ?? [])
    .filter((node) => node.kind !== OBJECT_KIND)
    .map((node) => ({
      id: node.id,
      name: node.name,
      tableName: (types.data ?? []).find((table) => table.id === node.parentId)?.name ?? "",
    }));

  const openNew = () => {
    setEditingId(null);
    setName("");
    setTriggerKind("entryCreated");
    setTriggerTypeId("");
    setTriggerCron("0 9 * * *");
    setActions([]);
    setOpen(true);
  };
  const openEdit = (workflow: Workflow) => {
    setEditingId(workflow.id);
    setName(workflow.name);
    setTriggerKind(workflow.trigger.kind);
    setTriggerTypeId(workflow.trigger.typeId ?? "");
    setTriggerCron(workflow.trigger.cron ?? "0 9 * * *");
    setActions(workflow.actions);
    setOpen(true);
  };

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        name: name.trim(),
        trigger: {
          kind: triggerKind,
          typeId: triggerTypeId || undefined,
          ...(triggerKind === "schedule" ? { cron: triggerCron } : {}),
        },
        actions,
      };
      return editingId
        ? api.updateWorkflow(workspaceId, appId, editingId, payload)
        : api.createWorkflow(workspaceId, appId, payload);
    },
    onSuccess: () => {
      setOpen(false);
      void invalidate();
    },
  });
  const remove = useMutation({
    mutationFn: (workflowId: string) => api.deleteWorkflow(workspaceId, appId, workflowId),
    onSuccess: () => void invalidate(),
  });
  const toggle = useMutation({
    mutationFn: (workflow: Workflow) =>
      api.updateWorkflow(workspaceId, appId, workflow.id, { enabled: !workflow.enabled }),
    onSuccess: () => void invalidate(),
  });
  const run = useMutation({
    mutationFn: (workflowId: string) => api.runWorkflow(workspaceId, appId, workflowId),
  });

  const triggerControls = (
    <span className="inline-flex flex-wrap items-center gap-1 text-sm">
      <select
        className="rounded border px-2 py-1"
        value={triggerKind}
        onChange={(event) => setTriggerKind(event.target.value as Workflow["trigger"]["kind"])}
      >
        {Object.entries(TRIGGER_LABELS).map(([kind, label]) => (
          <option key={kind} value={kind}>
            {label}
          </option>
        ))}
      </select>
      {triggerKind !== "manual" && triggerKind !== "schedule" && (
        <select
          className="rounded border px-2 py-1"
          value={triggerTypeId}
          onChange={(event) => setTriggerTypeId(event.target.value)}
        >
          <option value="">any data type</option>
          {tables.map((table) => (
            <option key={table.id} value={table.id}>
              {table.name}
            </option>
          ))}
        </select>
      )}
      {triggerKind === "schedule" && (
        <input
          className="rounded border px-2 py-1 font-mono"
          title="cron expression (min hour day month weekday)"
          placeholder="0 9 * * *"
          value={triggerCron}
          onChange={(event) => setTriggerCron(event.target.value)}
        />
      )}
    </span>
  );

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-4 flex items-baseline justify-between">
        <h2 className="text-lg font-semibold">Workflows</h2>
        <Link
          className="text-sm text-blue-600 hover:underline"
          to="/w/$workspaceId/a/$appId"
          params={{ workspaceId, appId }}
        >
          ← Back to data
        </Link>
      </div>

      <ul className="mb-4 divide-y rounded-lg border">
        {(workflows.data ?? []).map((workflow) => (
          <li key={workflow.id} className="flex items-center justify-between px-4 py-3">
            <div>
              <span className={workflow.enabled ? "font-medium" : "font-medium text-gray-400"}>
                {workflow.name}
              </span>
              <span className="ml-2 text-sm text-gray-400">
                {TRIGGER_LABELS[workflow.trigger.kind]} · {workflow.actions.length} step(s)
              </span>
            </div>
            <div className="flex items-center gap-3 text-sm">
              {workflow.trigger.kind === "manual" && (
                <button
                  className="rounded border px-2 py-1 hover:bg-gray-50 dark:hover:bg-gray-800"
                  type="button"
                  onClick={() => run.mutate(workflow.id)}
                >
                  Run
                </button>
              )}
              <button
                className="text-blue-600 hover:underline"
                type="button"
                onClick={() => openEdit(workflow)}
              >
                Edit
              </button>
              <button
                className="text-blue-600 hover:underline"
                type="button"
                onClick={() => toggle.mutate(workflow)}
              >
                {workflow.enabled ? "Disable" : "Enable"}
              </button>
              <button
                className="text-red-500 hover:underline"
                type="button"
                onClick={() => remove.mutate(workflow.id)}
              >
                Delete
              </button>
            </div>
          </li>
        ))}
        {workflows.data?.length === 0 && (
          <li className="px-4 py-3 text-gray-400">No workflows yet.</li>
        )}
      </ul>

      {!open && (
        <div className="mb-6 flex gap-2">
          <button
            className="rounded-lg bg-blue-600 px-4 py-1.5 text-sm text-white"
            type="button"
            onClick={openNew}
          >
            + New workflow
          </button>
        </div>
      )}

      <AiWorkflowDraftPanel
        workspaceId={workspaceId}
        appId={appId}
        onCreated={() => void invalidate()}
      />

      {open && (
        <div className="rounded-lg border p-4">
          <div className="mb-3 flex items-center justify-between">
            <input
              className="rounded-lg border px-3 py-1.5 text-sm"
              placeholder="Workflow name"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <button
              className="text-sm text-gray-400 hover:text-gray-600"
              type="button"
              onClick={() => setOpen(false)}
            >
              Cancel
            </button>
          </div>

          <WorkflowFlowchart
            triggerNode={triggerControls}
            actions={actions}
            tables={tables}
            fields={appFields}
            onActionsChange={setActions}
          />

          <button
            className="mt-3 rounded-lg bg-blue-600 px-4 py-1.5 text-sm text-white disabled:opacity-50"
            disabled={save.isPending || !name.trim() || actions.length === 0}
            type="button"
            onClick={() => save.mutate()}
          >
            {editingId ? "Save workflow" : "Create workflow"}
          </button>
          {save.isError && <p className="mt-2 text-sm text-red-600">{save.error.message}</p>}
        </div>
      )}

      <WizardsSection workspaceId={workspaceId} appId={appId} types={types.data ?? []} />
    </div>
  );
}
