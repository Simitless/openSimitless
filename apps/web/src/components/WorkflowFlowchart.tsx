import type { ReactNode } from "react";
import { useState } from "react";
import type { Workflow } from "../api";

/**
 * M45: the visual workflow editor (legacy parity — the legacy platform drew
 * workflows as a top-to-bottom flowchart with clickable step nodes and green
 * "+" insert-between nodes). Renders a workflow's trigger → actions → end as
 * a vertical chain; click a step to edit it inline, "+" to insert, ↑↓ to
 * reorder. Linear chains only, which is exactly what the engine runs.
 */

type WorkflowAction = Workflow["actions"][number];
type AppField = { id: string; name: string; tableName: string };

export const TRIGGER_LABELS: Record<string, string> = {
  manual: "Manual",
  entryCreated: "When an entry is created",
  entryUpdated: "When an entry is updated",
  schedule: "On a schedule (cron)",
};

const ACTION_META: Record<string, { icon: string; label: string }> = {
  createEntry: { icon: "➕", label: "Create entry" },
  updateEntry: { icon: "✏️", label: "Update triggering entry" },
  webhook: { icon: "🔗", label: "Webhook" },
  ai: { icon: "✨", label: "AI step" },
};

function actionSummary(action: WorkflowAction, tables: { id: string; name: string }[]): string {
  const config = action.config as Record<string, unknown>;
  switch (action.kind) {
    case "createEntry": {
      const table = tables.find((t) => t.id === config.typeId)?.name;
      return table ? `in ${table}` : "(pick a data type)";
    }
    case "webhook":
      return typeof config.url === "string" && config.url ? config.url : "(set a URL)";
    case "ai":
      return typeof config.prompt === "string" && config.prompt
        ? `“${String(config.prompt).slice(0, 40)}…”`
        : "(set a prompt)";
    default:
      return "";
  }
}

function ActionEditor({
  action,
  tables,
  fields,
  onChange,
}: {
  action: WorkflowAction;
  tables: { id: string; name: string }[];
  fields: AppField[];
  onChange: (action: WorkflowAction) => void;
}) {
  const [dataText, setDataText] = useState(JSON.stringify(action.config.data ?? {}, null, 0));
  const [dataError, setDataError] = useState(false);
  const setConfig = (patch: Record<string, unknown>) =>
    onChange({ ...action, config: { ...action.config, ...patch } });

  return (
    <div className="flex flex-wrap items-center gap-2 border-t bg-gray-50 p-2 text-sm dark:bg-gray-800">
      <select
        className="rounded border px-2 py-1"
        value={action.kind}
        onChange={(event) =>
          onChange({ kind: event.target.value as WorkflowAction["kind"], config: {} })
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
          <option value="">target data type…</option>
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
            placeholder="prompt, e.g. Classify the mood of: {{fieldId}}"
            value={typeof action.config.prompt === "string" ? action.config.prompt : ""}
            onChange={(event) => setConfig({ prompt: event.target.value })}
          />
          <select
            className="rounded border px-2 py-1"
            value={
              typeof action.config.targetFieldId === "string" ? action.config.targetFieldId : ""
            }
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
  tables,
  fields,
  onActionsChange,
}: {
  /** Rendered inside the trigger box (summary or editable controls). */
  triggerNode: ReactNode;
  actions: WorkflowAction[];
  tables: { id: string; name: string }[];
  fields: AppField[];
  onActionsChange: (actions: WorkflowAction[]) => void;
}) {
  const [expanded, setExpanded] = useState<number | null>(actions.length === 0 ? null : 0);

  const insertAt = (index: number) => {
    const next = [...actions];
    next.splice(index, 0, { kind: "webhook", config: {} });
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
        const meta = ACTION_META[action.kind] ?? { icon: "⚙️", label: action.kind };
        return (
          <div key={index} className="flex w-full max-w-md flex-col items-stretch">
            <div className="overflow-hidden rounded-lg border">
              <button
                type="button"
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
                onClick={() => setExpanded(expanded === index ? null : index)}
              >
                <span>{meta.icon}</span>
                <span className="font-medium">{meta.label}</span>
                <span className="truncate text-gray-400">{actionSummary(action, tables)}</span>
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
