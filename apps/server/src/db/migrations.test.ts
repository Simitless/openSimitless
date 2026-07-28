import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { dataMigrationFiles } from "./provision";

const dataDir = path.join(fileURLToPath(new URL("./migrations", import.meta.url)), "data");

/**
 * A workspace's schema is built by replaying the data migrations into it
 * (db/provision.ts). That only works while every migration is
 * **schema-relative** — nothing may name a schema, because the one it should
 * land in is whatever `search_path` says at the time.
 *
 * This is not a hypothetical. `0028_typeids.sql` converted every uuid column
 * to text by looping over `information_schema.columns WHERE table_schema =
 * 'public'`, and in a workspace schema that loop matched nothing: the
 * migration reported success and left every id column as uuid, so the first
 * write failed with "invalid input syntax for type uuid". A grep for `public.`
 * did not find it, because the reference was a bare string literal.
 */
describe("data migrations stay schema-relative", () => {
  it("never names a schema", async () => {
    const offenders: string[] = [];
    for (const file of await dataMigrationFiles()) {
      const body = await readFile(path.join(dataDir, file), "utf8");
      for (const [index, line] of body.split("\n").entries()) {
        // Both spellings that bit us: a qualified `public.thing`, and `public`
        // as a value handed to a catalog lookup. `current_schema()` is the
        // schema-relative form and is what replacements should use.
        if (/\bpublic\s*\.|['"]public['"]/.test(line)) {
          offenders.push(`${file}:${index + 1}: ${line.trim()}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("creates no extensions or schemas of its own", async () => {
    // Both are database-wide rather than schema-local, so a per-workspace
    // replay would either fail on the second workspace or leak outside its
    // schema. Extensions belong in the database bootstrap, not here.
    const offenders: string[] = [];
    for (const file of await dataMigrationFiles()) {
      const body = await readFile(path.join(dataDir, file), "utf8");
      if (/CREATE\s+(EXTENSION|SCHEMA)/i.test(body)) offenders.push(file);
    }
    expect(offenders).toEqual([]);
  });
});
