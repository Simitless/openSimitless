import { PgDialect } from "drizzle-orm/pg-core";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { registry } from "../../plugins";
import { leafTest, leafToSql } from "./filterOps";
import type { FieldRow } from "./validate";

/**
 * The two readers of a filter, held against each other over real values.
 *
 * `filterOps.ts` keeps the SQL and in-memory spellings of each operator side by
 * side so a change to one is visibly a change to the other. This is the part
 * that proves they *mean* the same thing: every case below is run twice — once
 * as a `WHERE` clause against a real Postgres holding the rows, once as the
 * evaluator over the same values in memory — and the two sets of ids must be
 * identical.
 *
 * It exists because the failure it guards against is silent. A constraint that
 * accepts a record the filter written to describe it would not return does not
 * error; it just quietly makes a report wrong, months later.
 *
 * ## What is deliberately not generated
 *
 * The divergences documented at the top of `filterOps.ts` are real, and this
 * suite steers around them **on purpose** rather than by accident:
 *
 * - **Mixed-case text ranges.** CI's Postgres is `en_US.utf8` on glibc, which
 *   sorts "apple" before "Banana"; JS compares UTF-16 code units, which does
 *   not. Range operands here stay within lowercase ASCII, where every collation
 *   agrees. Note that this is *nearly* unreachable anyway: the `text` kind
 *   declares no ordering operators at all, so a text range needs a numeric
 *   column filtered with a string.
 * - **Numbers past float64.** `numeric` is arbitrary precision.
 * - **Non-ASCII case folding**, where `ILIKE` follows the database's ctype.
 *
 * Everything else — absent keys, empty strings, non-numeric text in a numeric
 * column, JSON nulls, malformed spans, wildcards typed into a search box — is
 * generated, because those are what real tables hold.
 */

const dialect = new PgDialect();

const url =
  process.env.CONTROL_DATABASE_URL ??
  "postgres://simitless:simitless@localhost:5433/simitless_control";

/** Skip rather than fail where no database is reachable (no Docker locally). */
async function databaseReachable(): Promise<boolean> {
  const probe = postgres(url, { max: 1, connect_timeout: 3, onnotice: () => {} });
  try {
    await probe`SELECT 1`;
    return true;
  } catch {
    return false;
  } finally {
    await probe.end({ timeout: 1 });
  }
}

const reachable = await databaseReachable();
const client = reachable ? postgres(url, { max: 1, onnotice: () => {} }) : null;

afterAll(async () => {
  await client?.end({ timeout: 5 });
});

const field = (kind: string, name: string, key: string, config: unknown = {}): FieldRow => ({
  id: `typ_01kym9wg83ewntrgwz5vhydrf${key}`,
  kind,
  name,
  config,
  storageKey: key,
});

const TEXT = field("text", "Title", "a");
const NUMBER = field("number", "Price", "b");
const WHEN = field("datetime", "When", "c");
const DAY = field("date", "Day", "d");
const SPAN = field("startend", "Meeting", "e");
const FLAG = field("checkbox", "Done", "f");
const PINNED = field("datetime", "Tokyo", "g", { zone: "Asia/Tokyo" });
const CALC = field("calculation", "Due", "h", { formula: "today()" });
const FIELDS = [TEXT, NUMBER, WHEN, DAY, SPAN, FLAG, PINNED, CALC];

/**
 * What a column actually holds in a table that has been used: the value the
 * form writes, and also the empty string, the absent key, the text left behind
 * by an import into a numeric column, and the half-filled object.
 */
const VALUES: Record<string, unknown[]> = {
  [TEXT.id]: ["apple", "Banana", "", "50% off", "a_b", "true", "42", "APPLE"],
  // A numeric column reached by an import holds text; the guard in
  // `numericExpr` is why that is a non-match rather than a 500.
  [NUMBER.id]: [42, 0, -1.5, 7, "42", "", "abc", true],
  [WHEN.id]: [
    "2026-08-03T23:59:59.999Z",
    "2026-08-04T00:00:00.000Z",
    "2026-08-04T12:00:00.000Z",
    "2026-08-04T23:59:59.999Z",
    "2026-08-05T00:00:00.000Z",
    "",
  ],
  [DAY.id]: ["2026-08-03", "2026-08-04", "2026-08-05", ""],
  [SPAN.id]: [
    { start: "2026-08-01T09:00:00.000Z", end: "2026-08-06T17:00:00.000Z" },
    { start: "2026-08-04T09:00:00.000Z", end: "2026-08-04T10:00:00.000Z" },
    { start: "2026-08-05T00:00:00.000Z", end: "2026-08-05T01:00:00.000Z" },
    // A span whose end is exactly a day boundary: half-open on both sides is
    // what decides which day it belongs to.
    { start: "2026-08-03T22:00:00.000Z", end: "2026-08-04T00:00:00.000Z" },
    {},
    "not a span",
  ],
  [FLAG.id]: [true, false, "true", 1],
  [PINNED.id]: ["2026-08-03T15:00:00.000Z", "2026-08-04T14:59:59.999Z", "2026-08-04T15:00:00.000Z"],
  // A formula says "no date" with an empty string, and a date it could not
  // work out with an error.
  [CALC.id]: ["2026-08-03", "2026-08-05", "", "#ERR: no", 12],
};

/**
 * One row per interesting value, the other columns absent — because an absent
 * key is itself one of the cases, and a row that fills every column would never
 * exercise it.
 */
const ROWS: { id: string; data: Record<string, unknown> }[] = [
  // A row with nothing in it at all: every `empty` must find it, every
  // comparison must not.
  { id: "r_blank", data: {} },
];
for (const [fieldId, values] of Object.entries(VALUES)) {
  for (const [index, value] of values.entries()) {
    ROWS.push({ id: `r_${fieldId.slice(-1)}${index}`, data: { [fieldId]: value } });
  }
}

/** The same rows keyed the way the column stores them. */
function stored(data: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [fieldId, value] of Object.entries(data)) {
    const owner = FIELDS.find((candidate) => candidate.id === fieldId);
    out[owner?.storageKey ?? fieldId] = value;
  }
  return out;
}

interface Case {
  field: FieldRow;
  op: string;
  value?: unknown;
  zone?: string;
}

const CASES: Case[] = [
  ...["apple", "", "APPLE", "42"].map((value) => ({ field: TEXT, op: "eq", value })),
  ...["apple", ""].map((value) => ({ field: TEXT, op: "neq", value })),
  // The wildcards are the point: typed into a search box they are characters,
  // and an unescaped LIKE pattern silently made them operators.
  ...["app", "APP", "50%", "a_b", "%", "_"].map((value) => ({
    field: TEXT,
    op: "contains",
    value,
  })),
  { field: TEXT, op: "empty" },
  { field: TEXT, op: "notEmpty" },

  ...["eq", "neq", "gt", "gte", "lt", "lte"].flatMap((op) =>
    [42, 0, -1.5].map((value) => ({ field: NUMBER, op, value })),
  ),
  { field: NUMBER, op: "between", value: [0, 42] },
  { field: NUMBER, op: "between", value: [42, 0] },
  // A number typed as text: the comparison becomes textual, which is the one
  // path where the database's collation could disagree with JS. Lowercase
  // ASCII digits sort identically under every collation, which is why these
  // operands look like this.
  { field: NUMBER, op: "eq", value: "42" },
  { field: NUMBER, op: "gt", value: "1" },
  { field: NUMBER, op: "lte", value: "abc" },
  { field: NUMBER, op: "eq", value: true },
  { field: NUMBER, op: "empty" },
  { field: NUMBER, op: "notEmpty" },

  ...["eq", "neq", "gt", "gte", "lt", "lte"].flatMap((op) =>
    ["UTC", "Australia/Sydney", "America/Los_Angeles"].map((zone) => ({
      field: WHEN,
      op,
      value: "2026-08-04",
      zone,
    })),
  ),
  { field: WHEN, op: "between", value: ["2026-08-04", "2026-08-04"], zone: "UTC" },
  { field: WHEN, op: "between", value: ["2026-08-03", "2026-08-05"], zone: "Australia/Sydney" },
  // An operand that is a full instant is a moment, not a day — a different
  // branch, and the one an API client uses.
  { field: WHEN, op: "gte", value: "2026-08-04T12:00:00.000Z" },
  { field: WHEN, op: "eq", value: "2026-08-04T12:00:00.000Z" },
  // #404: a typed time, read in the asker's zone, and one naming its own.
  ...["eq", "gt", "lt"].flatMap((op) =>
    ["UTC", "Australia/Sydney", "America/Los_Angeles"].map((zone) => ({
      field: WHEN,
      op,
      value: "2026-08-04T05:00",
      zone,
    })),
  ),
  { field: WHEN, op: "gte", value: "2026-08-04 05:00", zone: "America/Los_Angeles" },
  { field: WHEN, op: "lt", value: "2026-08-04T22:00:00+10:00" },
  { field: WHEN, op: "between", value: ["2026-08-04T00:00", "2026-08-04T12:00"], zone: "UTC" },
  { field: PINNED, op: "gt", value: "2026-08-04T23:59", zone: "America/Los_Angeles" },
  { field: SPAN, op: "eq", value: "2026-08-04T19:30", zone: "Australia/Sydney" },
  { field: WHEN, op: "empty" },
  { field: WHEN, op: "notEmpty" },
  // A pinned column answers in ITS zone whoever asks, so the reader's zone
  // must make no difference to these two.
  { field: PINNED, op: "eq", value: "2026-08-04", zone: "UTC" },
  { field: PINNED, op: "eq", value: "2026-08-04", zone: "America/Los_Angeles" },

  ...["eq", "neq", "gt", "gte", "lt", "lte"].map((op) => ({
    field: DAY,
    op,
    value: "2026-08-04",
    zone: "Australia/Sydney",
  })),
  { field: DAY, op: "between", value: ["2026-08-03", "2026-08-04"] },
  { field: DAY, op: "empty" },
  { field: DAY, op: "notEmpty" },

  ...["eq", "neq", "gt", "gte", "lt", "lte"].flatMap((op) =>
    ["UTC", "Australia/Sydney"].map((zone) => ({ field: SPAN, op, value: "2026-08-04", zone })),
  ),
  { field: SPAN, op: "between", value: ["2026-08-04", "2026-08-05"] },
  { field: SPAN, op: "eq", value: "2026-08-04T09:30:00.000Z" },
  { field: SPAN, op: "empty" },
  { field: SPAN, op: "notEmpty" },

  // B161: relative days. Which day they are is `evaluateFilter.test.ts`'s
  // question; this one is whether both readers mean the same day.
  ...[DAY, WHEN, SPAN, PINNED, CALC].flatMap((one) =>
    ["eq", "neq", "gt", "gte", "lt", "lte"].flatMap((op) =>
      ["today", "today-7", "today+30"].map((value) => ({ field: one, op, value })),
    ),
  ),
  ...[DAY, WHEN, SPAN].map((one) => ({
    field: one,
    op: "between",
    value: ["yesterday", "today+7"],
  })),
  ...["lt", "lte", "gte"].map((op) => ({ field: CALC, op, value: "2026-08-04" })),

  { field: FLAG, op: "eq", value: true },
  { field: FLAG, op: "eq", value: false },
  { field: FLAG, op: "eq", value: "true" },
  { field: FLAG, op: "empty" },
  { field: FLAG, op: "notEmpty" },
];

const label = (test: Case): string =>
  `${test.field.name} ${test.op} ${JSON.stringify(test.value)}${test.zone ? ` @${test.zone}` : ""}`;

describe.skipIf(!reachable)("a filter answered by SQL and by the evaluator", () => {
  const schema = `valfilt_${Math.abs(Date.now() % 100000)}_${process.pid}`;
  const fieldsById = new Map(FIELDS.map((one) => [one.id, one]));

  // Relative days are read against a fixed clock, inside the generated rows'
  // dates. Only `Date`: the database client needs its timers.
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-08-04T12:00:00.000Z") });
  });
  afterAll(() => {
    vi.useRealTimers();
  });

  it("returns the same records both ways, for every operator and value", async () => {
    const db = client!;
    await db.unsafe(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await db.unsafe(`CREATE SCHEMA ${schema}`);
    await db.unsafe(`SET search_path TO ${schema}`);
    await db.unsafe(`CREATE TABLE ent (id text PRIMARY KEY, data jsonb NOT NULL DEFAULT '{}')`);
    for (const row of ROWS) {
      await db`INSERT INTO ent (id, data) VALUES (${row.id}, ${db.json(
        stored(row.data) as never,
      )})`;
    }

    const disagreements: string[] = [];
    for (const test of CASES) {
      const filter = { fieldId: test.field.id, op: test.op, value: test.value };
      const zone = test.zone ?? "UTC";

      const { condition, error } = leafToSql(filter, fieldsById, registry, zone);
      expect(error, label(test)).toBeUndefined();
      const query = dialect.sqlToQuery(condition!);
      const fromSql = (
        (await db.unsafe(
          `SELECT id FROM ent WHERE ${query.sql}`,
          query.params as never[],
        )) as unknown as { id: string }[]
      )
        .map((row) => row.id)
        // Both sides sorted in JS. Ordering by `id` in the query would compare
        // the ids under the database's collation, which is the one thing this
        // suite must not accidentally depend on.
        .sort();

      const fromMemory = ROWS.filter((row) => {
        const { truth, error: testError } = leafTest(filter, fieldsById, registry, zone, row.data);
        expect(testError, label(test)).toBeUndefined();
        return truth === true;
      }).map((row) => row.id);

      if (JSON.stringify(fromSql) !== JSON.stringify(fromMemory.sort())) {
        disagreements.push(
          `${label(test)}\n  sql:      ${fromSql.join(", ") || "(none)"}\n  evaluator: ${
            fromMemory.join(", ") || "(none)"
          }`,
        );
      }
    }

    await db.unsafe(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    // Reported together rather than one at a time: when a shared operator
    // breaks, seeing all of what it broke is the diagnosis.
    expect(disagreements.join("\n"), `${disagreements.length} of ${CASES.length} cases`).toBe("");
  }, 120_000);
});
