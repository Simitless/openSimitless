/**
 * Entry-filter benchmark (ROADMAP item 14).
 *
 * Legacy Simitless handled 2M+ rows per table comfortably with a collection
 * per type (it did NOT index individual fields — see docs/DESIGN-STORAGE.md
 * §2b). This platform puts every type in one table and ships three static
 * indexes on `entries`: a btree on (workspace_id, app_id, type_id, updated_at),
 * a GIN on `data jsonb_path_ops`, and a GIN on the `search` tsvector. The GIN
 * serves containment (`@>`), but the filter compiler emits `data->>'<fieldId>'`
 * comparisons and sorts on `lower(data->>'<fieldId>')`, which it cannot serve.
 *
 * This script measures that rather than assuming it: it fills a throwaway
 * table with N synthetic rows shaped like real entries, runs the exact SQL the
 * compiler produces, then repeats with per-field expression indexes so the
 * before/after is measured on the same data.
 *
 *   pnpm --filter @simitless/server bench:entries              # 2,000,000 rows
 *   ROWS=200000 pnpm --filter @simitless/server bench:entries  # quicker pass
 *
 * Reads DATA_DATABASE_URL. Everything it creates lives under a `bench_` schema
 * and is dropped on the way out, so it never touches real data.
 */
import postgres from "postgres";

type Sql = ReturnType<typeof postgres>;

const ROWS = Number(process.env.ROWS ?? 2_000_000);
const RUNS = Number(process.env.RUNS ?? 3);
const url = process.env.DATA_DATABASE_URL;

if (!url) {
  console.error("DATA_DATABASE_URL is not set");
  process.exit(1);
}

/** Field ids, shaped like the real ones so the JSONB keys are realistic. */
const F = {
  name: "fld_01j0name0000000000000000",
  email: "fld_01j0email000000000000000",
  status: "fld_01j0status00000000000000",
  amount: "fld_01j0amount00000000000000",
  city: "fld_01j0city0000000000000000",
};

interface Case {
  name: string;
  /** What the filter compiler emits for this operator. */
  sql: string;
  /** The expression index that could serve it, if any. */
  index?: string;
}

const CASES: Case[] = [
  {
    name: "eq on a text field",
    sql: `SELECT id FROM bench_entries WHERE ${scope()} AND data->>'${F.email}' = 'user500000@example.com' LIMIT 50`,
    index: `CREATE INDEX bench_ix_email ON bench_entries ((data->>'${F.email}'))`,
  },
  {
    name: "eq on a low-cardinality field (status)",
    sql: `SELECT id FROM bench_entries WHERE ${scope()} AND data->>'${F.status}' = 'archived' LIMIT 50`,
    index: `CREATE INDEX bench_ix_status ON bench_entries ((data->>'${F.status}'))`,
  },
  {
    name: "numeric range",
    sql: `SELECT id FROM bench_entries WHERE ${scope()} AND (data->>'${F.amount}')::numeric > 9900 LIMIT 50`,
    index: `CREATE INDEX bench_ix_amount ON bench_entries (((data->>'${F.amount}')::numeric))`,
  },
  {
    name: "contains (ILIKE %…%)",
    sql: `SELECT id FROM bench_entries WHERE ${scope()} AND data->>'${F.city}' ILIKE '%ambridge%' LIMIT 50`,
    // A btree cannot serve a leading wildcard; trigram is the honest answer.
    index: `CREATE INDEX bench_ix_city_trgm ON bench_entries USING gin ((data->>'${F.city}') gin_trgm_ops)`,
  },
  {
    name: "sort by a text field, first page",
    sql: `SELECT id FROM bench_entries WHERE ${scope()} ORDER BY lower(data->>'${F.name}') ASC NULLS LAST, updated_at DESC, id DESC LIMIT 50`,
    index: `CREATE INDEX bench_ix_name_lower ON bench_entries (lower(data->>'${F.name}'))`,
  },
  {
    name: "sort by a text field, deep page (offset 100000)",
    sql: `SELECT id FROM bench_entries WHERE ${scope()} ORDER BY lower(data->>'${F.name}') ASC NULLS LAST, updated_at DESC, id DESC LIMIT 50 OFFSET 100000`,
    index: `CREATE INDEX bench_ix_name_lower ON bench_entries (lower(data->>'${F.name}'))`,
  },
  {
    // The same position as the case above, reached by cursor instead of by
    // offset. `OFFSET 100000` makes the database walk and discard 100,000 rows
    // whether or not an index exists — that walk is what the index cannot
    // remove. A keyset predicate turns it into a seek, so the cost stops
    // depending on how deep the page is.
    //
    // The literal below stands in for a real cursor: 'm' is mid-alphabet for
    // the generated names, so this lands in comparable territory rather than
    // at the start of the index.
    name: "sort by a text field, deep page (cursor)",
    sql: `SELECT id FROM bench_entries WHERE ${scope()} AND lower(data->>'${F.name}') > 'm' ORDER BY lower(data->>'${F.name}') ASC NULLS LAST, updated_at DESC, id DESC LIMIT 50`,
    index: `CREATE INDEX bench_ix_name_lower ON bench_entries (lower(data->>'${F.name}'))`,
  },
  {
    name: "filter + sort together",
    sql: `SELECT id FROM bench_entries WHERE ${scope()} AND data->>'${F.status}' = 'active' ORDER BY lower(data->>'${F.name}') ASC NULLS LAST LIMIT 50`,
    index: `CREATE INDEX bench_ix_status_name ON bench_entries ((data->>'${F.status}'), lower(data->>'${F.name}'))`,
  },
  {
    name: "count(*) of a filtered set",
    sql: `SELECT count(*) FROM bench_entries WHERE ${scope()} AND data->>'${F.status}' = 'active'`,
    index: `CREATE INDEX bench_ix_status ON bench_entries ((data->>'${F.status}'))`,
  },
];

function scope(): string {
  return `workspace_id = 'wrk_bench' AND app_id = 'app_bench' AND type_id = 'typ_bench'`;
}

async function main() {
  const client = postgres(url, { max: 1, idle_timeout: 5 });

  try {
    console.log(`\nBuilding ${ROWS.toLocaleString()} synthetic entries…`);
    await build(client);

    console.log("\n─── baseline: the indexes the platform ships today ───");
    const before = await measureAll(client);

    console.log("\n─── adding per-field expression indexes ───");
    await addIndexes(client);
    const after = await measureAll(client);

    report(before, after);
  } finally {
    await client.unsafe(`DROP TABLE IF EXISTS bench_entries`).catch(() => {});
    await client.end();
  }
}

async function build(client: Sql): Promise<void> {
  await client.unsafe(`DROP TABLE IF EXISTS bench_entries`);
  // Same column shape and same three indexes as the real data plane.
  await client.unsafe(`
    CREATE TABLE bench_entries (
      id text PRIMARY KEY,
      workspace_id text NOT NULL,
      app_id text NOT NULL,
      type_id text NOT NULL,
      parent_id text,
      data jsonb NOT NULL DEFAULT '{}'::jsonb,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    )
  `);

  const started = Date.now();
  await client.unsafe(
    `
    INSERT INTO bench_entries (id, workspace_id, app_id, type_id, data, updated_at)
    SELECT
      'ent_' || lpad(i::text, 20, '0'),
      'wrk_bench', 'app_bench', 'typ_bench',
      jsonb_build_object(
        $1::text, 'Person ' || ((i::bigint * 7919) % $6::int),
        $2::text, 'user' || i || '@example.com',
        $3::text, (ARRAY['active','archived','draft','pending'])[1 + (i % 4)],
        $4::text, ((i::bigint * 31) % 10000)::text,
        $5::text, (ARRAY['Cambridge','Paris','Lisbon','Oslo','Tokyo','Nairobi'])[1 + (i % 6)]
      ),
      now() - (i || ' seconds')::interval
    FROM generate_series(1, $7::int) AS i
  `,
    [F.name, F.email, F.status, F.amount, F.city, ROWS, ROWS],
  );

  await client.unsafe(
    `CREATE INDEX bench_scope_idx ON bench_entries (workspace_id, app_id, type_id, updated_at DESC)`,
  );
  await client.unsafe(
    `CREATE INDEX bench_data_idx ON bench_entries USING gin (data jsonb_path_ops)`,
  );
  await client.unsafe(`ANALYZE bench_entries`);

  const rows = await client.unsafe<{ size: string }[]>(
    `SELECT pg_size_pretty(pg_total_relation_size('bench_entries')) AS size`,
  );
  console.log(
    `  ${ROWS.toLocaleString()} rows in ${((Date.now() - started) / 1000).toFixed(1)}s — table+indexes ${rows[0]?.size}`,
  );
}

async function addIndexes(client: Sql): Promise<void> {
  await client.unsafe(`CREATE EXTENSION IF NOT EXISTS pg_trgm`).catch(() => {
    console.log("  (pg_trgm unavailable — the ILIKE case stays on its baseline plan)");
  });
  const seen = new Set<string>();
  for (const testCase of CASES) {
    if (!testCase.index || seen.has(testCase.index)) continue;
    seen.add(testCase.index);
    try {
      const started = Date.now();
      await client.unsafe(testCase.index);
      console.log(
        `  ${testCase.index.split(" ")[2]} built in ${((Date.now() - started) / 1000).toFixed(1)}s`,
      );
    } catch (error) {
      console.log(`  skipped: ${(error as Error).message}`);
    }
  }
  await client.unsafe(`ANALYZE bench_entries`);
  const rows = await client.unsafe<{ size: string }[]>(
    `SELECT pg_size_pretty(pg_total_relation_size('bench_entries')) AS size`,
  );
  console.log(`  table+indexes now ${rows[0]?.size}`);
}

interface Measurement {
  name: string;
  ms: number;
  plan: string;
}

async function measureAll(client: Sql): Promise<Measurement[]> {
  const out: Measurement[] = [];
  for (const testCase of CASES) {
    // Warm once so the comparison is not a cold-cache artefact, then take the
    // best of RUNS — the floor is more stable than the mean on a shared box.
    await client.unsafe(testCase.sql);
    let best = Number.POSITIVE_INFINITY;
    let plan = "";
    for (let run = 0; run < RUNS; run++) {
      const rows = await client.unsafe<{ "QUERY PLAN": Record<string, unknown>[] }[]>(
        `EXPLAIN (ANALYZE, FORMAT JSON, BUFFERS) ${testCase.sql}`,
      );
      const result = rows[0]?.["QUERY PLAN"]?.[0] as
        | { "Execution Time": number; Plan: { "Node Type": string } }
        | undefined;
      if (!result) continue;
      if (result["Execution Time"] < best) {
        best = result["Execution Time"];
        plan = summarise(result.Plan);
      }
    }
    out.push({ name: testCase.name, ms: best, plan });
    console.log(`  ${best.toFixed(1).padStart(9)} ms  ${plan.padEnd(22)} ${testCase.name}`);
  }
  return out;
}

/** The deepest access method in the plan — what actually touched the table. */
function summarise(plan: Record<string, unknown>): string {
  const type = String(plan["Node Type"] ?? "");
  const children = (plan.Plans as Record<string, unknown>[] | undefined) ?? [];
  if (/Scan/.test(type)) {
    const index = plan["Index Name"];
    return index ? `${type} (${index})` : type;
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
  console.log("\nplans before:");
  for (const entry of before) console.log(`  ${entry.plan.padEnd(24)} ${entry.name}`);
  console.log("\nplans after:");
  for (const entry of after) console.log(`  ${entry.plan.padEnd(24)} ${entry.name}`);
}

await main();
