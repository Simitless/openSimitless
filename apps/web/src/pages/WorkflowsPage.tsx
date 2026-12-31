import { useAppBuilding } from "../appBuilding";
import BuildToggle from "../components/BuildToggle";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { api, type FilterTree, OBJECT_KIND, type Workflow } from "../api";
import WizardsSection from "../components/WizardsSection";
import ScheduleZoneNote from "../components/ScheduleZoneNote";
import FilterGroupBuilder, { countConditions, EMPTY_TREE } from "../components/FilterBuilder";
import { ConfigFieldControl } from "../components/WorkflowConfigField";
import WorkflowFlowchart from "../components/WorkflowFlowchart";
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
  // Running a workflow or a wizard is using the app; defining one is building
  // it. In use this page is a list of things to run.
  const { access, building } = useAppBuilding(workspaceId, appId);
  const editing = building && access.can("workflow.edit", { appId });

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

  // What this deployment can trigger on and do (M44 P1) — the editor's
  // pickers and per-step forms render from these rather than a fixed list.
  const triggerKinds = useQuery({
    queryKey: ["workflow-trigger-kinds"],
    queryFn: () => api.workflowTriggerKinds(),
  });
  const actionKinds = useQuery({
    queryKey: ["workflow-action-kinds"],
    queryFn: () => api.workflowActionKinds(),
  });
  const triggerLabel = (kind: string) =>
    triggerKinds.data?.find((candidate) => candidate.kind === kind)?.label ?? kind;
  /** Can this workflow only be started with the Run button? (no events, not scheduled) */
  const isManualLike = (trigger: Workflow["trigger"]) => {
    const meta = triggerKinds.data?.find((candidate) => candidate.kind === trigger.kind);
    return meta ? meta.events.length === 0 && !meta.scheduled : trigger.kind === "manual";
  };

  // Editor draft state — shared by "new" and "edit existing". editingId
  // null = creating; a workflow id = editing that workflow.
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [triggerKind, setTriggerKind] = useState("entryCreated");
  /** The trigger's own config, keyed by field — `typeId`, `cron`, or a third-party trigger's own keys. */
  const [triggerConfig, setTriggerConfig] = useState<Record<string, unknown>>({});
  /** B164 — the records a run goes through one by one; null = it runs once. */
  const [each, setEach] = useState<FilterTree | null>(null);
  const [actions, setActions] = useState<Workflow["actions"]>([]);

  const appFields = (types.data ?? [])
    .filter((node) => node.kind !== OBJECT_KIND)
    .map((node) => ({
      id: node.id,
      name: node.name,
      tableName: (types.data ?? []).find((table) => table.id === node.parentId)?.name ?? "",
    }));

  /**
   * What a step condition may ask about: the columns of the table the trigger
   * names, and nothing else.
   *
   * The engine evaluates a condition against the *triggering record*, so a
   * filter over another table's columns could never be true — offering one
   * would let a maker build a guard that silently stops every run. A trigger
   * with no table (a schedule) therefore offers no condition at all.
   */
  const conditionTypeId =
    typeof triggerConfig.typeId === "string" ? (triggerConfig.typeId as string) : null;
  const conditionFields = (types.data ?? []).filter(
    (node) => node.kind !== OBJECT_KIND && node.parentId === conditionTypeId,
  );
  const fieldTypes = useQuery({ queryKey: ["field-types"], queryFn: api.fieldTypes });
  const operatorsFor = (fieldId: string): string[] => {
    const field = conditionFields.find((node) => node.id === fieldId);
    return fieldTypes.data?.find((meta) => meta.kind === field?.kind)?.operators ?? [];
  };

  const openNew = () => {
    setEditingId(null);
    setName("");
    setTriggerKind("entryCreated");
    setTriggerConfig({});
    setEach(null);
    setActions([]);
    setOpen(true);
  };
  const openEdit = (workflow: Workflow) => {
    setEditingId(workflow.id);
    setName(workflow.name);
    setTriggerKind(workflow.trigger.kind);
    const { kind: _kind, each: savedEach, ...config } = workflow.trigger;
    setTriggerConfig(config);
    setEach(savedEach ?? null);
    setActions(workflow.actions);
    setOpen(true);
  };

  // A trigger that fires on an event brings its own record; the others have to
  // be told which, and need a table to look in.
  const canIterate =
    conditionTypeId !== null &&
    triggerKinds.data?.find((candidate) => candidate.kind === triggerKind)?.events.length === 0;

  const save = useMutation({
    mutationFn: () => {
      const triggerMeta = triggerKinds.data?.find((candidate) => candidate.kind === triggerKind);
      // Only the fields the selected trigger actually declares — mirrors how
      // an action's `config` resets on a kind switch, so a stray `cron` left
      // over from a previous kind never rides along.
      const declaredConfig = Object.fromEntries(
        (triggerMeta?.configFields ?? [])
          .map((field) => [field.key, triggerConfig[field.key]])
          .filter(([, value]) => value !== "" && value !== undefined),
      );
      const payload = {
        name: name.trim(),
        trigger: {
          kind: triggerKind,
          ...declaredConfig,
          // Only where the control for it is on screen: see `canIterate`.
          ...(each && canIterate ? { each } : {}),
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

  const selectedTriggerMeta = triggerKinds.data?.find(
    (candidate) => candidate.kind === triggerKind,
  );
  const triggerControls = (
    <span
      className="inline-flex flex-wrap items-center gap-1 text-sm"
      data-testid="workflow-trigger-controls"
    >
      <select
        className="rounded border px-2 py-1"
        data-testid="workflow-trigger-kind"
        value={triggerKind}
        onChange={(event) => setTriggerKind(event.target.value)}
      >
        {(triggerKinds.data ?? []).map((candidate) => (
          <option key={candidate.kind} value={candidate.kind}>
            {candidate.label}
          </option>
        ))}
      </select>
      {(selectedTriggerMeta?.configFields ?? []).map((field) => (
        <ConfigFieldControl
          // Keyed by kind too — see WorkflowFlowchart's ActionEditor for why.
          key={`${triggerKind}:${field.key}`}
          field={field}
          value={triggerConfig[field.key]}
          onChange={(value) => {
            setTriggerConfig((prev) => ({ ...prev, [field.key]: value }));
            // The conditions were about the other table's columns.
            if (field.key === "typeId" && each) setEach(EMPTY_TREE);
          }}
          tables={tables}
          appFields={appFields}
        />
      ))}
      {selectedTriggerMeta?.configFields?.some((field) => field.kind === "cron") && (
        <ScheduleZoneNote workspaceId={workspaceId} />
      )}
    </span>
  );

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-4 flex items-baseline justify-between">
        <h2 className="text-lg font-semibold">Workflows</h2>
        <span className="flex items-center gap-3">
          <Link
            className="text-sm text-blue-600 hover:underline"
            to="/w/$workspaceId/a/$appId"
            params={{ workspaceId, appId }}
          >
            ← Back to data
          </Link>
          <BuildToggle workspaceId={workspaceId} appId={appId} onDone={() => setOpen(false)} />
        </span>
      </div>

      <ul className="mb-4 divide-y rounded-lg border">
        {(workflows.data ?? []).map((workflow) => (
          <li key={workflow.id} className="flex items-center justify-between px-4 py-3">
            <div>
              <span
                className={
                  workflow.enabled ? "font-medium" : "font-medium text-gray-500 dark:text-gray-400"
                }
              >
                {workflow.name}
              </span>
              <span className="ml-2 text-sm text-gray-500 dark:text-gray-400">
                {triggerLabel(workflow.trigger.kind)}
                {workflow.trigger.each ? " · for each matching record" : ""} ·{" "}
                {workflow.actions.length} step(s)
                {run.variables === workflow.id && run.data?.records !== undefined && (
                  <span data-testid="workflow-run-records">
                    {" "}
                    — started for {run.data.records} record(s)
                  </span>
                )}
                {run.variables === workflow.id && run.isError && (
                  <span className="text-red-600"> — {run.error.message}</span>
                )}
              </span>
            </div>
            <div className="flex items-center gap-3 text-sm">
              {isManualLike(workflow.trigger) && (
                <button
                  className="rounded border px-2 py-1 hover:bg-gray-50 dark:hover:bg-gray-800"
                  type="button"
                  onClick={() => run.mutate(workflow.id)}
                >
                  Run
                </button>
              )}
              {editing && (
                <>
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
                    className="text-red-600 dark:text-red-400 hover:underline"
                    type="button"
                    onClick={() => remove.mutate(workflow.id)}
                  >
                    Delete
                  </button>
                </>
              )}
            </div>
          </li>
        ))}
        {workflows.data?.length === 0 && (
          <li className="px-4 py-3 text-gray-500 dark:text-gray-400">No workflows yet.</li>
        )}
      </ul>

      {editing && !open && (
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

      {editing && (
        <AiWorkflowDraftPanel
          workspaceId={workspaceId}
          appId={appId}
          onCreated={() => void invalidate()}
        />
      )}

      {editing && open && (
        <div className="rounded-lg border p-4">
          <div className="mb-3 flex items-center justify-between">
            <input
              className="rounded-lg border px-3 py-1.5 text-sm"
              placeholder="Workflow name"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <button
              className="text-sm text-gray-500 dark:text-gray-400 hover:text-gray-600"
              type="button"
              onClick={() => setOpen(false)}
            >
              Cancel
            </button>
          </div>

          <WorkflowFlowchart
            triggerNode={triggerControls}
            actions={actions}
            actionKinds={actionKinds.data ?? []}
            tables={tables}
            fields={appFields}
            conditionFields={conditionFields}
            operatorsFor={operatorsFor}
            onActionsChange={setActions}
          />

          {/* Under the canvas, not in the trigger's box on it: a filter grows
              as conditions are added, and would cover the step below. */}
          {canIterate && (
            <div className="mt-3 text-sm">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  data-testid="workflow-each-toggle"
                  checked={each !== null}
                  onChange={(event) => setEach(event.target.checked ? EMPTY_TREE : null)}
                />
                Run the steps once for each matching record
              </label>
              {each && (
                <div className="mt-2 rounded-lg border p-2" data-testid="workflow-each-filter">
                  {countConditions(each) === 0 && (
                    <p className="mb-1 text-xs text-amber-700 dark:text-amber-400">
                      With no condition, the steps run for every record of the table.
                    </p>
                  )}
                  <FilterGroupBuilder
                    fields={conditionFields}
                    group={each}
                    operatorsFor={operatorsFor}
                    onChange={setEach}
                  />
                </div>
              )}
            </div>
          )}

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

      <WizardsSection
        workspaceId={workspaceId}
        appId={appId}
        types={types.data ?? []}
        canEdit={editing}
      />
    </div>
  );
}
