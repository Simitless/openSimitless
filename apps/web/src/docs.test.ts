import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { GRAPH_TYPES } from "@simitless/widgets/client";
import { describe, expect, it } from "vitest";
import { clientRegistry } from "./plugins";
import "./widgetsPlugin";

/**
 * The docs count things, and the counts go stale silently.
 *
 * Nothing breaks when a plugin is added and README still says 53 — the
 * sentence just becomes untrue, and stays untrue, because no reader has the
 * registry in front of them to check it against. A sweep on 2026-08-16 found
 * five such numbers wrong across seven files, including one file contradicting
 * itself about the very list it documents (279 formula functions in the
 * opening line, 286 further down).
 *
 * This is what `config.test.ts` does for `.env.example`: prose that documents
 * the code, checked against the code rather than against memory. Ground truth
 * is the registry, never a second constant — a number that had to be updated
 * in two places would drift in exactly the way this exists to stop.
 *
 * **Only current-state docs are scanned.** `PARITY-AUDIT.md` is dated and
 * marked superseded, `DESIGN-*.md` quote measurements taken during an
 * analysis, and `DECISIONS.md` records what each piece of work decided *when
 * it shipped* — "correcting" those numbers would falsify history rather than
 * fix a fact. `ROADMAP.md` is unscanned for the same reason: its rows say
 * what a milestone set out to do, not what is true now.
 *
 * The second suite below checks the docs' *links* rather than their numbers,
 * after the ROADMAP/DECISIONS split (2026-08-23) found a row that had
 * promised a "section below" for months with no such section anywhere in the
 * file, and a cross-doc anchor pointing at a heading that had moved.
 *
 * The third checks the **proofs**. FEATURES.md's contract is "what exists, and
 * what proves it", and its right-hand column names a spec for almost every
 * row — 269 citations across the current docs. A citation naming a file that
 * has since been renamed is a claim with nothing behind it, and it reads
 * exactly like a claim with everything behind it. Two rows were already stale
 * when this was written, both naming `email.test.ts` — a file that had become
 * `email.sendMail.test.ts` beside an `emailTemplates.test.ts` covering the
 * half those rows actually describe. Two rather than one is the point: a sweep
 * by hand deduplicates by name and reports the first, which is how the second
 * survives.
 */

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..", "..", "..");
const read = (relative: string) => readFileSync(join(repo, relative), "utf8");

/** Docs that describe the platform as it is now, and so must be current. */
const CURRENT_DOCS = [
  "README.md",
  "CLAUDE.md",
  "docs/FEATURES.md",
  "docs/ARCHITECTURE.md",
  "docs/PUBLISHING.md",
  "docs/FORMULA-FUNCTIONS.md",
  "docs/POSITION.md",
];

/**
 * Capabilities are counted from the catalogue's source text rather than
 * imported: `apps/web` deliberately does not depend on `@simitless/core` (it
 * mirrors the few types it needs), and a test is not a reason to add a
 * dependency the app does not have.
 */
function capabilityCount(): number {
  return [...read("packages/core/src/capabilities.ts").matchAll(/key: "[a-zA-Z.]+"/g)].length;
}

function pluginCount(): number {
  return readdirSync(join(repo, "plugins"), { withFileTypes: true }).filter((entry) =>
    entry.isDirectory(),
  ).length;
}

/**
 * The formula catalogue is the one list long enough that nobody recounts it;
 * both numbers in FORMULA-FUNCTIONS.md were meant to be this one, and they
 * disagreed. Read from the catalogue's own literal rather than imported,
 * because `catalogNames()` is not part of the plugin's public exports and a
 * test is not a reason to widen them. That the catalogue equals the
 * *registered* function set is already guarded, by `catalog.test.ts`.
 */
function formulaFunctionCount(): number {
  const source = read("plugins/field-calculation/src/catalog.ts");
  return [...source.matchAll(/names: \[(.*?)\]/gs)].flatMap((match) => [
    ...(match[1] ?? "").matchAll(/"[a-zA-Z0-9_]+"/g),
  ]).length;
}

describe("the numbers in the docs match the source", () => {
  // `(?<![A-Za-z0-9])` keeps "M56 capabilities" — a milestone reference — from
  // reading as a count of fifty-six.
  const truth = [
    { label: "plugins", pattern: /(?<![A-Za-z0-9])(\d+) plugins/g, actual: pluginCount() },
    {
      label: "view kinds",
      pattern: /(?<![A-Za-z0-9])(\d+) view kinds/g,
      actual: clientRegistry.listViews().length,
    },
    {
      label: "field kinds",
      pattern: /(?<![A-Za-z0-9])(\d+)(?:-kind| field kinds)/g,
      actual: clientRegistry.listFieldTypes().length,
    },
    {
      label: "graph types",
      pattern: /(?<![A-Za-z0-9])(\d+) graph types/g,
      actual: GRAPH_TYPES.length,
    },
    {
      label: "capabilities",
      pattern: /(?<![A-Za-z0-9])(\d+) capabilities/g,
      actual: capabilityCount(),
    },
    {
      label: "formula functions",
      pattern: /(?<![A-Za-z0-9])(\d+) functions/g,
      actual: formulaFunctionCount(),
    },
  ];

  for (const doc of CURRENT_DOCS) {
    it(`${doc} counts things correctly`, () => {
      const text = read(doc);
      const wrong: string[] = [];
      for (const { label, pattern, actual } of truth) {
        for (const match of text.matchAll(pattern)) {
          const claimed = Number(match[1]);
          if (claimed !== actual) wrong.push(`${label}: says ${claimed}, source has ${actual}`);
        }
      }
      expect(wrong, `${doc} is out of date`).toEqual([]);
    });
  }
});

/**
 * A row that says "section below" must have one. The Component-audit backlog
 * row promised a section for months while the prose it meant sat unheaded
 * inside a different one — findable only by scrolling, which is the same as
 * not findable. The row's own `#` column names the heading it means.
 */
describe("ROADMAP rows point at sections that exist", () => {
  it("every 'section below' has a section below", () => {
    const text = read("docs/ROADMAP.md");
    const headings = [...text.matchAll(/^## (.+)$/gm)].map((m) => m[1] ?? "");
    const missing: string[] = [];
    for (const line of text.split("\n")) {
      if (!line.startsWith("| ") || !line.includes("section below")) continue;
      const id = (line.split("|")[1] ?? "").trim();
      if (!headings.some((h) => h.startsWith(id))) missing.push(id);
    }
    expect(missing, "roadmap rows promising a section that is not there").toEqual([]);
  });
});

/**
 * One number, one decision record.
 *
 * Code comments and docs cite records by number ("since B63", "B35 P2"), so
 * a number that heads two records makes every one of those citations mean
 * two things, and nothing about the citation says so. It has happened three
 * times. Two records shipped as B63 on the same morning (2026-08-23, found
 * three months later). Two were called B124 on 2026-11-26, when one was
 * claimed while the other sat in an open draft. B130 was claimed twice the
 * next day, and that was caught only because somebody read the other claim.
 * CLAUDE.md says how a number is taken; this is the part a machine can check,
 * once the two pull requests meet on `main`.
 *
 * What counts as a clash:
 * - A phase is part of its record. `B6`, `B6 P2` and `B6 P3` are one record
 *   written up three times, and share the number on purpose; each phase is
 *   unique in its own right.
 * - A heading that names two numbers (`B59 / B60`) holds both.
 * - Milestones (`M56`) are numbered the same way and checked the same way.
 * - A half number (`B63.5`) is a number of its own: the way to give one of
 *   two clashing records a new number without moving it.
 */
describe("every decision record has a number of its own", () => {
  it("no number heads two records", () => {
    const seen = new Map<string, string[]>();
    for (const line of read("docs/DECISIONS.md").split("\n")) {
      const heading = /^## ((?:[BM]\d+(?:\.\d+)?)(?: \/ [BM]\d+(?:\.\d+)?)*)( P\d+)? /.exec(line);
      if (!heading) continue;
      for (const number of (heading[1] ?? "").split(" / ")) {
        const key = `${number}${heading[2] ?? ""}`;
        seen.set(key, [...(seen.get(key) ?? []), line.slice(3, 80)]);
      }
    }
    const shared = [...seen].filter(([, headings]) => headings.length > 1);
    // A parser that stopped matching would pass the check above by finding
    // nothing at all; the file holds well over a hundred numbers.
    expect(seen.size).toBeGreaterThan(100);
    expect(shared, "decision numbers held by more than one record").toEqual([]);
  });
});

/**
 * Relative links between docs, checked. Anchors are checked too: the M45
 * cross-reference in INTEGRATIONS.md pointed into ROADMAP.md and kept
 * pointing there after the section moved to DECISIONS.md, which a
 * file-exists check alone would have called fine.
 */
/**
 * Every file in the repository, for resolving a citation against.
 *
 * A citation is a hint rather than a path — FEATURES.md says
 * `field-enrichment/index.test.ts` where the file is
 * `plugins/field-enrichment/src/index.test.ts`, and writing the full path in
 * a table column nobody would read is the wrong trade. So the basename has to
 * match and every other segment has to appear somewhere in the real path,
 * which is strict enough to catch a rename and loose enough to let the column
 * stay readable. `legacy/` is skipped: it is an archive of another codebase
 * and its test files are not this project's proofs.
 */
function repoFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (["node_modules", "dist", ".git", "legacy", "test-results"].includes(name)) continue;
    const path = join(dir, name);
    let entry: ReturnType<typeof statSync>;
    try {
      entry = statSync(path);
    } catch {
      continue; // a broken symlink, which the legacy archive has several of
    }
    if (entry.isDirectory()) repoFiles(path, out);
    else out.push(path);
  }
  return out;
}

describe("the docs prove things with files that exist", () => {
  const files = repoFiles(repo);
  const cited = (text: string) =>
    new Set([...text.matchAll(/[`\s([]([\w./-]+\.(?:spec|test)\.ts)[`\s),]/g)].map((m) => m[1]!));

  for (const doc of CURRENT_DOCS) {
    it(`${doc} cites specs that exist`, () => {
      const missing = [...cited(read(doc))].filter((name) => {
        const segments = name.split("/");
        const base = segments.pop();
        return !files.some(
          (path) => path.endsWith(`/${base}`) && segments.every((seg) => path.includes(`${seg}/`)),
        );
      });
      expect(missing, `${doc} names proofs that are not there`).toEqual([]);
    });
  }
});

describe("the docs link to things that exist", () => {
  const slug = (heading: string) =>
    heading
      .toLowerCase()
      .replace(/[^\w\s-]/g, "")
      .trim()
      .replace(/\s/g, "-");

  const docs = readdirSync(join(repo, "docs")).filter((name) => name.endsWith(".md"));

  for (const doc of docs) {
    it(`docs/${doc} links resolve`, () => {
      const text = read(join("docs", doc));
      const broken: string[] = [];
      for (const match of text.matchAll(/\]\(([^)\s]+\.md)(#[^)\s]*)?\)/g)) {
        const target = join(repo, "docs", match[1] ?? "");
        let body: string;
        try {
          body = readFileSync(target, "utf8");
        } catch {
          broken.push(`${match[1]} — no such file`);
          continue;
        }
        const anchor = match[2]?.slice(1);
        if (!anchor) continue;
        const slugs = [...body.matchAll(/^#{1,6} (.+)$/gm)].map((m) => slug(m[1] ?? ""));
        if (!slugs.includes(anchor)) broken.push(`${match[1]}#${anchor} — no such heading`);
      }
      expect(broken, `docs/${doc} has dead links`).toEqual([]);
    });
  }
});
