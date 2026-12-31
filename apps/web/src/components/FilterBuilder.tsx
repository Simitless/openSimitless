import {
  type EntryFilter,
  type FilterGroup,
  type FilterNode,
  type FilterTree,
  isFilterGroup,
  type TypeNode,
} from "../api";
import { DayOperandInput } from "@simitless/plugin-sdk/client";

/** Kinds whose operand is a day, picked rather than typed (B161). */
const DAY_KINDS = new Set(["date", "datetime", "startend"]);

/**
 * The recursive AND/OR filter builder (legacy nested dataFilter), on its own.
 *
 * It lived inside `EntriesArea` while a filter was only ever a view's filter.
 * valFilt gives it a second reader — a table's cross-field rules are written
 * with the same builder, which is the elegant part of the legacy design: a rule
 * and the view you would write to find the records that break it are the same
 * object, so they cannot describe different sets.
 */

/** The empty root of a filter tree (AND of nothing = match everything). */
export const EMPTY_TREE: FilterTree = { match: "all", conditions: [] };

/** Count the leaf conditions in a tree (for a "N filters" summary chip). */
export function countConditions(node: FilterNode): number {
  return isFilterGroup(node)
    ? node.conditions.reduce((sum, child) => sum + countConditions(child), 0)
    : 1;
}

/** One leaf condition row: field · operator · value · remove. */
function ConditionRow({
  fields,
  condition,
  operatorsFor,
  onChange,
  onRemove,
}: {
  fields: TypeNode[];
  condition: EntryFilter;
  operatorsFor: (fieldId: string) => string[];
  onChange: (patch: Partial<EntryFilter>) => void;
  onRemove: () => void;
}) {
  const kind = fields.find((field) => field.id === condition.fieldId)?.kind ?? "";
  const ends = Array.isArray(condition.value) ? condition.value : [condition.value, ""];
  return (
    <span className="flex items-center gap-1 rounded-lg border bg-white px-2 py-1 dark:bg-gray-900">
      <select
        className="rounded border px-1 py-0.5"
        value={condition.fieldId}
        onChange={(event) => {
          const fieldId = event.target.value;
          // The operand goes with the field it was for: "Paris" is not a date.
          onChange({ fieldId, op: operatorsFor(fieldId)[0] ?? "eq", value: "" });
        }}
      >
        {fields.map((field) => (
          <option key={field.id} value={field.id}>
            {field.name}
          </option>
        ))}
      </select>
      <select
        className="rounded border px-1 py-0.5"
        value={condition.op}
        onChange={(event) => {
          const op = event.target.value;
          // A pair for `between` and one day for the rest, so a day already
          // picked survives the change either way.
          if (DAY_KINDS.has(kind) && op === "between") onChange({ op, value: [ends[0], ends[0]] });
          else if (Array.isArray(condition.value)) onChange({ op, value: ends[0] });
          else onChange({ op });
        }}
      >
        {operatorsFor(condition.fieldId).map((op) => (
          <option key={op} value={op}>
            {op}
          </option>
        ))}
      </select>
      {DAY_KINDS.has(kind) && condition.op === "between" && (
        <>
          <DayOperandInput
            className="rounded border px-1 py-0.5"
            value={ends[0]}
            onChange={(day) => onChange({ value: [day, ends[1]] })}
          />
          –
          <DayOperandInput
            className="rounded border px-1 py-0.5"
            value={ends[1]}
            onChange={(day) => onChange({ value: [ends[0], day] })}
          />
        </>
      )}
      {DAY_KINDS.has(kind) && !["empty", "notEmpty", "between"].includes(condition.op) && (
        <DayOperandInput
          className="rounded border px-1 py-0.5"
          value={condition.value}
          onChange={(value) => onChange({ value })}
        />
      )}
      {!DAY_KINDS.has(kind) && !["empty", "notEmpty"].includes(condition.op) && (
        <input
          title={
            kind === "calculation"
              ? "For a calculated date: 2026-08-04, today, today-7, today+30"
              : undefined
          }
          className="w-28 rounded border px-1 py-0.5"
          placeholder="value"
          value={condition.value === undefined ? "" : String(condition.value)}
          onChange={(event) => {
            const raw = event.target.value;
            const asNumber = Number(raw);
            onChange({
              value: raw !== "" && Number.isFinite(asNumber) && raw.trim() !== "" ? asNumber : raw,
            });
          }}
        />
      )}
      <button
        className="text-gray-500 dark:text-gray-400 hover:text-red-600 dark:text-red-400"
        type="button"
        title="Remove condition"
        onClick={onRemove}
      >
        ×
      </button>
    </span>
  );
}

/**
 * Recursive AND/OR filter builder: a group has a match combiner (all/any) and a
 * list of children, each a condition or a nested group. This lets users express
 * `(A AND B) OR (C AND (D OR E))`.
 */
export default function FilterGroupBuilder({
  fields,
  group,
  operatorsFor,
  onChange,
  onRemove,
  depth = 0,
}: {
  fields: TypeNode[];
  group: FilterGroup;
  operatorsFor: (fieldId: string) => string[];
  onChange: (group: FilterGroup) => void;
  onRemove?: () => void;
  depth?: number;
}) {
  const setChild = (index: number, node: FilterNode) =>
    onChange({ ...group, conditions: group.conditions.map((c, i) => (i === index ? node : c)) });
  const removeChild = (index: number) =>
    onChange({ ...group, conditions: group.conditions.filter((_, i) => i !== index) });
  const addCondition = () => {
    const first = fields[0];
    if (first)
      onChange({
        ...group,
        conditions: [
          ...group.conditions,
          { fieldId: first.id, op: operatorsFor(first.id)[0] ?? "eq", value: "" },
        ],
      });
  };
  const addGroup = () =>
    onChange({ ...group, conditions: [...group.conditions, { match: "all", conditions: [] }] });

  const joinWord = group.match === "any" ? "or" : "and";
  return (
    <div
      className={`flex flex-col gap-1.5 rounded-lg text-sm ${
        depth > 0 ? "border border-l-4 border-l-blue-300 bg-gray-50/60 p-2 dark:bg-gray-800/40" : ""
      }`}
    >
      <div className="flex items-center gap-2 text-gray-500">
        <span>Match</span>
        <select
          className="rounded-lg border px-1.5 py-0.5"
          value={group.match}
          onChange={(event) =>
            onChange({ ...group, match: event.target.value === "any" ? "any" : "all" })
          }
        >
          <option value="all">all (AND)</option>
          <option value="any">any (OR)</option>
        </select>
        <span>of:</span>
        {onRemove && (
          <button
            type="button"
            className="ml-auto text-gray-500 dark:text-gray-400 hover:text-red-600 dark:text-red-400"
            title="Remove this group"
            onClick={onRemove}
          >
            🗑
          </button>
        )}
      </div>
      {group.conditions.map((node, index) => (
        <div key={index} className="flex items-start gap-2">
          <span className="w-8 shrink-0 pt-1.5 text-right text-xs uppercase text-gray-500 dark:text-gray-400">
            {index === 0 ? "" : joinWord}
          </span>
          {isFilterGroup(node) ? (
            <div className="min-w-0 flex-1">
              <FilterGroupBuilder
                fields={fields}
                group={node}
                operatorsFor={operatorsFor}
                onChange={(next) => setChild(index, next)}
                onRemove={() => removeChild(index)}
                depth={depth + 1}
              />
            </div>
          ) : (
            <ConditionRow
              fields={fields}
              condition={node}
              operatorsFor={operatorsFor}
              onChange={(patch) => setChild(index, { ...node, ...patch })}
              onRemove={() => removeChild(index)}
            />
          )}
        </div>
      ))}
      <div className="flex gap-2 pl-10">
        <button
          className="rounded-lg border px-2 py-0.5 text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-800"
          type="button"
          onClick={addCondition}
        >
          + condition
        </button>
        <button
          className="rounded-lg border border-dashed px-2 py-0.5 text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-800"
          type="button"
          onClick={addGroup}
        >
          + group
        </button>
      </div>
    </div>
  );
}
