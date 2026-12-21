import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Deleting a record must take what hangs off it: its thread, and the links its
 * body made.
 *
 * A source-level check, for the same reason `purge.test.ts` is one — the bug it
 * guards against is invisible at run time. Comments and links are only ever
 * read *through* a record, so a row left behind by a delete is not wrong on any
 * screen; it is simply there, in a table nobody looks at, holding somebody's
 * words about data that was deleted. No API response can be asserted against
 * it, and the only moment it could have been caught is here.
 */
const here = dirname(fileURLToPath(import.meta.url));
const source = (path: string) => readFileSync(join(here, path), "utf8");

/**
 * Every entry-delete path: the single record (with its cascade), the bulk,
 * and a portal user's erasure when the maker chose deletion (B155).
 */
const deletePaths = {
  "routes/entries.ts": source("../routes/entries.ts"),
  "routes/collab.ts": source("../routes/collab.ts"),
  "routes/portal.ts": source("../routes/portal.ts"),
};

describe("a deleted record takes its metadata with it", () => {
  for (const [name, code] of Object.entries(deletePaths)) {
    it(`${name} forgets the comments of records it deletes`, () => {
      expect(code).toMatch(/forgetComments\(\s*db,\s*workspaceId,\s*goneIds\s*\)/);
    });

    it(`${name} forgets the links of records it deletes`, () => {
      expect(code).toMatch(/forgetEntryLinks\(\s*db,\s*workspaceId,\s*goneIds\s*\)/);
    });
  }

  it("collects every deleted id, not just the one that was asked for", () => {
    // The single-record route cascades into child records, and their threads
    // are as orphaned as the parent's. `goneIds` is the list the cascade
    // actually removed rather than the id in the URL — which is why both
    // assertions above name it.
    expect(deletePaths["routes/entries.ts"]).toContain("goneIds.push(row.id)");
  });
});
