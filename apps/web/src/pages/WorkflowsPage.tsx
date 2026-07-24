import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { api, OBJECT_KIND, type Workflow } from "../api";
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

const TRIGGER_LABELS: Record<string, string> = {
  manual: "Manual",
  entryCreated: "When an entry is created",
  entryUpdated: "When an entry is updated",
  schedule: "On a schedule (cron)",
};

function ActionEditor({
  action,
  tables,
  fields,
  onChange,
  onRemove,
}: {
  action: Workflow["actions"][number];
  tables: { id: string; name: string }[];
  /** Every field of the app, labelled with its table (AI-step target). */
  fields: { id: string; name: string; tableName: string }[];
  onChange: (action: Workflow["actions"][number]) => void;
  onRemove: () => void;
}) {
  const [dataText, setDataText] = useState(JSON.stringify(action.config.data ?? {}, null, 0));
  const [dataError, setDataError] = useState(false);

  const setConfig = (patch: Record<string, unknown>) =>
    onChange({ ...action, config: { ...action.config, ...patch } });

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border p-2 text-sm">
      <select
        className="rounded border px-2 py-1"
        value={action.kind}
        onChange={(event) =>
          onChange({ kind: event.target.value as Workflow["actions"][number]["kind"], config: {} })
        }
      >
        <option value="createEntry">Create entry</option>
        <option value="updateEntry">Update triggering entry</option>
        <option value="webhook">Webhook</option>
        <option value="ai">AI (workspace provider)</option>
      </select>

      {action.kind === "createEntry" && (
        <select
          className="rounded border px-2 py-1"
          value={typeof action.config.typeId === "string" ? action.config.typeId : ""}
          onChange={(event) => setConfig({ typeId: event.target.value || undefined })}
        >
          <option value="">target table…</option>
          {tables.map((table) => (
            <option key={table.id} value={table.id}>
              {table.name}
            </option>
          ))}
        </select>
      )}

      {(action.kind === "createEntry" || action.kind === "updateEntry") && (
        <input
          className={`w-72 rounded border px-2 py-1 font-mono text-xs ${dataError ? "border-red-400" : ""}`}
          placeholder='{"fieldId": "value or {{fieldId}}"}'
          value={dataText}
          onChange={(event) => {
            setDataText(event.target.value);
            try {
              setConfig({ data: JSON.parse(event.target.value) });
              setDataError(false);
            } catch {
              setDataError(true);
            }
          }}
        />
      )}

      {action.kind === "webhook" && (
        <input
          className="w-72 rounded border px-2 py-1"
          type="url"
          placeholder="https://example.com/hook"
          value={typeof action.config.url === "string" ? action.config.url : ""}
          onChange={(event) => setConfig({ url: event.target.value })}
        />
      )}

      {action.kind === "ai" && (
        <>
          <input
            className="w-80 rounded border px-2 py-1"
            placeholder='prompt, e.g. Classify the mood of: {{fieldId}}'
            value={typeof action.config.prompt === "string" ? action.config.prompt : ""}
            onChange={(event) => setConfig({ prompt: event.target.value })}
          />
          <select
            className="rounded border px-2 py-1"
            value={typeof action.config.targetFieldId === "string" ? action.config.targetFieldId : ""}
            onChange={(event) => setConfig({ targetFieldId: event.target.value || undefined })}
          >
            <option value="">answer field…</option>
            {fields.map((field) => (
              <option key={field.id} value={field.id}>
                {field.tableName} · {field.name}
              </option>
            ))}
          </select>
        </>
      )}

      <button className="text-gray-400 hover:text-red-500" type="button" onClick={onRemove}>
        ×
      </button>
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

  const [name, setName] = useState("");
  const [triggerKind, setTriggerKind] = useState<Workflow["trigger"]["kind"]>("entryCreated");
  const [triggerTypeId, setTriggerTypeId] = useState("");
  const [triggerCron, setTriggerCron] = useState("0 9 * * *");
  const [actions, setActions] = useState<Workflow["actions"]>([]);

  const create = useMutation({
    mutationFn: () =>
      api.createWorkflow(workspaceId, appId, {
        name: name.trim(),
        trigger: {
          kind: triggerKind,
          typeId: triggerTypeId || undefined,
          ...(triggerKind === "schedule" ? { cron: triggerCron } : {}),
        },
        actions,
      }),
    onSuccess: () => {
      setName("");
      setActions([]);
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

      <ul className="mb-6 divide-y rounded-lg border">
        {(workflows.data ?? []).map((workflow) => (
          <li key={workflow.id} className="flex items-center justify-between px-4 py-3">
            <div>
              <span className={workflow.enabled ? "font-medium" : "font-medium text-gray-400"}>
                {workflow.name}
              </span>
              <span className="ml-2 text-sm text-gray-400">
                {TRIGGER_LABELS[workflow.trigger.kind]} · {workflow.actions.length} action(s)
              </span>
            </div>
            <div className="flex items-center gap-3 text-sm">
              {workflow.trigger.kind === "manual" && (
                <button
                  className="rounded border px-2 py-1 hover:bg-gray-50"
                  type="button"
                  onClick={() => run.mutate(workflow.id)}
                >
                  Run
                </button>
              )}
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

      <AiWorkflowDraftPanel
        workspaceId={workspaceId}
        appId={appId}
        onCreated={() => void invalidate()}
      />

      <div className="rounded-lg border p-4">
        <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
          New workflow
        </h3>
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <input
            className="rounded-lg border px-3 py-1.5"
            placeholder="Workflow name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <select
            className="rounded-lg border px-2 py-1.5"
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
              className="rounded-lg border px-2 py-1.5"
              value={triggerTypeId}
              onChange={(event) => setTriggerTypeId(event.target.value)}
            >
              <option value="">any table</option>
              {tables.map((table) => (
                <option key={table.id} value={table.id}>
                  {table.name}
                </option>
              ))}
            </select>
          )}
          {triggerKind === "schedule" && (
            <input
              className="rounded-lg border px-3 py-1.5 font-mono"
              title="cron expression (min hour day month weekday)"
              placeholder="0 9 * * *"
              value={triggerCron}
              onChange={(event) => setTriggerCron(event.target.value)}
            />
          )}
        </div>

        <div className="mb-3 space-y-2">
          {actions.map((action, index) => (
            <ActionEditor
              key={index}
              action={action}
              tables={tables}
              fields={(types.data ?? [])
                .filter((node) => node.kind !== OBJECT_KIND)
                .map((node) => ({
                  id: node.id,
                  name: node.name,
                  tableName:
                    (types.data ?? []).find((table) => table.id === node.parentId)?.name ?? "",
                }))}
              onChange={(updated) =>
                setActions((previous) => previous.map((a, i) => (i === index ? updated : a)))
              }
              onRemove={() => setActions((previous) => previous.filter((_, i) => i !== index))}
            />
          ))}
          <button
            className="rounded-lg border px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-50"
            type="button"
            onClick={() =>
              setActions((previous) => [...previous, { kind: "webhook", config: {} }])
            }
          >
            + action
          </button>
        </div>

        <button
          className="rounded-lg bg-blue-600 px-4 py-1.5 text-sm text-white disabled:opacity-50"
          disabled={create.isPending || !name.trim() || actions.length === 0}
          type="button"
          onClick={() => create.mutate()}
        >
          Create workflow
        </button>
        {create.isError && <p className="mt-2 text-sm text-red-600">{create.error.message}</p>}
      </div>
    </div>
  );
}
