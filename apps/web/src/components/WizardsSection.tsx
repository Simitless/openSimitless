import { HelpTip } from "@simitless/plugin-sdk/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import {
  api,
  OBJECT_KIND,
  type TypeNode,
  type Wizard,
  type WizardPrefill,
  type WizardRun,
  type WizardStep,
} from "../api";
import { buildInputContext } from "../fieldContext";
import EntryFormPanel from "./EntryFormPanel";
import WizardFlowchart from "./WizardFlowchart";

/**
 * M57 guided wizards — the legacy "workflow" feature read correctly from
 * source: a person is walked through welcome text → ordered create/edit form
 * steps → exit text, with values wired between steps and a journal per run.
 * Spec: legacy/simitless-pro/src/imports/tools/workflowConfig.js.
 */

/** Last record an earlier step produced (repeats supersede older output). */
function producedEntryId(run: WizardRun, stepId: string | undefined): string | null {
  if (!stepId) return null;
  for (let i = run.execOrder.length - 1; i >= 0; i--) {
    const line = run.execOrder[i]!;
    if (line.stepId === stepId && line.entryId) return line.entryId;
  }
  return null;
}

function valueFields(types: TypeNode[], typeId: string | undefined): TypeNode[] {
  if (!typeId) return [];
  return types.filter((node) => node.parentId === typeId && node.kind !== OBJECT_KIND);
}

// ---------------------------------------------------------------- runner ----

function StepRunner({
  workspaceId,
  appId,
  wizard,
  step,
  stepIndex,
  run,
  types,
  advancePending,
  advanceError,
  onProduced,
  onCancelRun,
}: {
  workspaceId: string;
  appId: string;
  wizard: Wizard;
  step: WizardStep;
  stepIndex: number;
  run: WizardRun;
  types: TypeNode[];
  advancePending: boolean;
  advanceError: Error | null;
  onProduced: (entryId?: string) => void;
  onCancelRun: () => void;
}) {
  const allFields = valueFields(types, step.typeId);
  const fields =
    step.fields.length > 0
      ? step.fields
          .map((id) => allFields.find((field) => field.id === id))
          .filter((field): field is TypeNode => Boolean(field))
      : allFields;

  // Records this step reads: prefill `prev` sources + the edit target. Each
  // arrives with the table it came from — the step that produced it names one
  // — which is what a per-type read needs (docs/DESIGN-STORAGE.md §10 Q3).
  const typeOfStep = (stepId: string | undefined): string | null =>
    stepId ? (wizard.steps.find((candidate) => candidate.id === stepId)?.typeId ?? null) : null;
  const targetEntryId = step.kind === "edit" ? producedEntryId(run, step.targetStepId) : null;
  const targetTypeId = step.kind === "edit" ? typeOfStep(step.targetStepId) : null;
  const sourceRefs = [
    ...Object.values(step.prefill)
      .filter((p): p is Extract<WizardPrefill, { src: "prev" }> => p.src === "prev")
      .map((p) => ({ entryId: producedEntryId(run, p.stepId), typeId: typeOfStep(p.stepId) })),
    ...(targetEntryId && targetTypeId ? [{ entryId: targetEntryId, typeId: targetTypeId }] : []),
  ].filter((ref): ref is { entryId: string; typeId: string } => Boolean(ref.entryId && ref.typeId));
  const sourceIds = [...new Set(sourceRefs.map((ref) => ref.entryId))];
  const sources = useQuery({
    queryKey: ["wizard-sources", workspaceId, ...sourceIds],
    enabled: sourceRefs.length > 0,
    queryFn: async () =>
      Object.fromEntries(
        await Promise.all(
          sourceRefs.map(
            async (ref) =>
              [
                ref.entryId,
                (await api.entry(workspaceId, appId, ref.typeId, ref.entryId)).entry.data,
              ] as const,
          ),
        ),
      ),
  });
  const ready = sourceRefs.length === 0 || sources.data !== undefined;

  const initial: Record<string, unknown> = {};
  if (ready) {
    if (step.kind === "edit" && targetEntryId) {
      Object.assign(initial, sources.data?.[targetEntryId] ?? {});
    }
    for (const [fieldId, prefill] of Object.entries(step.prefill)) {
      if (prefill.src === "def") {
        initial[fieldId] = prefill.value;
      } else {
        const sourceEntry = producedEntryId(run, prefill.stepId);
        const value = sourceEntry ? sources.data?.[sourceEntry]?.[prefill.fieldId] : undefined;
        if (value !== undefined) initial[fieldId] = value;
      }
    }
  }

  const create = useMutation({
    mutationFn: (data: Record<string, unknown>) =>
      api.createEntry(workspaceId, appId, { typeId: step.typeId!, data }),
    onSuccess: (entry) => onProduced(entry.id),
  });
  const update = useMutation({
    mutationFn: (data: Record<string, unknown>) =>
      api.updateEntry(workspaceId, appId, targetTypeId!, targetEntryId!, data),
    onSuccess: () => onProduced(targetEntryId!),
  });

  // Silent create and notify steps run from wiring, no form — the server
  // does the actual send for notify (advance.mutate reports no entryId).
  const firedSilent = useRef(false);
  // Fires once when the step becomes ready. The ref guards re-entry, and
  // depending on create.mutate or initial would re-run this every render —
  // each run being a record creation or an email send.
  // biome-ignore lint/correctness/useExhaustiveDependencies: fires once by design, see above
  useEffect(() => {
    if (
      ((step.silent && step.kind === "create") || step.kind === "notify") &&
      ready &&
      !firedSilent.current
    ) {
      firedSilent.current = true;
      if (step.kind === "notify") onProduced();
      else create.mutate(initial);
    }
  }, [ready]);

  const pending = advancePending || create.isPending || update.isPending;
  const error = advanceError ?? create.error ?? update.error;

  if (!ready) return <p className="text-sm text-gray-500 dark:text-gray-400">Loading step data…</p>;
  if (step.kind === "edit" && !targetEntryId)
    return (
      <p className="text-sm text-red-600">
        This step edits the record of step “{step.targetStepId}”, which produced nothing — the
        wizard definition needs fixing.
      </p>
    );
  if (step.kind === "notify")
    return error ? (
      <p className="text-sm text-red-600">Sending failed: {error.message}</p>
    ) : (
      <p className="text-sm text-gray-500 dark:text-gray-400">Sending…</p>
    );
  if (step.silent && step.kind === "create")
    return error ? (
      <p className="text-sm text-red-600">Automatic step failed: {error.message}</p>
    ) : (
      <p className="text-sm text-gray-500 dark:text-gray-400">Running automatic step…</p>
    );

  const typeName = types.find((node) => node.id === step.typeId)?.name ?? "?";
  return (
    <div>
      <p className="mb-1 text-sm font-medium">
        Step {stepIndex + 1} of {wizard.steps.length}
        {step.title
          ? ` — ${step.title}`
          : ` — ${step.kind === "create" ? "New" : "Edit"} ${typeName}`}
      </p>
      <EntryFormPanel
        fields={fields}
        initial={initial}
        pending={pending}
        error={error}
        onSave={(data) => (step.kind === "create" ? create.mutate(data) : update.mutate(data))}
        onCancel={onCancelRun}
        context={buildInputContext(workspaceId, appId, step.typeId ?? undefined)}
        {...(step.kind === "edit" && targetEntryId && targetTypeId
          ? { lockScope: { workspaceId, appId, typeId: targetTypeId, entryId: targetEntryId } }
          : {})}
      />
    </div>
  );
}

function WizardRunner({
  workspaceId,
  appId,
  wizard,
  run: initialRun,
  types,
  onClose,
}: {
  workspaceId: string;
  appId: string;
  wizard: Wizard;
  run: WizardRun;
  types: TypeNode[];
  onClose: () => void;
}) {
  const [run, setRun] = useState(initialRun);
  const [welcomed, setWelcomed] = useState(
    !(wizard.welcomeText && run.execOrder.length === 0 && run.status === "active"),
  );
  const advance = useMutation({
    mutationFn: (input: { stepId: string; entryId?: string }) =>
      api.advanceWizardRun(workspaceId, appId, wizard.id, run.id, input),
    onSuccess: setRun,
  });
  const cancel = useMutation({
    mutationFn: () => api.cancelWizardRun(workspaceId, appId, wizard.id, run.id),
    onSuccess: onClose,
  });

  const step = wizard.steps[run.currentStep];

  return (
    <div className="mb-4 rounded-lg border-2 border-indigo-200 bg-indigo-50/30 p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-indigo-700">
          ▶ {wizard.name}
        </h3>
        <div className="flex items-center gap-3 text-sm">
          {run.status === "active" && (
            <span className="flex items-center gap-1">
              <button
                className="text-gray-500 hover:underline"
                type="button"
                disabled={cancel.isPending}
                onClick={() => cancel.mutate()}
              >
                Cancel run
              </button>
              <HelpTip label="Help about cancelling a run">
                Stops here. The journal keeps what was already done, so the run can be resumed later
                from the runs list.
              </HelpTip>
            </span>
          )}
          <button className="text-gray-500 hover:underline" type="button" onClick={onClose}>
            Close
          </button>
        </div>
      </div>

      {run.status === "done" || (run.status === "active" && !step) ? (
        <div className="text-sm">
          {wizard.exitText && <p className="mb-2 whitespace-pre-wrap">{wizard.exitText}</p>}
          <p className="text-green-700">
            Done — {run.execOrder.filter((line) => line.entryId).length} record(s) touched.
          </p>
        </div>
      ) : !welcomed ? (
        <div className="text-sm">
          <p className="mb-3 whitespace-pre-wrap">{wizard.welcomeText}</p>
          <button
            className="rounded bg-indigo-600 px-4 py-1.5 text-white"
            type="button"
            onClick={() => setWelcomed(true)}
          >
            Begin
          </button>
        </div>
      ) : step ? (
        <StepRunner
          key={run.currentStep}
          workspaceId={workspaceId}
          appId={appId}
          wizard={wizard}
          step={step}
          stepIndex={run.currentStep}
          run={run}
          types={types}
          advancePending={advance.isPending}
          advanceError={advance.error}
          onProduced={(entryId) => advance.mutate({ stepId: step.id, entryId })}
          onCancelRun={() => cancel.mutate()}
        />
      ) : null}
      {cancel.isError && <p className="mt-2 text-sm text-red-600">{cancel.error.message}</p>}
    </div>
  );
}

// ------------------------------------------------------------- runs list ----

/**
 * M57 P2 — resume from the runs journal: active runs reopen at their kept
 * position, cancelled runs re-activate first (the cancel tooltip always
 * promised this), done/history rows just document what happened.
 */
function RunsList({
  workspaceId,
  appId,
  wizard,
  onResume,
}: {
  workspaceId: string;
  appId: string;
  wizard: Wizard;
  onResume: (run: WizardRun) => void;
}) {
  const queryClient = useQueryClient();
  const runs = useQuery({
    queryKey: ["wizard-runs", workspaceId, appId, wizard.id],
    queryFn: () => api.wizardRuns(workspaceId, appId, wizard.id),
  });
  const resume = useMutation({
    mutationFn: (run: WizardRun) =>
      run.status === "cancelled"
        ? api.resumeWizardRun(workspaceId, appId, wizard.id, run.id)
        : Promise.resolve(run),
    onSuccess: (run) => {
      void queryClient.invalidateQueries({
        queryKey: ["wizard-runs", workspaceId, appId, wizard.id],
      });
      onResume(run);
    },
  });
  const badge = (status: WizardRun["status"]) =>
    status === "active"
      ? "bg-indigo-50 text-indigo-700"
      : status === "done"
        ? "bg-green-50 text-green-700"
        : "bg-gray-100 text-gray-500";

  if (runs.isPending)
    return <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">Loading runs…</p>;
  if ((runs.data ?? []).length === 0)
    return <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">No runs yet.</p>;
  return (
    <ul className="mt-2 w-full divide-y rounded border bg-white/60 text-xs">
      {(runs.data ?? []).map((run) => (
        <li key={run.id} className="flex flex-wrap items-center gap-2 px-2 py-1.5">
          <span className={`rounded-full px-2 py-0.5 ${badge(run.status)}`}>{run.status}</span>
          <span className="tabular-nums text-gray-500">
            step {Math.min(run.currentStep + 1, wizard.steps.length)}/{wizard.steps.length}
          </span>
          <span className="text-gray-500 dark:text-gray-400">
            started {new Date(run.startedAt).toLocaleString()}
            {run.finishedAt ? ` · ended ${new Date(run.finishedAt).toLocaleString()}` : ""}
          </span>
          <span className="tabular-nums text-gray-500 dark:text-gray-400">
            {run.execOrder.filter((line) => line.entryId).length} record(s)
          </span>
          {run.status !== "done" && wizard.enabled && (
            <button
              className="ml-auto text-indigo-600 hover:underline"
              type="button"
              disabled={resume.isPending}
              onClick={() => resume.mutate(run)}
            >
              {run.status === "active" ? "Resume" : "Reopen"}
            </button>
          )}
        </li>
      ))}
      {resume.isError && (
        <li className="px-2 py-1.5 text-red-600">{(resume.error as Error).message}</li>
      )}
    </ul>
  );
}

// ---------------------------------------------------------------- editor ----

/**
 * M57 P2 — per-wizard start/cancel restriction, the same allow-list UI as
 * `AppSettingsPanel`'s "Member access" (M26 `restrictedTo`): NULL = every
 * member holding the workspace-wide `wizard.start`/`wizard.cancel`
 * capability; a list narrows that to just them (+ admins).
 */
function WizardAccessControl({
  workspaceId,
  restrictedTo,
  onChange,
}: {
  workspaceId: string;
  restrictedTo: string[] | null;
  onChange: (restrictedTo: string[] | null) => void;
}) {
  const members = useQuery({
    queryKey: ["workspaces", workspaceId, "members"],
    queryFn: () => api.members(workspaceId),
  });
  return (
    <div className="mb-2 rounded border p-2 text-xs">
      <label className="mb-1 flex items-center gap-2">
        <input
          type="checkbox"
          data-testid="wizard-restrict-toggle"
          checked={restrictedTo !== null}
          onChange={(event) => onChange(event.target.checked ? [] : null)}
        />
        Restrict who can start/cancel this wizard (admins always may)
      </label>
      {restrictedTo !== null && (
        <div className="flex flex-wrap gap-3">
          {(members.data ?? [])
            .filter((member) => member.role !== "admin" && member.role !== "owner")
            .map((member) => (
              <label key={member.userId} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  data-testid={`wizard-restrict-member-${member.userId}`}
                  checked={restrictedTo.includes(member.userId)}
                  onChange={(event) =>
                    onChange(
                      event.target.checked
                        ? [...restrictedTo, member.userId]
                        : restrictedTo.filter((id) => id !== member.userId),
                    )
                  }
                />
                {member.name || member.email}
              </label>
            ))}
        </div>
      )}
    </div>
  );
}

function WizardEditor({
  workspaceId,
  appId,
  wizard,
  types,
  tables,
  onClose,
}: {
  workspaceId: string;
  appId: string;
  wizard: Wizard;
  types: TypeNode[];
  tables: TypeNode[];
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Wizard>(wizard);
  const save = useMutation({
    mutationFn: () =>
      api.updateWizard(workspaceId, appId, wizard.id, {
        name: draft.name,
        welcomeText: draft.welcomeText ?? null,
        exitText: draft.exitText ?? null,
        steps: draft.steps,
        restrictedTo: draft.restrictedTo ?? null,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["wizards", workspaceId, appId] });
      onClose();
    },
  });
  return (
    <div className="mb-4 rounded-lg border bg-gray-50/60 p-4" data-testid="wizard-editor">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <input
          className="rounded border px-2 py-1 text-sm font-medium"
          value={draft.name}
          onChange={(event) => setDraft({ ...draft, name: event.target.value })}
        />
        <button
          className="rounded bg-gray-800 px-3 py-1 text-sm text-white disabled:opacity-50"
          type="button"
          disabled={save.isPending || draft.steps.length === 0}
          onClick={() => save.mutate()}
        >
          Save wizard
        </button>
        <button className="text-sm text-gray-500 hover:underline" type="button" onClick={onClose}>
          Close
        </button>
      </div>
      <WizardAccessControl
        workspaceId={workspaceId}
        restrictedTo={Array.isArray(draft.restrictedTo) ? draft.restrictedTo : null}
        onChange={(restrictedTo) => setDraft({ ...draft, restrictedTo })}
      />
      <WizardFlowchart
        welcomeText={draft.welcomeText ?? ""}
        exitText={draft.exitText ?? ""}
        onWelcomeTextChange={(text) => setDraft({ ...draft, welcomeText: text || null })}
        onExitTextChange={(text) => setDraft({ ...draft, exitText: text || null })}
        steps={draft.steps}
        types={types}
        tables={tables}
        onStepsChange={(steps) => setDraft({ ...draft, steps })}
      />
      {save.isError && <p className="mt-2 text-sm text-red-600">{save.error.message}</p>}
    </div>
  );
}

// --------------------------------------------------------------- section ----

export default function WizardsSection({
  workspaceId,
  appId,
  types,
  canEdit = true,
}: {
  workspaceId: string;
  appId: string;
  types: TypeNode[];
  /** False leaves a list of wizards to run: no editing, no adding, no deleting. */
  canEdit?: boolean;
}) {
  const queryClient = useQueryClient();
  const wizardsQuery = useQuery({
    queryKey: ["wizards", workspaceId, appId],
    queryFn: () => api.wizards(workspaceId, appId),
  });
  const tables = types.filter((node) => node.kind === OBJECT_KIND && node.parentId === null);
  const [name, setName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [running, setRunning] = useState<{ wizard: Wizard; run: WizardRun } | null>(null);
  const [runsOpenId, setRunsOpenId] = useState<string | null>(null);

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["wizards", workspaceId, appId] });
  const create = useMutation({
    mutationFn: () => api.createWizard(workspaceId, appId, { name: name.trim() }),
    onSuccess: (wizard) => {
      setName("");
      void invalidate();
      setEditingId(wizard.id);
    },
  });
  const toggle = useMutation({
    mutationFn: (wizard: Wizard) =>
      api.updateWizard(workspaceId, appId, wizard.id, { enabled: !wizard.enabled }),
    onSuccess: () => void invalidate(),
  });
  const remove = useMutation({
    mutationFn: (wizardId: string) => api.deleteWizard(workspaceId, appId, wizardId),
    onSuccess: () => void invalidate(),
  });
  const start = useMutation({
    mutationFn: (wizard: Wizard) =>
      api.startWizardRun(workspaceId, appId, wizard.id).then((run) => ({ wizard, run })),
    onSuccess: setRunning,
  });

  const wizards = wizardsQuery.data ?? [];
  const editing = wizards.find((wizard) => wizard.id === editingId);

  return (
    <section className="mt-8">
      <h2 className="mb-1 text-lg font-semibold">Guided wizards</h2>
      <p className="mb-3 text-sm text-gray-500">
        Walk someone through creating and editing records step by step — welcome text, ordered
        forms, values carried between steps, a journal per run.
      </p>

      {running && (
        <WizardRunner
          workspaceId={workspaceId}
          appId={appId}
          wizard={running.wizard}
          run={running.run}
          types={types}
          onClose={() => setRunning(null)}
        />
      )}
      {editing && (
        <WizardEditor
          key={editing.id}
          workspaceId={workspaceId}
          appId={appId}
          wizard={editing}
          types={types}
          tables={tables}
          onClose={() => setEditingId(null)}
        />
      )}

      <ul className="space-y-2">
        {wizards.map((wizard) => (
          <li
            key={wizard.id}
            className="flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm"
          >
            <span className="font-medium">{wizard.name}</span>
            <span className="text-xs text-gray-500 dark:text-gray-400">
              {wizard.steps.length} step{wizard.steps.length === 1 ? "" : "s"}
            </span>
            <button
              className="rounded bg-indigo-600 px-3 py-1 text-white disabled:opacity-50"
              type="button"
              disabled={!wizard.enabled || wizard.steps.length === 0 || start.isPending}
              onClick={() => start.mutate(wizard)}
            >
              ▶ Run
            </button>
            {canEdit && (
              <button
                className="text-gray-500 hover:underline"
                type="button"
                onClick={() => setEditingId(wizard.id)}
              >
                Edit
              </button>
            )}
            <button
              className="text-gray-500 hover:underline"
              type="button"
              onClick={() => setRunsOpenId((current) => (current === wizard.id ? null : wizard.id))}
            >
              {runsOpenId === wizard.id ? "Hide runs" : "Runs"}
            </button>
            {canEdit && (
              <>
                <label className="flex items-center gap-1 text-xs text-gray-500">
                  <input
                    type="checkbox"
                    checked={wizard.enabled}
                    onChange={() => toggle.mutate(wizard)}
                  />
                  active
                </label>
                <button
                  className="text-xs text-red-600 hover:underline"
                  type="button"
                  onClick={() => remove.mutate(wizard.id)}
                >
                  delete
                </button>
              </>
            )}
            {runsOpenId === wizard.id && (
              <RunsList
                workspaceId={workspaceId}
                appId={appId}
                wizard={wizard}
                onResume={(run) => setRunning({ wizard, run })}
              />
            )}
          </li>
        ))}
        {wizards.length === 0 && (
          <li className="text-sm text-gray-500 dark:text-gray-400">No wizards yet.</li>
        )}
      </ul>
      {start.isError && <p className="mt-2 text-sm text-red-600">{start.error.message}</p>}

      {canEdit && (
        <form
          className="mt-3 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (name.trim()) create.mutate();
          }}
        >
          <input
            className="rounded-lg border px-3 py-1.5 text-sm"
            placeholder="New wizard name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <button className="rounded-lg border px-3 py-1.5 text-sm" type="submit">
            Add wizard
          </button>
        </form>
      )}
    </section>
  );
}
