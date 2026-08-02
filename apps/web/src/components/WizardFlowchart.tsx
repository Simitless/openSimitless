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
import { useEffect, useState } from "react";
import type { TypeNode, WizardPrefill, WizardStep } from "../api";
import { OBJECT_KIND } from "../api";
import {
  FlowInsertNode,
  GAP,
  NODE_WIDTH,
  useMeasuredHeights,
  useReportedHeight,
} from "./flowCanvasKit";

/**
 * M57 P2: wizards on the same react-flow canvas M45 built for workflows —
 * "the M45 visual editor renders wizards and automations side by side"
 * (ROADMAP.md). A wizard is exactly as linear as a workflow (welcome →
 * step₁ → step₂ → … → exit), so this is the same host and layout, with its
 * own node types: `wizard-start`/`wizard-step`/`wizard-end`, plus the shared
 * `insert` node from `flowCanvasKit`. Unlike `WorkflowFlowchart`'s prior
 * `<ul>` editor, this canvas adds ↑↓ reordering, which the list never had.
 */

const STEP_ICONS: Record<WizardStep["kind"], string> = {
  create: "➕",
  edit: "✏️",
  notify: "✉️",
};

function valueFields(types: TypeNode[], typeId: string | undefined): TypeNode[] {
  if (!typeId) return [];
  return types.filter((node) => node.parentId === typeId && node.kind !== OBJECT_KIND);
}

function stepSummary(step: WizardStep, types: TypeNode[]): string {
  if (step.kind === "notify") return step.notifyTo ? `→ ${step.notifyTo}` : "(set a recipient)";
  const typeName = types.find((node) => node.id === step.typeId)?.name ?? "?";
  return step.kind === "create" ? `new ${typeName}` : `edit ${typeName}`;
}

/** Wire a field's starting value: a literal, or a field from an earlier step. Unchanged from the list editor. */
function PrefillEditor({
  step,
  index,
  steps,
  types,
  onChange,
}: {
  step: WizardStep;
  index: number;
  steps: WizardStep[];
  types: TypeNode[];
  onChange: (next: WizardStep) => void;
}) {
  const fields = valueFields(types, step.typeId);
  const earlier = steps.slice(0, index);
  const entries = Object.entries(step.prefill);
  const setPrefill = (fieldId: string, prefill: WizardPrefill | null) => {
    const next = { ...step.prefill };
    if (prefill) next[fieldId] = prefill;
    else delete next[fieldId];
    onChange({ ...step, prefill: next });
  };
  return (
    <div className="mt-2 text-xs text-gray-500">
      {entries.map(([fieldId, prefill]) => {
        const field = fields.find((candidate) => candidate.id === fieldId);
        return (
          <div key={fieldId} className="mt-1 flex flex-wrap items-center gap-2">
            <span>{field?.name ?? fieldId} ←</span>
            <select
              className="rounded border px-1 py-0.5"
              value={prefill.src}
              disabled={earlier.length === 0}
              onChange={(event) => {
                if (event.target.value === "def") {
                  setPrefill(fieldId, { src: "def", value: "" });
                } else {
                  const source = earlier[earlier.length - 1]!;
                  const sourceFields = valueFields(types, source.typeId);
                  if (sourceFields[0])
                    setPrefill(fieldId, {
                      src: "prev",
                      stepId: source.id,
                      fieldId: sourceFields[0].id,
                    });
                }
              }}
            >
              <option value="def">fixed value</option>
              <option value="prev">from earlier step</option>
            </select>
            {prefill.src === "def" ? (
              <input
                className="rounded border px-2 py-0.5"
                placeholder="value"
                value={String(prefill.value ?? "")}
                onChange={(event) => setPrefill(fieldId, { src: "def", value: event.target.value })}
              />
            ) : (
              <>
                <select
                  className="rounded border px-1 py-0.5"
                  value={prefill.stepId}
                  onChange={(event) =>
                    setPrefill(fieldId, { ...prefill, stepId: event.target.value })
                  }
                >
                  {earlier.map((s) => (
                    <option key={s.id} value={s.id}>
                      step #{steps.indexOf(s) + 1}
                    </option>
                  ))}
                </select>
                <select
                  className="rounded border px-1 py-0.5"
                  value={prefill.fieldId}
                  onChange={(event) =>
                    setPrefill(fieldId, { ...prefill, fieldId: event.target.value })
                  }
                >
                  {valueFields(types, earlier.find((s) => s.id === prefill.stepId)?.typeId).map(
                    (sourceField) => (
                      <option key={sourceField.id} value={sourceField.id}>
                        {sourceField.name}
                      </option>
                    ),
                  )}
                </select>
              </>
            )}
            <button
              className="text-red-600 hover:underline"
              type="button"
              onClick={() => setPrefill(fieldId, null)}
            >
              ×
            </button>
          </div>
        );
      })}
      <div className="mt-1 flex items-center gap-2">
        <span>Prefill</span>
        <select
          className="rounded border px-1 py-0.5"
          value=""
          onChange={(event) => {
            if (!event.target.value) return;
            setPrefill(event.target.value, { src: "def", value: "" });
          }}
        >
          <option value="">+ field…</option>
          {fields
            .filter((field) => !(field.id in step.prefill))
            .map((field) => (
              <option key={field.id} value={field.id}>
                {field.name}
              </option>
            ))}
        </select>
      </div>
    </div>
  );
}

function StepEditor({
  step,
  index,
  steps,
  types,
  tables,
  onChange,
}: {
  step: WizardStep;
  index: number;
  steps: WizardStep[];
  types: TypeNode[];
  tables: TypeNode[];
  onChange: (next: WizardStep) => void;
}) {
  const fields = valueFields(types, step.typeId);
  const earlierCreates = steps
    .slice(0, index)
    .filter((s) => s.kind === "create" && s.typeId === step.typeId);

  return (
    <div
      className="border-t bg-gray-50 p-2 text-sm dark:bg-gray-800"
      data-testid="wizard-step-editor"
    >
      <div className="flex flex-wrap items-center gap-2">
        <select
          className="rounded border px-2 py-1"
          data-testid="wizard-step-kind"
          value={step.kind}
          onChange={(event) => {
            const kind = event.target.value as WizardStep["kind"];
            onChange(
              kind === "notify"
                ? { id: step.id, kind, title: step.title, fields: [], prefill: {} }
                : { ...step, kind, typeId: step.typeId ?? tables[0]?.id },
            );
          }}
        >
          <option value="create">create a record</option>
          <option value="edit">edit an earlier record</option>
          <option value="notify">send an email</option>
        </select>
        {(step.kind === "create" || step.kind === "edit") && (
          <select
            className="rounded border px-2 py-1"
            data-testid="wizard-step-type"
            value={step.typeId ?? ""}
            onChange={(event) =>
              onChange({ ...step, typeId: event.target.value, fields: [], prefill: {} })
            }
          >
            {tables.map((table) => (
              <option key={table.id} value={table.id}>
                {table.name}
              </option>
            ))}
          </select>
        )}
        {step.kind === "edit" && (
          <select
            className="rounded border px-2 py-1"
            value={step.targetStepId ?? ""}
            onChange={(event) =>
              onChange({ ...step, targetStepId: event.target.value || undefined })
            }
          >
            <option value="">…record from step</option>
            {earlierCreates.map((s) => (
              <option key={s.id} value={s.id}>
                #{steps.indexOf(s) + 1} {s.title || s.id}
              </option>
            ))}
          </select>
        )}
        {step.kind === "create" && (
          <label
            className="flex items-center gap-1 text-xs text-gray-500"
            title="Runs without a form, from the wired values only (legacy silent step)"
          >
            <input
              type="checkbox"
              checked={step.silent === true}
              onChange={(event) => onChange({ ...step, silent: event.target.checked || undefined })}
            />
            silent
          </label>
        )}
        <input
          className="min-w-32 flex-1 rounded border px-2 py-1"
          placeholder="Step title (optional)"
          value={step.title ?? ""}
          onChange={(event) => onChange({ ...step, title: event.target.value || undefined })}
        />
      </div>

      {step.kind === "notify" ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          <input
            className="min-w-48 flex-1 rounded border px-2 py-1 font-mono text-xs"
            data-testid="wizard-notify-to"
            placeholder="to (e.g. {{email}} or a fixed address)"
            value={step.notifyTo ?? ""}
            onChange={(event) => onChange({ ...step, notifyTo: event.target.value })}
          />
          <input
            className="min-w-48 flex-1 rounded border px-2 py-1 font-mono text-xs"
            data-testid="wizard-notify-subject"
            placeholder="subject"
            value={step.notifySubject ?? ""}
            onChange={(event) => onChange({ ...step, notifySubject: event.target.value })}
          />
          <textarea
            className="w-full rounded border px-2 py-1 font-mono text-xs"
            data-testid="wizard-notify-body"
            rows={2}
            placeholder="body — {{fieldId}} resolves against every record this run has produced so far"
            value={step.notifyBody ?? ""}
            onChange={(event) => onChange({ ...step, notifyBody: event.target.value })}
          />
        </div>
      ) : (
        <>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {fields.map((field) => {
              const position = step.fields.indexOf(field.id);
              return (
                <button
                  key={field.id}
                  type="button"
                  className={`rounded-full border px-2 py-0.5 text-xs ${
                    position >= 0
                      ? "border-indigo-400 bg-indigo-50 text-indigo-800"
                      : "text-gray-500 hover:bg-gray-50"
                  }`}
                  title="Fields shown on this step's form, in click order (none selected = all)"
                  onClick={() =>
                    onChange({
                      ...step,
                      fields:
                        position >= 0
                          ? step.fields.filter((id) => id !== field.id)
                          : [...step.fields, field.id],
                    })
                  }
                >
                  {position >= 0 ? `${position + 1}. ` : ""}
                  {field.name}
                </button>
              );
            })}
          </div>
          <PrefillEditor
            step={step}
            index={index}
            steps={steps}
            types={types}
            onChange={onChange}
          />
        </>
      )}
    </div>
  );
}

type StartNodeData = {
  welcomeText: string;
  onChange: (text: string) => void;
  reportHeight: (id: string, height: number) => void;
};

function StartNode({ id, data }: NodeProps<Node<StartNodeData, "wizard-start">>) {
  const ref = useReportedHeight((height) => data.reportHeight(id, height));
  return (
    <div
      ref={ref}
      style={{ width: NODE_WIDTH }}
      className="rounded-lg border-2 border-indigo-300 bg-indigo-50 p-3 text-sm dark:border-indigo-800 dark:bg-indigo-950"
    >
      <p className="mb-1 font-medium text-indigo-700">▶ Welcome</p>
      <textarea
        className="w-full rounded border px-2 py-1 text-xs"
        rows={2}
        placeholder="Shown before the first step (optional)"
        value={data.welcomeText}
        onChange={(event) => data.onChange(event.target.value)}
      />
    </div>
  );
}

type StepNodeData = {
  step: WizardStep;
  index: number;
  steps: WizardStep[];
  expanded: boolean;
  types: TypeNode[];
  tables: TypeNode[];
  onToggle: (index: number) => void;
  onMove: (index: number, delta: number) => void;
  onRemove: (index: number) => void;
  onChangeStep: (index: number, step: WizardStep) => void;
  reportHeight: (id: string, height: number) => void;
};

function StepNode({ id, data }: NodeProps<Node<StepNodeData, "wizard-step">>) {
  const ref = useReportedHeight((height) => data.reportHeight(id, height));
  return (
    <div ref={ref} style={{ width: NODE_WIDTH }} className="overflow-hidden rounded-lg border">
      <button
        type="button"
        className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
        onClick={() => data.onToggle(data.index)}
      >
        <span>{STEP_ICONS[data.step.kind]}</span>
        <span className="font-medium">{data.step.title || `Step ${data.index + 1}`}</span>
        <span className="truncate text-gray-400">{stepSummary(data.step, data.types)}</span>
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
        <StepEditor
          step={data.step}
          index={data.index}
          steps={data.steps}
          types={data.types}
          tables={data.tables}
          onChange={(updated) => data.onChangeStep(data.index, updated)}
        />
      )}
    </div>
  );
}

type EndNodeData = {
  exitText: string;
  onChange: (text: string) => void;
  reportHeight: (id: string, height: number) => void;
};

function EndNode({ id, data }: NodeProps<Node<EndNodeData, "wizard-end">>) {
  const ref = useReportedHeight((height) => data.reportHeight(id, height));
  return (
    <div
      ref={ref}
      style={{ width: NODE_WIDTH }}
      className="rounded-lg border bg-gray-50 p-3 text-sm dark:bg-gray-800"
    >
      <p className="mb-1 font-medium text-gray-500">■ Exit</p>
      <textarea
        className="w-full rounded border px-2 py-1 text-xs"
        rows={2}
        placeholder="Shown when the run completes (optional)"
        value={data.exitText}
        onChange={(event) => data.onChange(event.target.value)}
      />
    </div>
  );
}

const nodeTypes: NodeTypes = {
  "wizard-start": StartNode,
  insert: FlowInsertNode,
  "wizard-step": StepNode,
  "wizard-end": EndNode,
};

type WizardNodeType = "wizard-start" | "insert" | "wizard-step" | "wizard-end";

const FALLBACK_HEIGHT = {
  "wizard-start": 90,
  insert: 26,
  stepCollapsed: 49,
  stepExpanded: 220,
  "wizard-end": 90,
} as const;

function FlowchartCanvas({
  welcomeText,
  exitText,
  onWelcomeTextChange,
  onExitTextChange,
  steps,
  types,
  tables,
  onStepsChange,
}: {
  welcomeText: string;
  exitText: string;
  onWelcomeTextChange: (text: string) => void;
  onExitTextChange: (text: string) => void;
  steps: WizardStep[];
  types: TypeNode[];
  tables: TypeNode[];
  onStepsChange: (steps: WizardStep[]) => void;
}) {
  const [expanded, setExpanded] = useState<number | null>(steps.length === 0 ? null : 0);
  const { heightsRef, reportHeight } = useMeasuredHeights();
  const { fitView } = useReactFlow();

  const nextStepId = () => {
    let n = steps.length + 1;
    while (steps.some((step) => step.id === `s${n}`)) n++;
    return `s${n}`;
  };
  const insertAt = (index: number) => {
    const next = [...steps];
    next.splice(index, 0, {
      id: nextStepId(),
      kind: "create",
      typeId: tables[0]?.id,
      fields: [],
      prefill: {},
    });
    onStepsChange(next);
    setExpanded(index);
  };
  const updateAt = (index: number, step: WizardStep) =>
    onStepsChange(steps.map((s, i) => (i === index ? step : s)));
  const removeAt = (index: number) => {
    onStepsChange(steps.filter((_, i) => i !== index));
    setExpanded(null);
  };
  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= steps.length) return;
    const next = [...steps];
    [next[index], next[target]] = [next[target]!, next[index]!];
    onStepsChange(next);
  };
  const toggle = (index: number) => setExpanded(expanded === index ? null : index);

  const order: { id: string; type: WizardNodeType; index?: number }[] = [
    { id: "wizard-start", type: "wizard-start" },
    { id: "insert-0", type: "insert" },
    ...steps.flatMap((_, i) => [
      { id: `step-${i}`, type: "wizard-step" as const, index: i },
      { id: `insert-${i + 1}`, type: "insert" as const },
    ]),
    { id: "wizard-end", type: "wizard-end" },
  ];

  const nodes: Node[] = [];
  let y = 0;
  for (const item of order) {
    const fallback =
      item.type === "wizard-step"
        ? expanded === item.index
          ? FALLBACK_HEIGHT.stepExpanded
          : FALLBACK_HEIGHT.stepCollapsed
        : FALLBACK_HEIGHT[item.type];
    const height = heightsRef.current.get(item.id) ?? fallback;

    const data =
      item.type === "wizard-start"
        ? { welcomeText, onChange: onWelcomeTextChange, reportHeight }
        : item.type === "wizard-end"
          ? { exitText, onChange: onExitTextChange, reportHeight }
          : item.type === "insert"
            ? { onInsert: () => insertAt(Number(item.id.slice("insert-".length))), reportHeight }
            : {
                step: steps[item.index!]!,
                index: item.index!,
                steps,
                expanded: expanded === item.index,
                types,
                tables,
                onToggle: toggle,
                onMove: move,
                onRemove: removeAt,
                onChangeStep: updateAt,
                reportHeight,
              };

    nodes.push({
      id: item.id,
      type: item.type,
      position: { x: 0, y },
      data,
      draggable: false,
      selectable: false,
      connectable: false,
      style: { pointerEvents: "all" },
    });
    y += height + GAP;
  }

  const contentHeight = y;
  const canvasHeight = Math.min(640, Math.max(280, contentHeight + 40));

  const stepCount = steps.length;
  // Re-fit when steps are added/removed; an expand/collapse only shifts
  // nodes already roughly in view, so it doesn't need a re-fit of its own.
  // biome-ignore lint/correctness/useExhaustiveDependencies: intentionally excludes fitView's other inputs
  useEffect(() => {
    fitView({ duration: 200, padding: 0.15 });
  }, [stepCount, fitView]);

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

export default function WizardFlowchart(props: {
  welcomeText: string;
  exitText: string;
  onWelcomeTextChange: (text: string) => void;
  onExitTextChange: (text: string) => void;
  steps: WizardStep[];
  types: TypeNode[];
  tables: TypeNode[];
  onStepsChange: (steps: WizardStep[]) => void;
}) {
  return (
    <ReactFlowProvider>
      <FlowchartCanvas {...props} />
    </ReactFlowProvider>
  );
}
