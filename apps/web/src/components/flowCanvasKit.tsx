import type { Node, NodeProps } from "@xyflow/react";
import type { ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Shared by every linear react-flow step-chain canvas (M45's `WorkflowFlowchart`,
 * M57 P2's `WizardFlowchart`): a single vertical column of custom nodes whose
 * Y position is the running sum of everything above it, using each node's own
 * measured height rather than a fixed layout — see either canvas for the
 * pointer-events gotcha these nodes all need (`style: { pointerEvents: "all" }`).
 */
export const NODE_WIDTH = 448;
export const GAP = 4;

/** Calls `onHeight` whenever the node's own rendered height changes, without resubscribing every render. */
export function useReportedHeight(onHeight: (height: number) => void) {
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

/** A Map-backed per-node height tracker that only re-renders when a height actually changes. */
export function useMeasuredHeights() {
  const heightsRef = useRef<Map<string, number>>(new Map());
  const [, bump] = useState(0);
  const reportHeight = useCallback((id: string, height: number) => {
    const rounded = Math.round(height);
    if (heightsRef.current.get(id) === rounded) return;
    heightsRef.current.set(id, rounded);
    bump((n) => n + 1);
  }, []);
  return { heightsRef, reportHeight };
}

export type NodeHeaderRowProps = {
  icon: ReactNode;
  title: ReactNode;
  summary: ReactNode;
  expanded: boolean;
  onToggle: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
};

/**
 * A step/action node's clickable header: expand/collapse plus move-up,
 * move-down and remove. The move/remove controls used to be `role="button"`
 * spans nested *inside* the toggle `<button>` — invalid HTML (a button can't
 * contain another button) as well as unreachable by keyboard. They're
 * siblings now, each a real `<button>`, restyled to keep the one-row look.
 */
export function NodeHeaderRow({
  icon,
  title,
  summary,
  expanded,
  onToggle,
  onMoveUp,
  onMoveDown,
  onRemove,
}: NodeHeaderRowProps) {
  return (
    <div className="flex w-full items-center gap-2 px-3 py-2 text-sm">
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-2 text-left hover:bg-gray-50 dark:hover:bg-gray-800"
        onClick={onToggle}
      >
        <span>{icon}</span>
        <span className="font-medium">{title}</span>
        <span className="truncate text-gray-500 dark:text-gray-400">{summary}</span>
      </button>
      <span className="ml-auto flex items-center gap-1 text-gray-300">
        <button
          type="button"
          className="px-1 hover:text-gray-600"
          title="Move up"
          onClick={onMoveUp}
        >
          ↑
        </button>
        <button
          type="button"
          className="px-1 hover:text-gray-600"
          title="Move down"
          onClick={onMoveDown}
        >
          ↓
        </button>
        <button
          type="button"
          className="px-1 hover:text-red-600 dark:text-red-400"
          title="Remove"
          onClick={onRemove}
        >
          ✕
        </button>
        <span className="px-1">{expanded ? "▾" : "▸"}</span>
      </span>
    </div>
  );
}

export type FlowInsertNodeData = {
  onInsert: () => void;
  reportHeight: (id: string, height: number) => void;
};

/** A green "+" insert node between steps (legacy event_addStep) — identical on every chain. */
export function FlowInsertNode({ id, data }: NodeProps<Node<FlowInsertNodeData, "insert">>) {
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
