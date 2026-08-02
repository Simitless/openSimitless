import type { ReactNode } from "react";
import { useState } from "react";
import type { Workflow, WorkflowActionMeta } from "../api";
import { ConfigFieldControl } from "./WorkflowConfigField";

/**
 * M45: the visual workflow editor (legacy parity — the legacy platform drew
 * workflows as a top-to-bottom flowchart with clickable step nodes and green
 * "+" insert-between nodes). Renders a workflow's trigger → actions → end as
 * a vertical chain; click a step to edit it inline, "+" to insert, ↑↓ to
 * reorder. Linear chains only, which is exactly what the engine runs.
 *
 * The kind picker and each step's form render from `actionKinds` — the
 * deployment's own `GET /meta/workflow-actions` (M44 P1) — rather than a
 * fixed list of four, which is what makes an installed third-party action
 * (a Slack post, a connector sync) appear here with no UI change.
 */

type WorkflowAction = Workflow["actions"][number];
type AppField = { id: string; name: string; tableName: string };

/** Decorative only — a kind this build has no icon for still renders fine. */
const ACTION_ICONS: Record<string, string> = {
  createEntry: "➕",
  updateEntry: "✏️",
  webhook: "🔗",
  ai: "✨",
};

/**
 * A one-line hint of what a step does, read generically off whichever of its
 * configured fields is set first — the first `type` names its table, a
 * `url`/`template` value is shown as-is, so a third-party action summarizes
 * the same way a built-in does.
 */
function actionSummary(
  action: WorkflowAction,
  meta: WorkflowActionMeta | undefined,
  tables: { id: string; name: string }[],
): string {
  if (!meta) return "";
  const config = action.config as Record<string, unknown>;
  for (const field of meta.configFields) {
    const value = config[field.key];
    const empty =
      value === undefined ||
      value === "" ||
      (typeof value === "object" && value !== null && Object.keys(value).length === 0);
    if (empty) {
      if (field.required) return `(set ${field.label.toLowerCase()})`;
      continue;
    }
    if (field.kind === "type") {
      const table = tables.find((t) => t.id === value)?.name;
      return table ? `in ${table}` : String(value);
    }
    if (typeof value === "string") return value.length > 40 ? `“${value.slice(0, 40)}…”` : value;
  }
  return "";
}

function ActionEditor({
  action,
  actionKinds,
  tables,
  fields,
  onChange,
}: {
  action: WorkflowAction;
  actionKinds: WorkflowActionMeta[];
  tables: { id: string; name: string }[];
  fields: AppField[];
  onChange: (action: WorkflowAction) => void;
}) {
  const meta = actionKinds.find((candidate) => candidate.kind === action.kind);
  const setConfig = (key: string, value: unknown) =>
    onChange({ ...action, config: { ...action.config, [key]: value } });

  return (
    <div
      className="flex flex-wrap items-center gap-2 border-t bg-gray-50 p-2 text-sm dark:bg-gray-800"
      data-testid="workflow-action-editor"
    >
      <select
        className="rounded border px-2 py-1"
        data-testid="workflow-action-kind"
        value={action.kind}
        onChange={(event) => onChange({ kind: event.target.value, config: {} })}
      >
        {actionKinds.map((candidate) => (
          <option key={candidate.kind} value={candidate.kind}>
            {candidate.label}
          </option>
        ))}
      </select>

      {(meta?.configFields ?? []).map((field) => (
        // Keyed by kind too: switching kind clears `config`, and a field
        // control with its own local state (the `record` JSON editor) must
        // remount rather than keep showing the previous kind's stale text.
        <ConfigFieldControl
          key={`${action.kind}:${field.key}`}
          field={field}
          value={(action.config as Record<string, unknown>)[field.key]}
          onChange={(value) => setConfig(field.key, value)}
          tables={tables}
          appFields={fields}
        />
      ))}
    </div>
  );
}

/** A green "+" insert node between steps (legacy event_addStep). */
function InsertNode({ onInsert }: { onInsert: () => void }) {
  return (
    <div className="flex flex-col items-center">
      <div className="h-3 w-px bg-gray-300 dark:bg-gray-600" />
      <button
        type="button"
        onClick={onInsert}
        title="Insert a step here"
        className="flex h-5 w-5 items-center justify-center rounded-full border border-green-400 bg-green-50 text-xs text-green-600 hover:bg-green-100 dark:bg-green-950"
      >
        +
      </button>
      <div className="h-3 w-px bg-gray-300 dark:bg-gray-600" />
    </div>
  );
}

function Connector() {
  return <div className="mx-auto h-4 w-px bg-gray-300 dark:bg-gray-600" />;
}

export default function WorkflowFlowchart({
  triggerNode,
  actions,
  actionKinds,
  tables,
  fields,
  onActionsChange,
}: {
  /** Rendered inside the trigger box (summary or editable controls). */
  triggerNode: ReactNode;
  actions: WorkflowAction[];
  /** This deployment's available actions (`GET /meta/workflow-actions`). */
  actionKinds: WorkflowActionMeta[];
  tables: { id: string; name: string }[];
  fields: AppField[];
  onActionsChange: (actions: WorkflowAction[]) => void;
}) {
  const [expanded, setExpanded] = useState<number | null>(actions.length === 0 ? null : 0);

  const insertAt = (index: number) => {
    const next = [...actions];
    next.splice(index, 0, { kind: actionKinds[0]?.kind ?? "webhook", config: {} });
    onActionsChange(next);
    setExpanded(index);
  };
  const updateAt = (index: number, action: WorkflowAction) =>
    onActionsChange(actions.map((a, i) => (i === index ? action : a)));
  const removeAt = (index: number) => {
    onActionsChange(actions.filter((_, i) => i !== index));
    setExpanded(null);
  };
  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= actions.length) return;
    const next = [...actions];
    [next[index], next[target]] = [next[target]!, next[index]!];
    onActionsChange(next);
  };

  return (
    <div className="flex flex-col items-center py-2">
      {/* Trigger */}
      <div className="w-full max-w-md rounded-lg border-2 border-blue-300 bg-blue-50 p-3 text-center text-sm dark:border-blue-800 dark:bg-blue-950">
        <span className="mr-1">▶</span>
        {triggerNode}
      </div>

      <InsertNode onInsert={() => insertAt(0)} />

      {actions.map((action, index) => {
        const meta = actionKinds.find((candidate) => candidate.kind === action.kind);
        return (
          <div key={index} className="flex w-full max-w-md flex-col items-stretch">
            <div className="overflow-hidden rounded-lg border">
              <button
                type="button"
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
                onClick={() => setExpanded(expanded === index ? null : index)}
              >
                <span>{ACTION_ICONS[action.kind] ?? "⚙️"}</span>
                <span className="font-medium">{meta?.label ?? action.kind}</span>
                <span className="truncate text-gray-400">
                  {actionSummary(action, meta, tables)}
                </span>
                <span className="ml-auto flex items-center gap-1 text-gray-300">
                  <span
                    role="button"
                    tabIndex={0}
                    className="px-1 hover:text-gray-600"
                    title="Move up"
                    onClick={(e) => {
                      e.stopPropagation();
                      move(index, -1);
                    }}
                  >
                    ↑
                  </span>
                  <span
                    role="button"
                    tabIndex={0}
                    className="px-1 hover:text-gray-600"
                    title="Move down"
                    onClick={(e) => {
                      e.stopPropagation();
                      move(index, 1);
                    }}
                  >
                    ↓
                  </span>
                  <span
                    role="button"
                    tabIndex={0}
                    className="px-1 hover:text-red-500"
                    title="Remove"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeAt(index);
                    }}
                  >
                    ✕
                  </span>
                  <span className="px-1">{expanded === index ? "▾" : "▸"}</span>
                </span>
              </button>
              {expanded === index && (
                <ActionEditor
                  action={action}
                  actionKinds={actionKinds}
                  tables={tables}
                  fields={fields}
                  onChange={(updated) => updateAt(index, updated)}
                />
              )}
            </div>
            <InsertNode onInsert={() => insertAt(index + 1)} />
          </div>
        );
      })}

      {/* End */}
      <div className="rounded-full border bg-gray-100 px-4 py-1 text-xs text-gray-500 dark:bg-gray-800">
        ■ End
      </div>
      {actions.length === 0 && (
        <>
          <Connector />
          <p className="text-xs text-gray-400">Click + to add the first step.</p>
        </>
      )}
    </div>
  );
}
