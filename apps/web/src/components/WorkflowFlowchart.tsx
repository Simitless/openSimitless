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
import { useEffect, useState } from "react";
import type { TypeNode, Workflow, WorkflowActionMeta } from "../api";
import FilterGroupBuilder, { countConditions, EMPTY_TREE } from "./FilterBuilder";
import {
  FlowInsertNode,
  GAP,
  NODE_WIDTH,
  NodeHeaderRow,
  useKeptMeasurements,
  useMeasuredHeights,
  useReportedHeight,
} from "./flowCanvasKit";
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
  stop: "⏹",
};

/** How many leaf conditions a step's `when` carries — 0 means "always". */
function conditionCount(action: WorkflowAction): number {
  return (action.when?.conditions ?? []).reduce((sum, node) => sum + countConditions(node), 0);
}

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
  conditionFields,
  operatorsFor,
  onChange,
}: {
  action: WorkflowAction;
  actionKinds: WorkflowActionMeta[];
  tables: { id: string; name: string }[];
  fields: AppField[];
  /** The trigger table's own columns — what a step condition may ask about. */
  conditionFields: TypeNode[];
  operatorsFor: (fieldId: string) => string[];
  onChange: (action: WorkflowAction) => void;
}) {
  const meta = actionKinds.find((candidate) => candidate.kind === action.kind);
  const setConfig = (key: string, value: unknown) =>
    onChange({ ...action, config: { ...action.config, [key]: value } });

  return (
    <div
      className="border-t bg-gray-50 p-2 text-sm dark:bg-gray-800"
      data-testid="workflow-action-editor"
    >
      <div className="flex flex-wrap items-center gap-2">
        <select
          className="rounded border px-2 py-1"
          data-testid="workflow-action-kind"
          value={action.kind}
          onChange={(event) =>
            // The condition survives a kind change; the config does not. A
            // condition is about the record, not about the step, so "only for
            // invoices over 1000" still means what it meant when the maker
            // decides to notify instead of update.
            onChange({ ...action, kind: event.target.value, config: {} })
          }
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

      {/*
       * The conditional step. Deliberately on every step rather than a node of
       * its own: two steps with opposite conditions are the if and the else,
       * and a maker reading the chain sees which record each arm is for
       * without following an edge to somewhere else on the canvas.
       */}
      {conditionFields.length > 0 && (
        <div className="mt-2 border-t pt-2" data-testid="workflow-step-condition">
          <p className="mb-1 text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
            Only when the record matches (leave empty to always run)
          </p>
          <FilterGroupBuilder
            fields={conditionFields}
            group={action.when ?? EMPTY_TREE}
            operatorsFor={operatorsFor}
            onChange={(when) => onChange({ ...action, when })}
          />
        </div>
      )}
    </div>
  );
}

/** Fallback heights before a node reports its real rendered size, so the first paint doesn't overlap. */
const FALLBACK_HEIGHT = {
  trigger: 72,
  insert: 26,
  actionCollapsed: 49,
  actionExpanded: 240,
  end: 40,
  hint: 40,
} as const;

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

type ActionNodeData = {
  action: WorkflowAction;
  index: number;
  expanded: boolean;
  actionKinds: WorkflowActionMeta[];
  tables: { id: string; name: string }[];
  fields: AppField[];
  conditionFields: TypeNode[];
  operatorsFor: (fieldId: string) => string[];
  onToggle: (index: number) => void;
  onMove: (index: number, delta: number) => void;
  onRemove: (index: number) => void;
  onChangeAction: (index: number, action: WorkflowAction) => void;
  reportHeight: (id: string, height: number) => void;
};

function ActionNode({ id, data }: NodeProps<Node<ActionNodeData, "action">>) {
  const ref = useReportedHeight((height) => data.reportHeight(id, height));
  const meta = data.actionKinds.find((candidate) => candidate.kind === data.action.kind);
  const conditions = conditionCount(data.action);
  return (
    <div ref={ref} style={{ width: NODE_WIDTH }} className="overflow-hidden rounded-lg border">
      {/*
       * A conditional step says so while collapsed. A guard nobody can see
       * from the chain is the failure this platform keeps finding: the
       * automation looks like it runs on everything, and quietly does not.
       */}
      {conditions > 0 && (
        <p
          className="border-amber-200 border-b bg-amber-50 px-2 py-0.5 text-amber-800 text-xs dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200"
          data-testid="workflow-step-condition-badge"
        >
          ◆ only when {conditions === 1 ? "1 condition" : `${conditions} conditions`} match
        </p>
      )}
      <NodeHeaderRow
        icon={ACTION_ICONS[data.action.kind] ?? "⚙️"}
        title={meta?.label ?? data.action.kind}
        summary={actionSummary(data.action, meta, data.tables)}
        expanded={data.expanded}
        onToggle={() => data.onToggle(data.index)}
        onMoveUp={() => data.onMove(data.index, -1)}
        onMoveDown={() => data.onMove(data.index, 1)}
        onRemove={() => data.onRemove(data.index)}
      />
      {data.expanded && (
        <ActionEditor
          action={data.action}
          actionKinds={data.actionKinds}
          tables={data.tables}
          fields={data.fields}
          conditionFields={data.conditionFields}
          operatorsFor={data.operatorsFor}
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
      <p className="text-xs text-gray-500 dark:text-gray-400">Click + to add the first step.</p>
    </div>
  );
}

const nodeTypes: NodeTypes = {
  trigger: TriggerNode,
  insert: FlowInsertNode,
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
  conditionFields,
  operatorsFor,
  onActionsChange,
}: {
  triggerNode: ReactNode;
  actions: WorkflowAction[];
  actionKinds: WorkflowActionMeta[];
  tables: { id: string; name: string }[];
  fields: AppField[];
  conditionFields: TypeNode[];
  operatorsFor: (fieldId: string) => string[];
  onActionsChange: (actions: WorkflowAction[]) => void;
}) {
  const [expanded, setExpanded] = useState<number | null>(actions.length === 0 ? null : 0);
  const { heightsRef, reportHeight } = useMeasuredHeights();
  const { onNodesChange, measuredAs } = useKeptMeasurements();
  const { fitView } = useReactFlow();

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
                conditionFields,
                operatorsFor,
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
        // Each with the size the canvas last measured it at, or it is hidden
        // until measured again (flowCanvasKit, `useKeptMeasurements`).
        nodes={nodes.map(measuredAs)}
        onNodesChange={onNodesChange}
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
  /**
   * The trigger table's columns, for the per-step condition. Empty when the
   * trigger names no table — a scheduled run has no record to ask about, and
   * offering a filter there would build a guard that can never be true.
   */
  conditionFields: TypeNode[];
  operatorsFor: (fieldId: string) => string[];
  onActionsChange: (actions: WorkflowAction[]) => void;
}) {
  return (
    <ReactFlowProvider>
      <FlowchartCanvas {...props} />
    </ReactFlowProvider>
  );
}
