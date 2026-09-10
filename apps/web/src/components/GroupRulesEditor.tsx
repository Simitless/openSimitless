import { HelpTip } from "@simitless/plugin-sdk/client";
import { useState } from "react";
import type { ChildAggregate, FilterTree, TypeNode } from "../api";
import FilterGroupBuilder, { countConditions, EMPTY_TREE } from "./FilterBuilder";

/**
 * Aggregate rules — the invariant a GROUP of this sub-table's records must
 * satisfy per parent record, where RecordRulesEditor's rules are about one
 * record at a time. "The debits of a posted entry's lines equal its credits."
 *
 * The `when` guard is a filter over the PARENT record, built with the same
 * builder as everything else — that is what lets a maker say "enforced once
 * Status is posted" and edit freely until then.
 */

/**
 * Field kinds whose values sum. Mirrors the server's NUMERIC_SORT_KINDS
 * (valueExpr.ts) minus the vote counters, which sum but mean nothing summed.
 */
const SUMMABLE_KINDS = new Set(["number", "money", "rating", "slider", "duration"]);

const OP_LABEL: Record<ChildAggregate["op"], string> = {
  eq: "must equal",
  lte: "must not exceed",
  gte: "must be at least",
};

const guardSize = (tree: FilterTree | undefined): number =>
  (tree?.conditions ?? []).reduce((sum, node) => sum + countConditions(node), 0);

export default function GroupRulesEditor({
  childName,
  fields,
  parentFields,
  fieldTypes,
  value,
  onChange,
}: {
  childName: string;
  /** This sub-table's fields. */
  fields: TypeNode[];
  /** The enclosing table's fields — the guard and `parentField` live there. */
  parentFields: TypeNode[];
  fieldTypes: { kind: string; operators: string[] }[];
  value: ChildAggregate[];
  onChange: (rules: ChildAggregate[]) => void;
}) {
  const [openId, setOpenId] = useState<string | null>(null);

  // Same draft-vs-saved discipline as RecordRulesEditor, for the same race:
  // deriving an edit from the server's copy loses whichever keystroke was
  // faster than the network.
  const [draft, setDraft] = useState<ChildAggregate[]>(value);
  const [saved, setSaved] = useState<ChildAggregate[]>(value);
  if (value !== saved && JSON.stringify(value) !== JSON.stringify(saved)) {
    setSaved(value);
    setDraft(value);
  }

  const save = (rules: ChildAggregate[]) => {
    setDraft(rules);
    onChange(rules);
  };
  const patch = (id: string, next: Partial<ChildAggregate>) =>
    save(draft.map((rule) => (rule.id === id ? { ...rule, ...next } : rule)));

  const summable = fields.filter((field) => SUMMABLE_KINDS.has(field.kind));
  const parentNumeric = parentFields.filter((field) => SUMMABLE_KINDS.has(field.kind));
  const parentOperatorsFor = (fieldId: string): string[] => {
    const field = parentFields.find((candidate) => candidate.id === fieldId);
    return fieldTypes.find((meta) => meta.kind === field?.kind)?.operators ?? [];
  };
  const nameOf = (list: TypeNode[], id: string) =>
    list.find((field) => field.id === id)?.name ?? "?";

  const add = () => {
    const first = summable[0];
    if (!first) return;
    const id = `agg_${Date.now().toString(36)}`;
    save([
      ...draft,
      { id, name: "", sumFieldId: first.id, op: "eq", against: { kind: "sum", fieldId: first.id } },
    ]);
    setOpenId(id);
  };

  /** One readable line for the collapsed row. */
  const summarise = (rule: ChildAggregate): string => {
    const left = `sum of ${nameOf(fields, rule.sumFieldId)}`;
    const right =
      rule.against.kind === "sum"
        ? `sum of ${nameOf(fields, rule.against.fieldId)}`
        : rule.against.kind === "const"
          ? String(rule.against.value)
          : nameOf(parentFields, rule.against.fieldId);
    const guard = guardSize(rule.when);
    return `${left} ${OP_LABEL[rule.op]} ${right}${guard > 0 ? ` · while parent matches ${guard}` : ""}`;
  };

  return (
    <div className="mt-3" data-testid="group-rules">
      <span className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
        Group rules (sums across one parent's records)
        <HelpTip label="Help about group rules">
          A rule about all of a parent record's “{childName}” rows together — debits equal credits,
          payments within the total. With a “while the parent matches” condition the group is free
          to edit until the parent enters that state (a draft being posted, say); the transition
          itself is refused while the rule is broken, and so is any write that would break it
          afterwards.
        </HelpTip>
      </span>
      {summable.length === 0 && (
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Add a numeric field first — a group rule compares sums.
        </p>
      )}
      <ul className="mt-2 flex flex-col gap-2">
        {draft.map((rule) => {
          const open = openId === rule.id;
          return (
            <li key={rule.id} className="rounded-lg border bg-gray-50/60 p-2 dark:bg-gray-900/40">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <button
                  type="button"
                  className="text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
                  title={open ? "Collapse" : "Expand"}
                  onClick={() => setOpenId(open ? null : rule.id)}
                >
                  {open ? "▾" : "▸"}
                </button>
                <input
                  className="min-w-40 flex-1 rounded-lg border px-2 py-1"
                  placeholder="Rule name (shown when it refuses a write)"
                  value={rule.name ?? ""}
                  onChange={(event) => patch(rule.id, { name: event.target.value })}
                />
                <span className="text-xs text-gray-500 dark:text-gray-400">{summarise(rule)}</span>
                <button
                  type="button"
                  className="text-gray-500 dark:text-gray-400 hover:text-red-600 dark:text-red-400"
                  title="Remove this rule"
                  onClick={() => save(draft.filter((other) => other.id !== rule.id))}
                >
                  🗑
                </button>
              </div>
              {open && (
                <div className="mt-2 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="text-gray-500">Sum of</span>
                    <select
                      className="rounded-lg border px-2 py-1"
                      value={rule.sumFieldId}
                      onChange={(event) => patch(rule.id, { sumFieldId: event.target.value })}
                    >
                      {summable.map((field) => (
                        <option key={field.id} value={field.id}>
                          {field.name}
                        </option>
                      ))}
                    </select>
                    <select
                      className="rounded-lg border px-2 py-1"
                      value={rule.op}
                      onChange={(event) =>
                        patch(rule.id, { op: event.target.value as ChildAggregate["op"] })
                      }
                    >
                      {(Object.keys(OP_LABEL) as ChildAggregate["op"][]).map((op) => (
                        <option key={op} value={op}>
                          {OP_LABEL[op]}
                        </option>
                      ))}
                    </select>
                    <select
                      className="rounded-lg border px-2 py-1"
                      value={rule.against.kind}
                      onChange={(event) => {
                        const kind = event.target.value;
                        if (kind === "sum")
                          patch(rule.id, {
                            against: { kind: "sum", fieldId: summable[0]?.id ?? "" },
                          });
                        else if (kind === "const")
                          patch(rule.id, { against: { kind: "const", value: 0 } });
                        else
                          patch(rule.id, {
                            against: { kind: "parentField", fieldId: parentNumeric[0]?.id ?? "" },
                          });
                      }}
                    >
                      <option value="sum">the sum of another field</option>
                      <option value="const">a fixed number</option>
                      <option value="parentField" disabled={parentNumeric.length === 0}>
                        a field on the parent
                      </option>
                    </select>
                    {rule.against.kind === "sum" && (
                      <select
                        className="rounded-lg border px-2 py-1"
                        value={rule.against.fieldId}
                        onChange={(event) =>
                          patch(rule.id, { against: { kind: "sum", fieldId: event.target.value } })
                        }
                      >
                        {summable.map((field) => (
                          <option key={field.id} value={field.id}>
                            {field.name}
                          </option>
                        ))}
                      </select>
                    )}
                    {rule.against.kind === "const" && (
                      <input
                        type="number"
                        className="w-28 rounded-lg border px-2 py-1"
                        value={rule.against.value}
                        onChange={(event) =>
                          patch(rule.id, {
                            against: { kind: "const", value: Number(event.target.value) || 0 },
                          })
                        }
                      />
                    )}
                    {rule.against.kind === "parentField" && (
                      <select
                        className="rounded-lg border px-2 py-1"
                        value={rule.against.fieldId}
                        onChange={(event) =>
                          patch(rule.id, {
                            against: { kind: "parentField", fieldId: event.target.value },
                          })
                        }
                      >
                        {parentNumeric.map((field) => (
                          <option key={field.id} value={field.id}>
                            {field.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <div>
                    <p className="mb-1 text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
                      Only while the parent record matches (leave empty to always enforce)
                    </p>
                    <FilterGroupBuilder
                      fields={parentFields}
                      group={rule.when ?? EMPTY_TREE}
                      operatorsFor={parentOperatorsFor}
                      onChange={(when) =>
                        patch(rule.id, { when: when.conditions.length > 0 ? when : undefined })
                      }
                    />
                  </div>
                  <label className="flex items-center gap-2 text-sm text-gray-500">
                    Refusal message
                    <input
                      className="min-w-60 flex-1 rounded-lg border px-2 py-1"
                      placeholder="Optional — shown instead of the generated wording"
                      value={rule.message ?? ""}
                      onChange={(event) => patch(rule.id, { message: event.target.value })}
                    />
                  </label>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        className="mt-2 rounded-lg border px-3 py-1 text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-50 dark:text-gray-300 dark:hover:bg-gray-800"
        disabled={summable.length === 0}
        onClick={add}
      >
        + group rule
      </button>
    </div>
  );
}
