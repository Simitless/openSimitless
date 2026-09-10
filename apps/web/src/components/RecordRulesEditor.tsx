import { HelpTip } from "@simitless/plugin-sdk/client";
import { useState } from "react";
import type { DataConstraint, FilterTree, TypeNode } from "../api";
import FilterGroupBuilder, { countConditions, EMPTY_TREE } from "./FilterBuilder";

/**
 * valFilt — a table's cross-field rules, written with the filter builder.
 *
 * A field's settings can say "this must be an email". These say "if Status is
 * Closed, Closed Date must not be empty" — a statement about the record rather
 * than about a value, which is the whole of legacy's
 * `appTypeDataConstraints`.
 *
 * Both halves are ordinary filters, deliberately: the rule and the view a maker
 * would build to find the records that break it are the same object, so they
 * cannot come to describe different sets. The server evaluates them on write
 * through the same operator definitions the query uses (`filterOps.ts`), which
 * is what makes that promise true rather than merely intended.
 */

/** A rule with no condition applies to every record — legacy's bare pair. */
const isUnconditional = (rule: DataConstraint): boolean =>
  !rule.when || rule.when.conditions.length === 0;

const summarise = (tree: FilterTree | undefined): number =>
  (tree?.conditions ?? []).reduce((sum, node) => sum + countConditions(node), 0);

export default function RecordRulesEditor({
  fields,
  fieldTypes,
  value,
  onChange,
}: {
  fields: TypeNode[];
  fieldTypes: { kind: string; operators: string[] }[];
  value: DataConstraint[];
  onChange: (rules: DataConstraint[]) => void;
}) {
  const [openId, setOpenId] = useState<string | null>(null);

  /**
   * The rules being edited, held here rather than read back from the server on
   * every keystroke.
   *
   * Each edit saves, and a save is a round trip. Deriving the next edit from
   * the *saved* rules means two edits made faster than the network answers are
   * both computed from the same starting point, and the second silently
   * discards the first — name a rule, immediately add a condition, and the name
   * is gone. Found by the e2e suite: the case passes on its own and fails under
   * load, which is exactly the shape of a race.
   *
   * Server state still wins when it changes underneath (another tab, a
   * different table): the seed is re-taken whenever the SAVED rules change,
   * tracked against the last value the server gave rather than the last value
   * this sent.
   *
   * That distinction is the whole of it, and getting it wrong undid the fix it
   * was part of. Comparing against what was sent means the moment after an edit
   * — draft ahead, server not yet answered — reads as "the server disagrees",
   * so the draft was thrown away and replaced with the stale saved value. Add a
   * rule and it vanished until the round trip landed, which is a flicker to a
   * person and a failure to anything that clicks faster than the network.
   * Comparing against what the server last said instead, an in-flight save is
   * simply a value that has not changed yet.
   */
  const [draft, setDraft] = useState<DataConstraint[]>(value);
  const [saved, setSaved] = useState<DataConstraint[]>(value);
  if (value !== saved && JSON.stringify(value) !== JSON.stringify(saved)) {
    setSaved(value);
    setDraft(value);
  }

  const save = (rules: DataConstraint[]) => {
    setDraft(rules);
    onChange(rules);
  };

  const operatorsFor = (fieldId: string): string[] => {
    const field = fields.find((candidate) => candidate.id === fieldId);
    return fieldTypes.find((meta) => meta.kind === field?.kind)?.operators ?? [];
  };

  const patch = (id: string, next: Partial<DataConstraint>) =>
    save(draft.map((rule) => (rule.id === id ? { ...rule, ...next } : rule)));

  const add = () => {
    // The id only has to be unique within this table's config; it never
    // addresses anything outside it.
    const id = `rule_${Date.now().toString(36)}`;
    save([...draft, { id, name: "", when: EMPTY_TREE, must: EMPTY_TREE }]);
    setOpenId(id);
  };

  return (
    <div className="mt-3" data-testid="record-rules">
      <span className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
        Record rules
        <HelpTip label="Help about record rules">
          A rule refuses a record that breaks it, whichever way it was written — the form, an
          import, the API, a webhook. “If” names the records the rule applies to; leave it empty to
          apply it to all of them. Both halves are ordinary filters, so the same conditions you
          would use to find offending records are the ones that stop them being written.
        </HelpTip>
      </span>
      {fields.length === 0 && (
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Add a field first — a rule is about fields.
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
                  placeholder="Rule name (shown when it refuses a record)"
                  value={rule.name ?? ""}
                  onChange={(event) => patch(rule.id, { name: event.target.value })}
                />
                <span className="text-xs text-gray-500 dark:text-gray-400">
                  {isUnconditional(rule)
                    ? "every record"
                    : `if ${summarise(rule.when)} condition${summarise(rule.when) === 1 ? "" : "s"}`}
                  {" · must match "}
                  {summarise(rule.must)}
                </span>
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
                  <div>
                    <p className="mb-1 text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
                      If a record matches (leave empty for every record)
                    </p>
                    <FilterGroupBuilder
                      fields={fields}
                      group={rule.when ?? EMPTY_TREE}
                      operatorsFor={operatorsFor}
                      onChange={(when) => patch(rule.id, { when })}
                    />
                  </div>
                  <div>
                    <p className="mb-1 text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
                      it must also match
                    </p>
                    <FilterGroupBuilder
                      fields={fields}
                      group={rule.must}
                      operatorsFor={operatorsFor}
                      onChange={(must) => patch(rule.id, { must })}
                    />
                  </div>
                  <label className="flex items-center gap-2 text-sm text-gray-500">
                    Refusal message
                    <input
                      className="min-w-60 flex-1 rounded-lg border px-2 py-1"
                      placeholder="Optional — shown instead of the rule's name"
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
        disabled={fields.length === 0}
        onClick={add}
      >
        + record rule
      </button>
    </div>
  );
}
