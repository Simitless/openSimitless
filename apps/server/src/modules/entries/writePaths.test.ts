import { readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { globSync } from "node:fs";

/**
 * Every path that writes a record applies the same guards — checked, not
 * remembered.
 *
 * `constraints.ts` makes this argument for cross-field rules and enforces it
 * with the compiler: `validateEntryData` takes the rules as a *required*
 * argument, so every caller is asked. The other four guards are ordinary
 * function calls, and an ordinary function call is something a new write path
 * can simply not make.
 *
 * That is not hypothetical. The workflow engine bypassed the entry quota until
 * somebody noticed ("tolerable when one run made one row, not now that a series
 * action makes 120"); the same omission was still sitting in the **portal**
 * create path — the one an app with open sign-up exposes to strangers — and in
 * the **connector sync**, where a source that grew overnight arrives as
 * thousands of rows with nobody watching. One instance of a class had been
 * fixed and its siblings had not, which is exactly the shape a checklist in
 * somebody's head produces.
 *
 * So the audit is a test. A new write path either applies the guards or names
 * itself below with a reason, and "I forgot" stops being one of the outcomes.
 */

const here = dirname(fileURLToPath(import.meta.url));
const serverSrc = join(here, "..", "..");

/** What a record write has to go through, and the calls that prove it did. */
const GUARDS = {
  constraints: ["validateEntryData"],
  aggregates: ["aggregateRuleErrors"],
  periodLock: ["periodLockErrors"],
  quota: ["entryQuotaError"],
  /**
   * The plugins' `normalize` — where rich text is sanitised. The bulk paths
   * cannot use `prepareEntryData` (its create hooks would invent values an
   * import must carry as they were), so they prove it with the per-value
   * half instead. Added after the v1 importer was found inserting rich text
   * with no sanitising at all: a stored XSS that no guard in this file asked
   * about, because none of them was about the values' content.
   */
  normalize: ["prepareEntryData", "normalizeImportedData", "normalizeStoredRow"],
} as const;

const applies = (guard: Guard, source: string) =>
  GUARDS[guard].some((call) => source.includes(call));

type Guard = keyof typeof GUARDS;

/**
 * Paths that write records without all four, each for a stated reason.
 *
 * A reason is required, and it is the point of the file: an exemption that
 * cannot be written down in one sentence is usually a bug. Adding an entry
 * here is a deliberate act with a reviewer attached, which is what makes the
 * absence of one meaningful.
 */
const EXEMPT: Record<string, { missing: Guard[]; because: string }> = {
  "modules/entries/enrich.ts": {
    missing: ["constraints", "aggregates", "periodLock", "quota", "normalize"],
    because:
      "writes only its own enrichment field, as a provenance envelope, with a surgical jsonb_set — it stores no user value, creates no row, and is triggered by a write that already passed every guard",
  },
  "routes/backups.ts": {
    missing: ["constraints", "aggregates", "periodLock"],
    because:
      "restore-as-a-new-app replays rows this platform already accepted, into a new app with no period closed and no aggregate posted; it does count against the quota, which is the guard that still means something",
  },
  "routes/legacyImport.ts": {
    missing: ["constraints", "aggregates", "periodLock"],
    because:
      "a v1 import builds the tables and their rules in the same request, so there is no prior rule for the rows to satisfy; the quota still binds",
  },
  "modules/sampleRecords.ts": {
    missing: ["constraints", "aggregates", "periodLock", "quota"],
    because:
      "a template's example records go into the app made by the same request, where there is no prior rule for them to satisfy; the quota is checked by the import route, before it makes the app",
  },
  "modules/entries/recalculate.ts": {
    missing: ["constraints", "aggregates", "periodLock"],
    because:
      "works out a record's computed fields again and stores nothing anybody typed, as recompute.ts does; what people entered has passed every guard already",
  },
  "routes/types.ts": {
    missing: ["constraints", "aggregates", "periodLock", "quota", "normalize"],
    because:
      "field-kind conversion rewrites existing values in place — no row is created, and the conversion matrix is what decides whether a value survives — through the target kind's normalize, which `convertValue` applies to every survivor itself",
  },
  "routes/configHistory.ts": {
    missing: ["constraints", "aggregates", "periodLock", "quota", "normalize"],
    because: "writes configuration history, never a record's data",
  },
};

/** A file that inserts into or updates an entry table. */
const WRITES = /\.insert\(table|\.insert\(entryTable|\.update\(table|\.update\(entryTable/;
/**
 * ...and specifically one that *creates* rows.
 *
 * Only a create can cross the entry quota, so asking an update-only path for
 * it would be a false positive — and a test that cries wolf gets an exemption
 * written for it, which is how the exemption list stops meaning anything.
 * `collab.ts` is the case: cell edits and votes, never a new record.
 */
const CREATES = /\.insert\(table|\.insert\(entryTable/;

/**
 * The file with its imports removed.
 *
 * Checked because the first version of this test did not: deleting the quota
 * call from `portal.ts` while leaving its `import` line still passed, since
 * the name was in the file. A guard test that a stale import satisfies is a
 * guard test that proves nothing — the same silent-pass this file exists to
 * stop, one level up.
 */
function withoutImports(source: string): string {
  return source
    .split("\n")
    .filter((line) => !/^\s*import\s|^\s*\}\s*from\s|^\s*[A-Za-z_{},*\s]+\}\s*from\s/.test(line))
    .join("\n");
}

function writePaths(): { path: string; source: string }[] {
  const files = globSync("**/*.ts", { cwd: serverSrc })
    .filter((name) => !name.endsWith(".test.ts"))
    .map((name) => join(serverSrc, name));
  const found: { path: string; source: string }[] = [];
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    if (!source.includes("entryTableFor") || !WRITES.test(source)) continue;
    found.push({
      path: relative(serverSrc, file).replaceAll("\\", "/"),
      source: withoutImports(source),
    });
  }
  return found;
}

describe("every write path applies the guards", () => {
  const paths = writePaths();

  it("finds the write paths at all", () => {
    // If this drops to a handful the search stopped working and every
    // assertion below became vacuous — the failure mode a source-level test
    // has to guard against in itself.
    expect(paths.length).toBeGreaterThanOrEqual(10);
    expect(paths.map((p) => p.path)).toContain("routes/entries.ts");
  });

  for (const { path, source } of paths) {
    it(`${path} guards its writes`, () => {
      const exemption = EXEMPT[path];
      const required = (Object.keys(GUARDS) as Guard[]).filter(
        (guard) => guard !== "quota" || CREATES.test(source),
      );
      const missing = required.filter((guard) => !applies(guard, source));
      const unexplained = missing.filter((guard) => !exemption?.missing.includes(guard));
      expect(
        unexplained,
        `${path} writes records without ${unexplained.join(", ")}. Apply the guard, or add it to EXEMPT with the reason.`,
      ).toEqual([]);
    });
  }

  it("keeps no exemption for a path that no longer needs one", () => {
    // A stale exemption is worse than none: it reads as a considered decision
    // and silently excuses the next omission in that file.
    const stale = Object.entries(EXEMPT).filter(([path, { missing }]) => {
      const found = paths.find((candidate) => candidate.path === path);
      if (!found) return true;
      return missing.some((guard) => applies(guard, found.source));
    });
    expect(stale.map(([path]) => path)).toEqual([]);
  });
});
