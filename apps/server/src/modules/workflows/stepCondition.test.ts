import type { FilterTree } from "@simitless/core";
import { describe, expect, it } from "vitest";
import { registry } from "../../plugins";
import type { FieldRow } from "../entries/validate";
import { isAlways, stepVerdict } from "./stepCondition";

/**
 * The conditional step, in words.
 *
 * The evaluator itself is proved elsewhere — `evaluateFilter.test.ts` states
 * what a tree means and `filterDifferential.test.ts` proves the database and
 * the in-memory reading agree. What is decided *here* is what a workflow does
 * with the answer, and the third case is the one worth the file: a condition
 * that could not be evaluated must not run the step.
 */

const field = (kind: string, name: string, key: string): FieldRow => ({
  id: `typ_01kym9wg83ewntrgwz5vhydrf${key}`,
  kind,
  name,
  config: {},
  storageKey: key,
});

const AMOUNT = field("number", "Amount", "a");
const STATUS = { ...field("dropdownselect", "Status", "b"), config: { options: ["open", "paid"] } };
const FIELDS = [AMOUNT, STATUS];

const all = (...conditions: FilterTree["conditions"]): FilterTree => ({ match: "all", conditions });
const verdict = (when: FilterTree | undefined, data: Record<string, unknown>) =>
  stepVerdict(when, FIELDS, data, registry, "UTC");

describe("whether a step with a condition runs", () => {
  it("treats no condition, and a condition of nothing, as always", () => {
    expect(isAlways(undefined)).toBe(true);
    expect(isAlways(all())).toBe(true);
    expect(verdict(undefined, {}).run).toBe(true);
    expect(verdict(all(), { [AMOUNT.id]: 1 }).run).toBe(true);
  });

  it("runs the step only for a record the filter matches", () => {
    const over1000 = all({ fieldId: AMOUNT.id, op: "gt", value: 1000 });
    expect(verdict(over1000, { [AMOUNT.id]: 1500 }).run).toBe(true);
    expect(verdict(over1000, { [AMOUNT.id]: 200 }).run).toBe(false);
    // An empty field is a record that does not match, NOT a broken condition —
    // the engine warns about the second and stays quiet about the first, and
    // an automation on a half-filled record would otherwise log on every save.
    const absent = verdict(over1000, {});
    expect(absent.run).toBe(false);
    expect(absent.problem).toBeUndefined();
  });

  it("is the if and the else — two steps, opposite conditions, one record", () => {
    // The shape a maker writes for "email the manager over 1000, the customer
    // otherwise". No branch node: the flat list still describes both arms.
    const record = { [AMOUNT.id]: 1500 };
    expect(verdict(all({ fieldId: AMOUNT.id, op: "gt", value: 1000 }), record).run).toBe(true);
    expect(verdict(all({ fieldId: AMOUNT.id, op: "lte", value: 1000 }), record).run).toBe(false);
  });

  it("reads the record it is given, so an earlier step's write decides", () => {
    const nowPaid = all({ fieldId: STATUS.id, op: "eq", value: "paid" });
    expect(verdict(nowPaid, { [STATUS.id]: "open" }).run).toBe(false);
    expect(verdict(nowPaid, { [STATUS.id]: "paid" }).run).toBe(true);
  });

  it("does NOT run a step whose condition could not be evaluated, and says why", () => {
    // A field deleted after the workflow was written is the live case: the
    // condition names an id nothing answers to. Running the step anyway would
    // post the webhook the guard existed to prevent.
    const gone = all({ fieldId: "typ_01kym9wg83ewntrgwz5vhydrfz", op: "eq", value: "x" });
    const result = verdict(gone, {});
    expect(result.run).toBe(false);
    expect(result.problem).toBeTruthy();
  });
});
