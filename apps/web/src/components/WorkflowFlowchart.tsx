import {
  Background,
  Controls,
  type Node,
  type NodeProps,
  type NodeTypes,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Workflow, WorkflowActionMeta } from "../api";
import { ConfigFieldControl } from "./WorkflowConfigField";

/**
 * M45: the visual workflow editor (legacy parity — the legacy platform drew
 * workflows as a top-to-bottom flowchart with clickable step nodes and green
 * "+" insert-between nodes). Renders a workflow's trigger → actions → end as
 * a vertical chain on a pannable/zoomable react-flow canvas; click a step to
 * edit it inline, "+" to insert, ↑↓ to reorder. Linear chains only, which is
 * exactly what the engine runs — there is no free-form dragging or manual
 * connecting, so nodes stay `nodesDraggable={false}`/`nodesConnectable={false}`
 * and the canvas buys pan/zoom over a long chain rather than a layout editor.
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

const NODE_WIDTH = 448; // matches the legacy layout's `max-w-md` column

/** Fallback heights before a node reports its real rendered size, so the first paint doesn't overlap. */
const FALLBACK_HEIGHT = {
  trigger: 72,
  insert: 26,
  actionCollapsed: 49,
  actionExpanded: 160,
  end: 40,
  hint: 40,
} as const;

const GAP = 4;

/** Calls `onHeight` whenever the node's own rendered height changes, without resubscribing every render. */
function useReportedHeight(onHeight: (height: number) => void) {
  const ref = useRef<HTMLDivElement>(null);
  const onHeightRef = useRef(onHeight);
  onHeightRef.current = onHeight;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) onHeightRef.current(entry.contentRect.height);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return ref;
}

type TriggerNodeData = {
  triggerNode: ReactNode;
  reportHeight: (id: string, height: number) => void;
};

function TriggerNode({ id, data }: NodeProps<Node<TriggerNodeData, "trigger">>) {
  const ref = useReportedHeight((height) => data.reportHeight(id, height));
  return (
    <div
      ref={ref}
      style={{ width: NODE_WIDTH }}
      className="rounded-lg border-2 border-blue-300 bg-blue-50 p-3 text-center text-sm dark:border-blue-800 dark:bg-blue-950"
    >
      <span className="mr-1">▶</span>
      {data.triggerNode}
    </div>
  );
}

type InsertNodeData = { onInsert: () => void; reportHeight: (id: string, height: number) => void };

/** A green "+" insert node between steps (legacy event_addStep). */
function InsertNode({ id, data }: NodeProps<Node<InsertNodeData, "insert">>) {
  const ref = useReportedHeight((height) => data.reportHeight(id, height));
  return (
    <div ref={ref} style={{ width: NODE_WIDTH }} className="flex flex-col items-center">
      <div className="h-3 w-px bg-gray-300 dark:bg-gray-600" />
      <button
        type="button"
        onClick={data.onInsert}
        title="Insert a step here"
        className="flex h-5 w-5 items-center justify-center rounded-full border border-green-400 bg-green-50 text-xs text-green-600 hover:bg-green-100 dark:bg-green-950"
      >
        +
      </button>
      <div className="h-3 w-px bg-gray-300 dark:bg-gray-600" />
    </div>
  );
}

type ActionNodeData = {
  action: WorkflowAction;
  index: number;
  expanded: boolean;
  actionKinds: WorkflowActionMeta[];
  tables: { id: string; name: string }[];
  fields: AppField[];
  onToggle: (index: number) => void;
  onMove: (index: number, delta: number) => void;
  onRemove: (index: number) => void;
  onChangeAction: (index: number, action: WorkflowAction) => void;
  reportHeight: (id: string, height: number) => void;
};

function ActionNode({ id, data }: NodeProps<Node<ActionNodeData, "action">>) {
  const ref = useReportedHeight((height) => data.reportHeight(id, height));
  const meta = data.actionKinds.find((candidate) => candidate.kind === data.action.kind);
  return (
    <div ref={ref} style={{ width: NODE_WIDTH }} className="overflow-hidden rounded-lg border">
      <button
        type="button"
        className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
        onClick={() => data.onToggle(data.index)}
      >
        <span>{ACTION_ICONS[data.action.kind] ?? "⚙️"}</span>
        <span className="font-medium">{meta?.label ?? data.action.kind}</span>
        <span className="truncate text-gray-400">
          {actionSummary(data.action, meta, data.tables)}
        </span>
        <span className="ml-auto flex items-center gap-1 text-gray-300">
          <span
            role="button"
            tabIndex={0}
            className="px-1 hover:text-gray-600"
            title="Move up"
            onClick={(e) => {
              e.stopPropagation();
              data.onMove(data.index, -1);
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
              data.onMove(data.index, 1);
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
              data.onRemove(data.index);
            }}
          >
            ✕
          </span>
          <span className="px-1">{data.expanded ? "▾" : "▸"}</span>
        </span>
      </button>
      {data.expanded && (
        <ActionEditor
          action={data.action}
          actionKinds={data.actionKinds}
          tables={data.tables}
          fields={data.fields}
          onChange={(updated) => data.onChangeAction(data.index, updated)}
        />
      )}
    </div>
  );
}

type EndNodeData = { reportHeight: (id: string, height: number) => void };

function EndNode({ id, data }: NodeProps<Node<EndNodeData, "end">>) {
  const ref = useReportedHeight((height) => data.reportHeight(id, height));
  return (
    <div ref={ref} style={{ width: NODE_WIDTH }} className="flex justify-center">
      <div className="rounded-full border bg-gray-100 px-4 py-1 text-xs text-gray-500 dark:bg-gray-800">
        ■ End
      </div>
    </div>
  );
}

type HintNodeData = { reportHeight: (id: string, height: number) => void };

function HintNode({ id, data }: NodeProps<Node<HintNodeData, "hint">>) {
  const ref = useReportedHeight((height) => data.reportHeight(id, height));
  return (
    <div ref={ref} style={{ width: NODE_WIDTH }} className="flex flex-col items-center">
      <div className="mx-auto h-4 w-px bg-gray-300 dark:bg-gray-600" />
      <p className="text-xs text-gray-400">Click + to add the first step.</p>
    </div>
  );
}

const nodeTypes: NodeTypes = {
  trigger: TriggerNode,
  insert: InsertNode,
  action: ActionNode,
  end: EndNode,
  hint: HintNode,
};

type FlowNodeType = "trigger" | "insert" | "action" | "end" | "hint";

function FlowchartCanvas({
  triggerNode,
  actions,
  actionKinds,
  tables,
  fields,
  onActionsChange,
}: {
  triggerNode: ReactNode;
  actions: WorkflowAction[];
  actionKinds: WorkflowActionMeta[];
  tables: { id: string; name: string }[];
  fields: AppField[];
  onActionsChange: (actions: WorkflowAction[]) => void;
}) {
  const [expanded, setExpanded] = useState<number | null>(actions.length === 0 ? null : 0);
  const heightsRef = useRef<Map<string, number>>(new Map());
  const [, bumpMeasured] = useState(0);
  const { fitView } = useReactFlow();

  const reportHeight = useCallback((id: string, height: number) => {
    const rounded = Math.round(height);
    if (heightsRef.current.get(id) === rounded) return;
    heightsRef.current.set(id, rounded);
    bumpMeasured((n) => n + 1);
  }, []);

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
  const toggle = (index: number) => setExpanded((current) => (current === index ? null : index));

  // The engine only runs a strictly linear chain, so layout is a single
  // column top to bottom — each node's Y is the running sum of everything
  // above it, using its last measured height (or a fallback before the
  // first paint reports one).
  const order: { id: string; type: FlowNodeType; index?: number }[] = [
    { id: "trigger", type: "trigger" },
    { id: "insert-0", type: "insert" },
    ...actions.flatMap((_, i) => [
      { id: `action-${i}`, type: "action" as const, index: i },
      { id: `insert-${i + 1}`, type: "insert" as const },
    ]),
    { id: "end", type: "end" },
    ...(actions.length === 0 ? [{ id: "hint", type: "hint" as const }] : []),
  ];

  const nodes: Node[] = [];
  let y = 0;
  for (const item of order) {
    const fallback =
      item.type === "action"
        ? expanded === item.index
          ? FALLBACK_HEIGHT.actionExpanded
          : FALLBACK_HEIGHT.actionCollapsed
        : FALLBACK_HEIGHT[item.type];
    const height = heightsRef.current.get(item.id) ?? fallback;

    const data =
      item.type === "trigger"
        ? { triggerNode, reportHeight }
        : item.type === "insert"
          ? // `insert-K` inserts at index K: insert-0 is before the first
            // action, insert-K (K>0) sits right after action K-1.
            { onInsert: () => insertAt(Number(item.id.slice("insert-".length))), reportHeight }
          : item.type === "action"
            ? {
                action: actions[item.index!]!,
                index: item.index!,
                expanded: expanded === item.index,
                actionKinds,
                tables,
                fields,
                onToggle: toggle,
                onMove: move,
                onRemove: removeAt,
                onChangeAction: updateAt,
                reportHeight,
              }
            : { reportHeight };

    nodes.push({
      id: item.id,
      type: item.type,
      position: { x: 0, y },
      data,
      draggable: false,
      selectable: false,
      connectable: false,
      // react-flow sets `pointer-events: none` on a node's wrapper whenever
      // it's neither selectable nor draggable nor given an `onClick` — a
      // sensible default for a non-interactive node, but ours are full of
      // real buttons and selects. Override it back on, same as the docs'
      // fix for interactive content in an `<EdgeLabelRenderer>`.
      style: { pointerEvents: "all" },
    });
    y += height + GAP;
  }

  const contentHeight = y;
  const canvasHeight = Math.min(640, Math.max(280, contentHeight + 40));

  const actionCount = actions.length;
  // Re-fit when steps are added/removed; an expand/collapse only shifts
  // nodes already roughly in view, so it doesn't need a re-fit of its own.
  // biome-ignore lint/correctness/useExhaustiveDependencies: intentionally excludes fitView's other inputs
  useEffect(() => {
    fitView({ duration: 200, padding: 0.15 });
  }, [actionCount, fitView]);

  return (
    <div
      style={{ height: canvasHeight }}
      className="rounded-lg border bg-gray-50/50 dark:bg-gray-900/50"
    >
      <ReactFlow
        nodes={nodes}
        edges={[]}
        nodeTypes={nodeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        panOnDrag
        zoomOnScroll
        minZoom={0.4}
        maxZoom={1.5}
        fitView
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={16} />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}

export default function WorkflowFlowchart(props: {
  /** Rendered inside the trigger box (summary or editable controls). */
  triggerNode: ReactNode;
  actions: WorkflowAction[];
  /** This deployment's available actions (`GET /meta/workflow-actions`). */
  actionKinds: WorkflowActionMeta[];
  tables: { id: string; name: string }[];
  fields: AppField[];
  onActionsChange: (actions: WorkflowAction[]) => void;
}) {
  return (
    <ReactFlowProvider>
      <FlowchartCanvas {...props} />
    </ReactFlowProvider>
  );
}
