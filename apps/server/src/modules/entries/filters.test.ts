import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { registry } from "../../plugins";
import { translateFilters } from "./filters";
import type { FieldRow } from "./validate";

const dialect = new PgDialect();

// Real ids and real storage keys. The fixtures used to be `f-name`, which no
// field ever has — and `keyLiteral` refuses to inline anything that is not a
// key or a TypeID, precisely so a stray value cannot reach SQL text.
const fields: FieldRow[] = [
  { id: "typ_01kym9wg83ewntrgwz5vhydrf1", kind: "text", name: "Name", config: {}, storageKey: "a" },
  {
    id: "typ_01kym9wg83ewntrgwz5vhydrf2",
    kind: "number",
    name: "Price",
    config: {},
    storageKey: "b",
  },
  {
    id: "typ_01kym9wg83ewntrgwz5vhydrf3",
    kind: "dropdownselect",
    name: "Status",
    config: { options: ["a", "b"] },
    storageKey: "c",
  },
];
const [NAME, PRICE, STATUS] = fields.map((f) => f.id) as [string, string, string];

describe("translateFilters", () => {
  it("builds conditions for supported operators", () => {
    const { conditions, errors } = translateFilters(
      fields,
      [
        { fieldId: NAME, op: "contains", value: "drill" },
        { fieldId: PRICE, op: "gte", value: 10 },
        { fieldId: PRICE, op: "between", value: [1, 5] },
        { fieldId: STATUS, op: "notEmpty" },
      ],
      registry,
    );
    expect(errors).toEqual([]);
    expect(conditions).toHaveLength(4);
  });

  it("rejects operators the field type does not declare", () => {
    const { conditions, errors } = translateFilters(
      fields,
      [{ fieldId: NAME, op: "gt", value: "x" }],
      registry,
    );
    expect(conditions).toHaveLength(0);
    expect(errors[0]).toContain('does not support operator "gt"');
  });

  it("rejects unknown fields and malformed between", () => {
    const { errors } = translateFilters(
      fields,
      [
        { fieldId: "ghost", op: "eq", value: 1 },
        { fieldId: PRICE, op: "between", value: [1] },
      ],
      registry,
    );
    expect(errors).toHaveLength(2);
  });
});

/**
 * Found while benchmarking (backlog item 14, DECISIONS.md). A numeric comparison used to
 * compile to a bare `(data->>'x')::numeric`, which Postgres refuses the moment
 * any scanned row holds a non-numeric string — an empty one is enough — and
 * that surfaces as a 500 on an ordinary filter request.
 *
 * It is easy to reach because "is this comparison numeric?" is decided by the
 * JSON type of the submitted value, not by the field's kind: filtering a text
 * field with `{"value": 2024}` casts that entire column.
 */
describe("a numeric filter over values that are not all numbers", () => {
  const numericOps = [
    { op: "eq" as const, value: 10 },
    { op: "neq" as const, value: 10 },
    { op: "gt" as const, value: 10 },
    { op: "gte" as const, value: 10 },
    { op: "lt" as const, value: 10 },
    { op: "lte" as const, value: 10 },
    { op: "between" as const, value: [1, 5] },
  ];

  it("never emits an unguarded ::numeric cast", () => {
    for (const { op, value } of numericOps) {
      const { conditions, errors } = translateFilters(
        fields,
        [{ fieldId: PRICE, op, value }],
        registry,
      );
      expect(errors, op).toEqual([]);
      const sqlText = JSON.stringify(conditions[0]);
      // The guard must be present wherever the cast is.
      expect(sqlText, op).toContain("CASE WHEN");
      expect(sqlText, op).toContain("ELSE NULL END");
    }
  });

  it("guards a text field filtered with a numeric value", () => {
    // The reachable case: a number typed into the filter box of a text column.
    const { conditions, errors } = translateFilters(
      fields,
      [{ fieldId: NAME, op: "eq", value: 2024 }],
      registry,
    );
    expect(errors).toEqual([]);
    expect(JSON.stringify(conditions[0])).toContain("CASE WHEN");
  });
});

/**
 * B35 P2 — "entries on 2026-08-04" is a question about a calendar, and a
 * calendar belongs to somebody.
 *
 * The column holds an instant, so a day is a pair of instants and which pair
 * depends on where the asker is. Comparing the operand as text answers UTC's
 * question no matter who asked.
 */
describe("a day named against a datetime column", () => {
  const when: FieldRow = {
    id: "typ_01kym9wg83ewntrgwz5vhydrg1",
    kind: "datetime",
    name: "When",
    config: {},
    storageKey: "d",
  };
  const pinned: FieldRow = {
    ...when,
    id: "typ_01kym9wg83ewntrgwz5vhydrg2",
    config: { zone: "Asia/Tokyo" },
    storageKey: "e",
  };
  const dateOnly: FieldRow = {
    id: "typ_01kym9wg83ewntrgwz5vhydrg3",
    kind: "date",
    name: "Day",
    config: {},
    storageKey: "f",
  };
  const all = [when, pinned, dateOnly];

  /** The bound parameters of the one condition produced, in order. */
  const paramsOf = (filters: Parameters<typeof translateFilters>[1], zone?: string): unknown[] => {
    const { conditions, errors } = translateFilters(all, filters, registry, zone);
    expect(errors).toEqual([]);
    expect(conditions).toHaveLength(1);
    return dialect.sqlToQuery(conditions[0]!).params;
  };

  it("turns eq into the day's half-open range, in the asker's zone", () => {
    // Paris in August is +02:00, so the 4th starts at 22:00Z on the 3rd.
    expect(paramsOf([{ fieldId: when.id, op: "eq", value: "2026-08-04" }], "Europe/Paris")).toEqual(
      ["2026-08-03T22:00:00.000Z", "2026-08-04T22:00:00.000Z"],
    );
  });

  it("gives two readers in different zones different days", () => {
    const paris = paramsOf([{ fieldId: when.id, op: "eq", value: "2026-08-04" }], "Europe/Paris");
    const sydney = paramsOf(
      [{ fieldId: when.id, op: "eq", value: "2026-08-04" }],
      "Australia/Sydney",
    );
    // Sydney's 4th begins 8 hours before Paris's, and that is the point:
    // before this the answer was UTC's day for both of them.
    expect(sydney).toEqual(["2026-08-03T14:00:00.000Z", "2026-08-04T14:00:00.000Z"]);
    expect(sydney).not.toEqual(paris);
  });

  it("lets a pinned field override the asker's zone", () => {
    // The column means Tokyo, so it means Tokyo in a query too — whoever asks.
    expect(
      paramsOf([{ fieldId: pinned.id, op: "eq", value: "2026-08-04" }], "Europe/Paris"),
    ).toEqual(["2026-08-03T15:00:00.000Z", "2026-08-04T15:00:00.000Z"]);
  });

  it("reads 'after the 4th' as after the whole of it", () => {
    // `gt` from the day's *end*: otherwise every entry later that same day
    // matches "after the 4th", which is not what anybody means by it.
    expect(paramsOf([{ fieldId: when.id, op: "gt", value: "2026-08-04" }], "Europe/Paris")).toEqual(
      ["2026-08-04T22:00:00.000Z"],
    );
    expect(
      paramsOf([{ fieldId: when.id, op: "gte", value: "2026-08-04" }], "Europe/Paris"),
    ).toEqual(["2026-08-03T22:00:00.000Z"]);
    expect(paramsOf([{ fieldId: when.id, op: "lt", value: "2026-08-04" }], "Europe/Paris")).toEqual(
      ["2026-08-03T22:00:00.000Z"],
    );
    expect(
      paramsOf([{ fieldId: when.id, op: "lte", value: "2026-08-04" }], "Europe/Paris"),
    ).toEqual(["2026-08-04T22:00:00.000Z"]);
  });

  it("covers both whole days in a between", () => {
    expect(
      paramsOf(
        [{ fieldId: when.id, op: "between", value: ["2026-08-04", "2026-08-06"] }],
        "Europe/Paris",
      ),
    ).toEqual(["2026-08-03T22:00:00.000Z", "2026-08-06T22:00:00.000Z"]);
  });

  it("defaults to UTC when nobody said where they were", () => {
    expect(paramsOf([{ fieldId: when.id, op: "eq", value: "2026-08-04" }])).toEqual([
      "2026-08-04T00:00:00.000Z",
      "2026-08-05T00:00:00.000Z",
    ]);
  });

  it("leaves a full instant operand alone", () => {
    // Someone who names an instant means that instant; there is no day to widen.
    expect(
      paramsOf(
        [{ fieldId: when.id, op: "gte", value: "2026-08-04T12:00:00.000Z" }],
        "Europe/Paris",
      ),
    ).toEqual(["2026-08-04T12:00:00.000Z"]);
  });

  it("does not touch a zone-less date column", () => {
    // A `date` stores "2026-08-04" and compares as text, exactly as before —
    // widening it into instants is how you make a birthday timezone-sensitive.
    expect(
      paramsOf([{ fieldId: dateOnly.id, op: "eq", value: "2026-08-04" }], "Europe/Paris"),
    ).toEqual(["2026-08-04"]);
  });
});

/**
 * B35 P3 — an event span is a *period*, so the question is overlap.
 *
 * `startend` declared only empty/notEmpty because `data->>key` is the JSON
 * object's text and comparing that to a date is meaningless. Reaching one
 * level in gives two instants to compare, and "what is on Tuesday" then
 * includes the three-day workshop running through it rather than only the
 * things that begin that morning.
 */
describe("a date named against an event span", () => {
  const span: FieldRow = {
    id: "typ_01kym9wg83ewntrgwz5vhydrh1",
    kind: "startend",
    name: "Meeting",
    config: {},
    storageKey: "s",
  };

  const render = (
    filters: Parameters<typeof translateFilters>[1],
    zone?: string,
  ): { sql: string; params: unknown[] } => {
    const { conditions, errors } = translateFilters([span], filters, registry, zone);
    expect(errors).toEqual([]);
    expect(conditions).toHaveLength(1);
    return dialect.sqlToQuery(conditions[0]!);
  };

  it("reads a day as overlap, against both halves", () => {
    const { sql, params } = render([{ fieldId: span.id, op: "eq", value: "2026-08-04" }], "UTC");
    // start < end-of-day AND end >= start-of-day: the shape that catches a
    // span merely passing through the day.
    expect(sql).toContain("'start'");
    expect(sql).toContain("'end'");
    expect(params).toEqual(["2026-08-05T00:00:00.000Z", "2026-08-04T00:00:00.000Z"]);
  });

  it("asks the overlap in the reader's zone", () => {
    const { params } = render(
      [{ fieldId: span.id, op: "eq", value: "2026-08-04" }],
      "Australia/Sydney",
    );
    expect(params).toEqual(["2026-08-04T14:00:00.000Z", "2026-08-03T14:00:00.000Z"]);
  });

  it("treats before and after as the whole span having cleared the day", () => {
    // "after the 4th" — the span STARTS at or past the day's end.
    expect(render([{ fieldId: span.id, op: "gt", value: "2026-08-04" }], "UTC").params).toEqual([
      "2026-08-05T00:00:00.000Z",
    ]);
    // "before the 4th" — the span ENDED before the day began.
    expect(render([{ fieldId: span.id, op: "lt", value: "2026-08-04" }], "UTC").params).toEqual([
      "2026-08-04T00:00:00.000Z",
    ]);
  });

  it("spans a between across both whole days", () => {
    expect(
      render([{ fieldId: span.id, op: "between", value: ["2026-08-04", "2026-08-06"] }], "UTC")
        .params,
    ).toEqual(["2026-08-07T00:00:00.000Z", "2026-08-04T00:00:00.000Z"]);
  });

  it("still answers empty/notEmpty without a date", () => {
    const { errors, conditions } = translateFilters(
      [span],
      [{ fieldId: span.id, op: "notEmpty" }],
      registry,
    );
    expect(errors).toEqual([]);
    expect(conditions).toHaveLength(1);
  });

  it("refuses a comparison against something that is not a date", () => {
    // Before this the generic branch built `data->>key > 'urgent'`, comparing
    // the JSON object's text and returning whatever sorted above it — a filter
    // that looks like it works and quietly returns nonsense.
    const { errors } = translateFilters(
      [span],
      [{ fieldId: span.id, op: "gt", value: "urgent" }],
      registry,
    );
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("event span");
  });
});
