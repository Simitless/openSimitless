import { constraintsOf, type DataConstraint, issuingOf } from "@simitless/core";
import { describe, expect, it } from "vitest";
import { registry } from "../../plugins";
import { constraintErrors, type WriteRules } from "./constraints";
import type { FieldRow } from "./validate";

/**
 * valFilt — the rule a *record* must satisfy, as opposed to the rule a *value*
 * must satisfy.
 */

const field = (kind: string, name: string, key: string, config: unknown = {}): FieldRow => ({
  id: `typ_01kym9wg83ewntrgwz5vhydrf${key}`,
  kind,
  name,
  config,
  storageKey: key,
});

const STATUS = field("dropdownselect", "Status", "a", { options: ["open", "closed"] });
const CLOSED_AT = field("datetime", "Closed on", "b");
const PRICE = field("number", "Price", "c");
const FIELDS = [STATUS, CLOSED_AT, PRICE];

const rules = (...constraints: DataConstraint[]): WriteRules => ({ constraints, zone: "UTC" });

const CLOSED_NEEDS_A_DATE: DataConstraint = {
  id: "c1",
  name: "Closed records are dated",
  when: { match: "all", conditions: [{ fieldId: STATUS.id, op: "eq", value: "closed" }] },
  must: { match: "all", conditions: [{ fieldId: CLOSED_AT.id, op: "notEmpty" }] },
};

describe("cross-field constraints on write", () => {
  it("only applies to the records the condition names", () => {
    const check = (data: Record<string, unknown>) =>
      constraintErrors(FIELDS, data, rules(CLOSED_NEEDS_A_DATE), registry);

    expect(check({ [STATUS.id]: "open" })).toEqual([]);
    expect(check({ [STATUS.id]: "closed", [CLOSED_AT.id]: "2026-08-04T12:00:00.000Z" })).toEqual(
      [],
    );
    const refused = check({ [STATUS.id]: "closed" });
    expect(refused).toHaveLength(1);
    expect(refused[0]?.message).toContain("Closed records are dated");
    // Attributed to the field the requirement names, so the form marks the
    // cell the writer has to fill rather than the one that made it apply.
    expect(refused[0]?.fieldId).toBe(CLOSED_AT.id);
  });

  it("treats a rule with no condition as one every record must satisfy", () => {
    // Legacy kept this as a separate bare constFilt/reqFilt pair; here it is
    // the same shape with `when` left out.
    const always: DataConstraint = {
      id: "c2",
      must: { match: "all", conditions: [{ fieldId: PRICE.id, op: "gt", value: 0 }] },
    };
    expect(constraintErrors(FIELDS, { [PRICE.id]: 5 }, rules(always), registry)).toEqual([]);
    expect(constraintErrors(FIELDS, { [PRICE.id]: 0 }, rules(always), registry)).toHaveLength(1);
    // And an absent value fails it, because the query written to find those
    // records would not return this one either.
    expect(constraintErrors(FIELDS, {}, rules(always), registry)).toHaveLength(1);
  });

  it("asks an issued record only about what may still change", () => {
    const issuing = issuingOf({ issuing: { numberFieldId: STATUS.id, open: [CLOSED_AT.id] } });
    const about = (id: string): DataConstraint => ({
      id: "c4",
      must: { match: "all", conditions: [{ fieldId: id, op: "notEmpty" }] },
    });
    const both = { ...rules(about(PRICE.id), about(CLOSED_AT.id)), issuing };
    const broken = (data: Record<string, unknown>) =>
      constraintErrors(FIELDS, data, both, registry).map((error) => error.fieldId);
    expect(broken({})).toEqual([PRICE.id, CLOSED_AT.id]);
    expect(broken({ [STATUS.id]: "F2027-0001" })).toEqual([CLOSED_AT.id]);
  });

  it("prefers the maker's wording when they wrote one", () => {
    const errors = constraintErrors(
      FIELDS,
      { [STATUS.id]: "closed" },
      rules({ ...CLOSED_NEEDS_A_DATE, message: "Say when it closed." }),
      registry,
    );
    expect(errors[0]?.message).toBe("Say when it closed.");
  });

  it("reports every broken rule, not the first", () => {
    const alsoPriced: DataConstraint = {
      id: "c3",
      must: { match: "all", conditions: [{ fieldId: PRICE.id, op: "notEmpty" }] },
    };
    expect(
      constraintErrors(
        FIELDS,
        { [STATUS.id]: "closed" },
        rules(CLOSED_NEEDS_A_DATE, alsoPriced),
        registry,
      ),
    ).toHaveLength(2);
  });
});

describe("reading rules out of a table's config", () => {
  it("drops what it cannot parse and keeps what it can", () => {
    // Config is workspace data. A rule someone hand-edited into nonsense must
    // not take down every write to the table — the same posture every plugin
    // takes to its own config.
    const parsed = constraintsOf({
      constraints: [
        CLOSED_NEEDS_A_DATE,
        { id: "broken" },
        { must: { match: "all", conditions: [] } },
        "not even an object",
      ],
    });
    expect(parsed).toHaveLength(1);
    expect(parsed[0]?.id).toBe("c1");
  });

  it("answers nothing for a table that has none", () => {
    expect(constraintsOf({})).toEqual([]);
    expect(constraintsOf(null)).toEqual([]);
    expect(constraintsOf({ constraints: "yes please" })).toEqual([]);
  });
});
