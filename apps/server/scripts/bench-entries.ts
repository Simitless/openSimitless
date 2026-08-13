/**
 * Entry-filter benchmark, on the shape the platform actually stores
 * (DESIGN-STORAGE.md §9 item 8).
 *
 * The numbers this script used to produce described a table that no longer
 * exists. It built one `bench_entries` holding every type's rows, scoped every
 * query with `workspace_id AND app_id AND type_id`, keyed the JSONB by
 * 26-character field ids, and indexed numbers with the bare `(…)::numeric`
 * cast. M61 removed all four: records live in `<workspace>.ent_<typeId>`, the
 * table *is* the type so `type_id` is neither a column nor a predicate, values
 * are keyed by short storage keys (§4), and §5 requires the regex-guarded
 * numeric expression because the bare cast refuses to build.
 *
 * ## Nothing here spells out its own SQL
 *
 * The queries are built by the modules that build them in production —
 * `translateFilters` with the real plugin registry, `sortExpr` for ORDER BY,
 * `cursorPlan` for the cursor, `boundedCount` for the total — and handed
 * to `EXPLAIN` through drizzle's own `toSQL()`. The indexes come from
 * `indexesFor`, the table from `createTypeTableStatements`.
 *
 * That is not tidiness. A benchmark that writes its own version of the query is
 * measuring a query nobody runs, and it fails in the direction that flatters:
 * Postgres matches an expression index to a query by comparing parsed
 * expressions, so a bench whose SQL differs from the product's by one `lower()`
 * reports an index working that in production is never used. `valueExpr.ts`
 * exists to stop the query and the index drifting apart; this script has the
 * same reason to import rather than restate.
 *
 *   pnpm --filter @simitless/server bench:entries              # 2,000,000 rows
 *   ROWS=200000 pnpm --filter @simitless/server bench:entries  # quicker pass
 *   KEEP=1 …                                                   # leave the schema behind
 *   KEYS=0 …                                                   # skip the §4 key-encoding sizing
 *
 * Reads DATA_DATABASE_URL. Everything it creates lives in a `bench_ws` schema
 * that is dropped on the way out, so it never touches real data.
 */
import { and, eq, sql, type SQL } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { dataSchema, type EntryFilter } from "@simitless/core";
import { registry } from "../src/plugins";
import { boundedCount } from "../src/modules/entries/boundedCount";
import { entryTableFor } from "../src/modules/entries/entryTable";
import { indexesFor, trigramOpclass } from "../src/modules/entries/fieldIndexes";
import { translateFilters } from "../src/modules/entries/filters";
import {
  encodeCursor,
  decodeCursor,
  cursorPlan,
  orderByFor,
  type SortKey,
} from "../src/modules/entries/keyset";
import { createTypeTableStatements, tableNameForType } from "../src/modules/entries/typeTables";
import { isNumericField, sortExpr } from "../src/modules/entries/valueExpr";
import type { FieldRow } from "../src/modules/entries/validate";

const ROWS = Number(process.env.ROWS ?? 2_000_000);
const RUNS = Number(process.env.RUNS ?? 3);
const KEEP = process.env.KEEP === "1";
const MEASURE_KEYS = process.env.KEYS !== "0";
const url = process.env.DATA_DATABASE_URL;

if (!url) {
  console.error("DATA_DATABASE_URL is not set");
  process.exit(1);
}

const SCHEMA = "bench_ws";
const WORKSPACE = "wrk_bench";
const APP = "app_bench";
const PAGE = 50;
/**
 * How deep the "deep page" cases reach.
 *
 * 100,000 at the default size, and half the table on a quick pass — a page
 * beyond the last row measures nothing, and the point of the case is the walk
 * `OFFSET` performs, which is proportional to the depth either way.
 */
const DEEP = Math.min(100_000, Math.max(PAGE, Math.floor(ROWS / 2)));

/** A TypeID-shaped id, so the real name and index guards accept it. */
function benchId(suffix: string): string {
  return `typ_${suffix.padStart(26, "0")}`;
}

const TYPE_ID = benchId("bench");
/** The same rows keyed by field id instead of storage key — see §4, measured below. */
const TYPE_ID_LONG_KEYS = benchId("longkeys");

/**
 * Five fields of four kinds, with the storage keys `issueStorageKey` would have
 * handed out. The kinds are real: `translateFilters` refuses an operator the
 * field's plugin does not declare, so a wrong kind here fails loudly rather
 * than quietly measuring something else.
 */
const FIELDS: FieldRow[] = [
  { id: benchId("fname"), kind: "text", name: "Name", config: {}, storageKey: "a" },
  { id: benchId("femail"), kind: "email", name: "Email", config: {}, storageKey: "b" },
  {
    id: benchId("fstatus"),
    // `dropdownselect`, not `select` — there is no kind by that name, and the
    // registry says so rather than quietly measuring something else. The old
    // bench could not have noticed: it never asked a plugin anything.
    kind: "dropdownselect",
    name: "Status",
    config: { options: ["active", "archived", "draft", "pending"] },
    storageKey: "c",
  },
  { id: benchId("famount"), kind: "number", name: "Amount", config: {}, storageKey: "d" },
  { id: benchId("fcity"), kind: "text", name: "City", config: {}, storageKey: "e" },
];

const [NAME, EMAIL, STATUS, AMOUNT, CITY] = FIELDS as [
  FieldRow,
  FieldRow,
  FieldRow,
  FieldRow,
  FieldRow,
];

interface Case {
  name: string;
  filters?: EntryFilter[];
  /** Field to ORDER BY, before the recency and id tiebreakers. */
  sort?: FieldRow;
  /**
   * How the deep page is reached.
   *
   * `offset` walks and discards rows. `cursor` is the predicate
   * `cursorPlan` actually emits. `range` is a bare `k1 > v1` on the first
   * sort key — NOT what the route sends, kept because it is what the previous
   * benchmark measured and called a cursor, and the gap between the two rows is
   * the whole of §8's correction.
   */
  deep?: "offset" | "cursor" | "range";
  /** Timed as a whole call rather than EXPLAINed — the real helper, round-trip included. */
  count?: "bounded" | "exact";
}

const CASES: Case[] = [
  {
    name: "eq on a text field",
    filters: [{ fieldId: EMAIL.id, op: "eq", value: "user500000@example.com" }],
  },
  {
    name: "eq on a low-cardinality field (status)",
    filters: [{ fieldId: STATUS.id, op: "eq", value: "archived" }],
  },
  {
    name: "numeric range",
    filters: [{ fieldId: AMOUNT.id, op: "gt", value: 9900 }],
  },
  {
    // One city in six matches, so ~333k rows of a 2M table do. A trigram index
    // is used and barely helps, because the work is the heap fetches, not
    // finding them — which is worth measuring rather than hiding, but it is not
    // what `contains` usually means.
    name: "contains (ILIKE %…%), one row in six",
    filters: [{ fieldId: CITY.id, op: "contains", value: "ambridge" }],
  },
  {
    // What someone typing into a search box normally gets: a substring that
    // matches almost nothing.
    name: "contains (ILIKE %…%), selective",
    filters: [{ fieldId: EMAIL.id, op: "contains", value: "user1999999@" }],
  },
  { name: "sort by a text field, first page", sort: NAME },
  {
    name: `sort by a text field, deep page (offset ${DEEP.toLocaleString()})`,
    sort: NAME,
    deep: "offset",
  },
  { name: "sort by a text field, deep page (cursor)", sort: NAME, deep: "cursor" },
  {
    name: "sort by a text field, deep page (bare range on the first key)",
    sort: NAME,
    deep: "range",
  },
  // The query the product runs more than any other: open a table, no sort, no
  // filter, first page. It is served by the `_scope` index — but only since
  // the ORDER BY stopped saying `NULLS LAST` on columns that cannot be null,
  // which is an ordering that index does not have.
  { name: "default order, first page" },
  { name: "default order, deep page (offset)", deep: "offset" },
  { name: "default order, deep page (cursor)", deep: "cursor" },
  {
    name: "filter + sort together",
    filters: [{ fieldId: STATUS.id, op: "eq", value: "active" }],
    sort: NAME,
  },
  {
    name: "count of a filtered set (bounded)",
    filters: [{ fieldId: STATUS.id, op: "eq", value: "active" }],
    count: "bounded",
  },
  {
    name: "count of a filtered set (exact count(*))",
    filters: [{ fieldId: STATUS.id, op: "eq", value: "active" }],
    count: "exact",
  },
];

type Client = ReturnType<typeof postgres>;
type Db = ReturnType<typeof drizzle<typeof dataSchema>>;

/**
 * The WHERE and ORDER BY of one case, assembled exactly as `GET /entries` does.
 *
 * Scope is workspace and app only — the type is the table. The sort always ends
 * with `updated_at DESC, id DESC`, because the cursor's last key has to be
 * unique or a page boundary between equal rows repeats or skips them.
 */
function build(testCase: Case, cursor?: string): { conditions: SQL[]; keys: SortKey[] } {
  const table = entryTableFor(TYPE_ID);
  const conditions: SQL[] = [eq(table.workspaceId, WORKSPACE), eq(table.appId, APP)];
  if (testCase.filters) {
    const { conditions: translated, errors } = translateFilters(FIELDS, testCase.filters, registry);
    if (errors.length > 0) throw new Error(`${testCase.name}: ${errors.join("; ")}`);
    const combined = and(...translated);
    if (combined) conditions.push(combined);
  }
  const keys: SortKey[] = [];
  if (testCase.sort) {
    keys.push({
      expr: sortExpr(testCase.sort),
      dir: 1,
      type: isNumericField(testCase.sort) ? "numeric" : "text",
      nullable: true,
    });
  }
  // `nullable: false` exactly as the route sets it — these are NOT NULL
  // columns, and it decides both the ORDER BY and whether the predicate can be
  // seeked with. Measuring them as nullable would measure a query the server
  // stopped sending.
  keys.push({ expr: sql`${table.updatedAt}`, dir: -1, type: "timestamptz", nullable: false });
  keys.push({ expr: sql`${table.id}`, dir: -1, type: "text", nullable: false });
  if (cursor) {
    const position = decodeCursor(cursor, keys.length);
    if (!position) throw new Error(`${testCase.name}: cursor does not match the sort`);
    if (testCase.deep === "range") {
      // Deliberately NOT keysetCondition: the first key alone, compared with a
      // plain `>`. It returns a plausible page and cannot be paged with
      // (ties are skipped or repeated), which is why the route does not emit
      // it. Measured only so the number the old bench published has something
      // truthful to sit beside.
      const first = keys[0]!;
      const value = position[0];
      if (value !== null && value !== undefined) conditions.push(sql`${first.expr} > ${value}`);
    } else {
      // `primary` is what the route runs for a page mid-block, which is where
      // a deep page lands. Its `tail` is a second query, and only at the
      // boundary where the rows that have a value run out — the walk in §8's
      // verification hit it once across 101 pages.
      const plan = cursorPlan(keys, position);
      if (plan) conditions.push(plan.primary);
    }
  }
  return { conditions, keys };
}

/** The page query for a case, as drizzle builds it. */
function pageQuery(db: Db, testCase: Case, cursor?: string) {
  const table = entryTableFor(TYPE_ID);
  const { conditions, keys } = build(testCase, cursor);
  const orderBys = orderByFor(keys);
  // The sort-key values come back as columns, as the route does it, so a cursor
  // carries exactly what Postgres compared rather than a JS re-derivation.
  const keyColumns = Object.fromEntries(
    keys.map((key, index) => [`__k${index}`, sql<string | null>`${key.expr}`]),
  );
  return db
    .select({ id: table.id, ...keyColumns })
    .from(table)
    .where(and(...conditions))
    .orderBy(...orderBys)
    .limit(PAGE)
    .offset(testCase.deep === "offset" ? DEEP : 0);
}

/** The two orderings the cases page through: with a field sort, and without. */
interface Cursors {
  sorted: string;
  plain: string;
}

const cursorFor = (testCase: Case, cursors: Cursors) =>
  testCase.sort ? cursors.sorted : cursors.plain;

/**
 * Real cursors for the position `OFFSET DEEP` reaches, one per ordering.
 *
 * Taken from the row the offset page ends on, encoded and decoded through the
 * shipped functions — so the predicate under measurement is the one a client
 * following `x-next-cursor` would actually send. The old bench stood a literal
 * `> 'm'` in for this, which is a different query with a different plan.
 */
async function cursorsForDeepPage(db: Db): Promise<Cursors> {
  const take = async (probe: Case): Promise<string> => {
    const rows = await pageQuery(db, probe);
    const last = rows.at(-1);
    if (!last) throw new Error(`no row at offset ${DEEP} — is ROWS too small?`);
    const { keys } = build(probe);
    return encodeCursor(
      keys.map((_, index) => {
        const value = (last as Record<string, unknown>)[`__k${index}`];
        return value === null || value === undefined ? null : String(value);
      }),
    );
  };
  return {
    sorted: await take({ name: "cursor probe (sorted)", sort: NAME, deep: "offset" }),
    plain: await take({ name: "cursor probe (default)", deep: "offset" }),
  };
}

async function main() {
  const client = postgres(url!, {
    max: 1,
    idle_timeout: 5,
    onnotice: () => {},
    // What a data connection looks like in production: the workspace schema
    // alone, `public` deliberately off the path (routing.ts).
    connection: { search_path: SCHEMA },
  });
  const db = drizzle(client, { schema: dataSchema }) as Db;

  try {
    console.log(
      `\nBuilding ${ROWS.toLocaleString()} records in ${SCHEMA}.${tableNameForType(TYPE_ID)}…`,
    );
    await createSchema(client);
    await fill(client, TYPE_ID, FIELDS);
    await staticIndexes(client, TYPE_ID);
    await report_size(client, TYPE_ID, "  table + the three static indexes");

    const cursors = await cursorsForDeepPage(db);

    console.log("\n─── baseline: the indexes a type's table is created with ───");
    const before = await measureAll(client, db, cursors);

    console.log("\n─── adding the per-field indexes `indexesFor` asks for ───");
    await fieldIndexes(client);
    const after = await measureAll(client, db, cursors);

    await genericPlans(client, db, cursors);

    if (MEASURE_KEYS) await keyEncodingSizes(client);

    report(before, after);
  } finally {
    if (!KEEP) await client.unsafe(`DROP SCHEMA IF EXISTS "${SCHEMA}" CASCADE`).catch(() => {});
    await client.end();
  }
}

async function createSchema(client: Client): Promise<void> {
  await client.unsafe(`DROP SCHEMA IF EXISTS "${SCHEMA}" CASCADE`);
  await client.unsafe(`CREATE SCHEMA "${SCHEMA}"`);
}

/**
 * One type's table, filled with rows keyed the way the platform keys them.
 *
 * The table comes from `createTypeTableStatements`, so it carries what a real
 * one carries — including the generated `search` tsvector, which the old bench
 * did not have and which is a real part of what an insert pays for. Its three
 * indexes are created *after* the rows, as a bulk load should; they are the
 * baseline the per-field indexes are measured against.
 */
async function fill(client: Client, typeId: string, fields: FieldRow[]): Promise<void> {
  const [create] = createTypeTableStatements(SCHEMA, typeId);
  await client.unsafe(create!);
  const table = tableNameForType(typeId);
  const key = (field: FieldRow) => field.storageKey ?? field.id;
  const started = Date.now();
  await client.unsafe(
    `
    INSERT INTO "${SCHEMA}"."${table}" (id, workspace_id, app_id, data, updated_at)
    SELECT
      'ent_' || lpad(i::text, 20, '0'),
      $6, $7,
      jsonb_build_object(
        $1::text, 'Person ' || ((i::bigint * 7919) % $8::int),
        $2::text, 'user' || i || '@example.com',
        $3::text, (ARRAY['active','archived','draft','pending'])[1 + (i % 4)],
        $4::text, ((i::bigint * 31) % 10000)::text,
        $5::text, (ARRAY['Cambridge','Paris','Lisbon','Oslo','Tokyo','Nairobi'])[1 + (i % 6)]
      ),
      now() - (i || ' seconds')::interval
    FROM generate_series(1, $9::int) AS i
  `,
    [...fields.map(key), WORKSPACE, APP, ROWS, ROWS],
  );
  console.log(`  ${ROWS.toLocaleString()} rows in ${((Date.now() - started) / 1000).toFixed(1)}s`);
}

async function staticIndexes(client: Client, typeId: string): Promise<void> {
  const [, ...indexes] = createTypeTableStatements(SCHEMA, typeId);
  const started = Date.now();
  for (const statement of indexes) await client.unsafe(statement);
  await client.unsafe(`ANALYZE "${SCHEMA}"."${tableNameForType(typeId)}"`);
  console.log(`  three static indexes in ${((Date.now() - started) / 1000).toFixed(1)}s`);
}

/**
 * The per-field indexes, built the way `ensureFieldIndexes` builds them:
 * `CONCURRENTLY` (two table scans, which is what production pays for not
 * locking the table), then the `ANALYZE` without which an expression index is
 * invisible to the planner.
 */
async function fieldIndexes(client: Client): Promise<void> {
  await client.unsafe("CREATE EXTENSION IF NOT EXISTS pg_trgm").catch(() => {});
  const opclass = await trigramOpclass(client);
  if (!opclass)
    console.log("  (pg_trgm not installed — the ILIKE case stays on its baseline plan)");
  const table = tableNameForType(TYPE_ID);
  for (const field of FIELDS) {
    for (const index of indexesFor(field, opclass)) {
      const target = index.opclass
        ? `((${index.expression}) ${index.opclass})`
        : `((${index.expression}))`;
      const started = Date.now();
      await client.unsafe(
        `CREATE INDEX CONCURRENTLY IF NOT EXISTS "${index.name}" ON "${SCHEMA}"."${table}" ` +
          `${index.using ? `USING ${index.using} ` : ""}${target}`,
      );
      console.log(
        `  ${field.name.padEnd(7)} ${index.purpose.padEnd(5)} ${((Date.now() - started) / 1000)
          .toFixed(1)
          .padStart(5)}s  ${index.expression}`,
      );
    }
  }
  await client.unsafe(`ANALYZE "${SCHEMA}"."${table}"`);
  await report_size(client, TYPE_ID, "  table + static + per-field indexes");
}

async function report_size(client: Client, typeId: string, label: string): Promise<void> {
  const table = tableNameForType(typeId);
  const [row] = await client.unsafe<{ total: string; heap: string; indexes: string }[]>(
    `SELECT pg_size_pretty(pg_total_relation_size($1)) AS total,
            pg_size_pretty(pg_table_size($1)) AS heap,
            pg_size_pretty(pg_indexes_size($1)) AS indexes`,
    [`"${SCHEMA}"."${table}"`],
  );
  console.log(`${label}: ${row?.total} (heap ${row?.heap}, indexes ${row?.indexes})`);
}

/**
 * §4's claim, re-measured on the real table.
 *
 * §4 measured 500k × 5 fields at 144 MB keyed by field id against 74 MB keyed
 * by storage key. The table has changed since — it carries a generated tsvector
 * and an `i18n` column now — so the saving is worth re-reading rather than
 * assuming. Only sizes are compared; the same rows, the same everything else.
 */
async function keyEncodingSizes(client: Client): Promise<void> {
  console.log("\n─── §4: the same rows keyed by field id instead of storage key ───");
  const longKeyed = FIELDS.map((field) => ({ ...field, storageKey: null }));
  await fill(client, TYPE_ID_LONG_KEYS, longKeyed);
  await client.unsafe(`ANALYZE "${SCHEMA}"."${tableNameForType(TYPE_ID_LONG_KEYS)}"`);
  const size = async (typeId: string) => {
    const [row] = await client.unsafe<{ bytes: string }[]>(
      "SELECT pg_table_size($1)::text AS bytes",
      [`"${SCHEMA}"."${tableNameForType(typeId)}"`],
    );
    return Number(row?.bytes ?? 0);
  };
  const short = await size(TYPE_ID);
  const long = await size(TYPE_ID_LONG_KEYS);
  const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(0)} MB`;
  console.log(
    `  heap keyed by storage key ${mb(short)} · by field id ${mb(long)} · saving ${(
      (1 - short / long) * 100
    ).toFixed(0)}%`,
  );
}

/**
 * Do the indexes survive Postgres switching to a generic plan?
 *
 * Every expression here reaches `data` through a **parameter**: the route sends
 * `data->>$1` with the storage key bound, because that is what drizzle builds
 * from `sql\`data->>${key}\``. An expression index is on `data->>'a'` — a
 * literal. Matching the two requires the planner to know the parameter's value,
 * which it does in a *custom* plan and does not in a *generic* one, and Postgres
 * moves a prepared statement to a generic plan on its sixth execution if that
 * plan looks no more expensive.
 *
 * A list route is exactly the query that runs a sixth time. If the generic plan
 * dropped the index, every measurement above would describe only the first five
 * requests, and the sixth onwards would sequential-scan with nothing reporting
 * it — the same silent-fallback failure `valueExpr.ts` exists to prevent, from
 * a direction no amount of spelling the expressions identically can fix.
 *
 * `plan_cache_mode = force_generic_plan` asks for that plan directly rather
 * than executing something six times and hoping the planner switches.
 */
async function genericPlans(client: Client, db: Db, cursors: Cursors): Promise<void> {
  console.log("\n─── the same queries forced onto a generic plan ───");
  await client.unsafe("SET plan_cache_mode = force_generic_plan");
  try {
    let index = 0;
    for (const testCase of CASES) {
      if (testCase.count) continue;
      const query = pageQuery(
        db,
        testCase,
        testCase.deep === "cursor" || testCase.deep === "range"
          ? cursorFor(testCase, cursors)
          : undefined,
      );
      const { sql: text, params } = query.toSQL();
      // `PREPARE` server-side, then `EXPLAIN EXECUTE`. Sending the statement
      // through the driver with `prepare: true` is NOT enough and reports the
      // opposite of the truth: EXPLAIN plans its inner query with the supplied
      // parameter values whatever the cache mode says, so it always shows a
      // custom plan. `EXPLAIN EXECUTE` is the one form that shows what the
      // cached generic plan would do.
      const name = `bench_generic_${index++}`;
      // Literals, not bind parameters: an `EXECUTE` argument gives Postgres no
      // context to infer an outer parameter's type from, so binding them fails
      // with 42P18 before anything is planned. The statement being *prepared*
      // is still fully parameterized, which is the part that decides whether a
      // generic plan can use the indexes.
      const args = params
        .map((param) =>
          typeof param === "number" ? String(param) : `'${String(param).replace(/'/g, "''")}'`,
        )
        .join(", ");
      // The types have to be declared: `data->>$1` is ambiguous on its own
      // (`->>` takes a key or an array index), and `PREPARE` refuses rather
      // than guessing. Strings are text — including the cursor values, which
      // keyset.ts casts itself — and numbers arrive only as limit, offset and
      // numeric comparands.
      const types = params.map((param) => (typeof param === "number" ? "bigint" : "text"));
      await client.unsafe("DEALLOCATE ALL");
      await client.unsafe(`PREPARE ${name} (${types.join(", ")}) AS ${text}`);
      const rows = await client.unsafe<{ "QUERY PLAN": Record<string, unknown>[] }[]>(
        `EXPLAIN (ANALYZE, FORMAT JSON, BUFFERS) EXECUTE ${name}(${args})`,
      );
      const result = rows[0]?.["QUERY PLAN"]?.[0] as
        | { "Execution Time": number; Plan: Record<string, unknown> }
        | undefined;
      // A generic plan leaves the parameters unbound, so its conditions still
      // read `$1`; a custom plan has the value substituted. Reported per case
      // rather than assumed, because a silently ineffective mode would read as
      // "the indexes are fine".
      const generic = /\$\d/.test(JSON.stringify(result?.Plan ?? "")) ? "" : "  (NOT generic)";
      console.log(
        `  ${(result?.["Execution Time"] ?? 0).toFixed(1).padStart(9)} ms  ${summarise(
          result?.Plan ?? {},
        ).padEnd(28)} ${testCase.name}${generic}`,
      );
    }
  } finally {
    await client.unsafe("DEALLOCATE ALL").catch(() => {});
    await client.unsafe("RESET plan_cache_mode");
  }
}

interface Measurement {
  name: string;
  ms: number;
  plan: string;
}

async function measureAll(client: Client, db: Db, cursors: Cursors): Promise<Measurement[]> {
  const out: Measurement[] = [];
  for (const testCase of CASES) {
    const measured = testCase.count
      ? await measureCount(db, testCase)
      : await measurePage(client, db, testCase, cursorFor(testCase, cursors));
    out.push(measured);
    console.log(
      `  ${measured.ms.toFixed(1).padStart(9)} ms  ${measured.plan.padEnd(28)} ${testCase.name}`,
    );
  }
  return out;
}

/**
 * EXPLAIN (ANALYZE) on the SQL drizzle would have sent, parameters and all.
 *
 * `prepared` mirrors what the driver does: drizzle's postgres-js session sends
 * every query through `client.unsafe(text, params)`, and postgres.js `unsafe`
 * defaults to `prepare: false` — so production statements are NOT prepared, and
 * the measurements below are custom plans, as they are in the server. It is set
 * only by `genericPlans`, which needs a prepared statement for
 * `plan_cache_mode` to have anything to govern.
 */
async function measurePage(
  client: Client,
  db: Db,
  testCase: Case,
  cursor: string,
  prepared = false,
): Promise<Measurement> {
  const query = pageQuery(
    db,
    testCase,
    testCase.deep === "cursor" || testCase.deep === "range" ? cursor : undefined,
  );
  const { sql: text, params } = query.toSQL();
  const options = prepared ? { prepare: true } : undefined;
  // Warm once so the comparison is not a cold-cache artefact, then take the
  // best of RUNS — the floor is more stable than the mean on a shared box.
  await client.unsafe(text, params as never[], options);
  let best = Number.POSITIVE_INFINITY;
  let plan = "";
  for (let run = 0; run < RUNS; run++) {
    const rows = await client.unsafe<{ "QUERY PLAN": Record<string, unknown>[] }[]>(
      `EXPLAIN (ANALYZE, FORMAT JSON, BUFFERS) ${text}`,
      params as never[],
      options,
    );
    const result = rows[0]?.["QUERY PLAN"]?.[0] as
      | { "Execution Time": number; Plan: Record<string, unknown> }
      | undefined;
    if (!result) continue;
    if (result["Execution Time"] < best) {
      best = result["Execution Time"];
      plan = summarise(result.Plan);
    }
  }
  return { name: testCase.name, ms: best, plan };
}

/**
 * The count helpers, timed as calls rather than plans.
 *
 * `boundedCount` is what the list route actually runs, and it is a nested
 * `SELECT count(*) FROM (… LIMIT 10001)` — measuring it means calling it. The
 * cost is wall clock including the round trip, which is why these rows are
 * marked in the report rather than compared against EXPLAIN's execution times.
 */
async function measureCount(db: Db, testCase: Case): Promise<Measurement> {
  const { conditions } = build(testCase);
  const table = entryTableFor(TYPE_ID);
  const run = async () => {
    if (testCase.count === "bounded") return boundedCount(db, TYPE_ID, conditions);
    return db
      .select({ count: sql<number>`count(*)::int` })
      .from(table)
      .where(and(...conditions));
  };
  await run();
  let best = Number.POSITIVE_INFINITY;
  for (let attempt = 0; attempt < RUNS; attempt++) {
    const started = process.hrtime.bigint();
    await run();
    const elapsed = Number(process.hrtime.bigint() - started) / 1e6;
    if (elapsed < best) best = elapsed;
  }
  return { name: testCase.name, ms: best, plan: "(wall clock)" };
}

/** The deepest access method in the plan — what actually touched the table. */
function summarise(plan: Record<string, unknown>): string {
  const type = String(plan["Node Type"] ?? "");
  const children = (plan.Plans as Record<string, unknown>[] | undefined) ?? [];
  if (/Scan/.test(type)) {
    const index = plan["Index Name"];
    return index ? `${type} (${String(index).replace(/^ix_typ_0+/, "ix_…")})` : type;
  }
  for (const child of children) {
    const found = summarise(child);
    if (found) return found;
  }
  return type;
}

function report(before: Measurement[], after: Measurement[]): void {
  console.log(`\n─── result (${ROWS.toLocaleString()} rows, best of ${RUNS}) ───\n`);
  const pad = Math.max(...before.map((entry) => entry.name.length));
  console.log(`${"case".padEnd(pad)}  ${"before".padStart(11)}  ${"after".padStart(11)}  speed-up`);
  for (const [index, base] of before.entries()) {
    const now = after[index];
    if (!now) continue;
    const factor = now.ms > 0 ? base.ms / now.ms : 0;
    console.log(
      `${base.name.padEnd(pad)}  ${base.ms.toFixed(1).padStart(8)} ms  ${now.ms
        .toFixed(1)
        .padStart(8)} ms  ${factor >= 1.5 ? `${factor.toFixed(1)}×` : "—"}`,
    );
  }
  // A markdown table, because these numbers are meant to end up in
  // DESIGN-STORAGE.md rather than only in a terminal.
  console.log("\nfor the doc:\n");
  console.log("| case | before | after | plan after |");
  console.log("|---|---|---|---|");
  for (const [index, base] of before.entries()) {
    const now = after[index];
    if (!now) continue;
    console.log(
      `| ${base.name} | ${base.ms.toFixed(1)} ms | ${now.ms.toFixed(1)} ms | ${now.plan} |`,
    );
  }
  console.log("\nplans before:");
  for (const entry of before) console.log(`  ${entry.plan.padEnd(30)} ${entry.name}`);
}

await main();
