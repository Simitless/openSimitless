import { readdirSync, readFileSync } from "node:fs";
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
 * analysis, and `ROADMAP.md` records what each milestone shipped *when* —
 * "correcting" those numbers would falsify history rather than fix a fact.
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
