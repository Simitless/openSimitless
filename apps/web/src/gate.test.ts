import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The unit step of the gate, held to the one thing about it that a new
 * package can get wrong without anybody noticing.
 *
 * Every package's unit tests run with `--testTimeout=30000`. The test
 * runner's own default is five seconds, and on the machine this gate runs on
 * that is not a hang detector: the first `pnpm test` after it has been idle
 * starts twenty-five runners on four cores with a cold file cache, and
 * whichever test does something for the first time just then can take a
 * hundred times as long as it does alone. A 28 ms test took 5.9 s. Three
 * different tests timed out that way in a week, each in code the change at
 * hand had not touched, each passing when run again — which is the worst
 * kind of failure for a gate, because it teaches the reader to run it again.
 *
 * A limit exists to catch a test that hangs. Thirty seconds still does.
 *
 * In each package's own command, and not passed down from the root, because
 * two packages run their suite three times over in different time zones and
 * an argument appended to the command would reach only the last of the
 * three. Which is also why this test exists: a rule that lives in
 * twenty-five places is a rule the twenty-sixth can lack.
 */

const root = join(import.meta.dirname, "../../..");
const LIMIT = "--testTimeout=30000";

/** Every workspace package's directory, with its `test` command if it has one. */
function testCommands(): { name: string; command: string }[] {
  const found: { name: string; command: string }[] = [];
  for (const group of ["apps", "packages", "plugins"]) {
    for (const entry of readdirSync(join(root, group), { withFileTypes: true })) {
      const manifest = join(root, group, entry.name, "package.json");
      if (!entry.isDirectory() || !existsSync(manifest)) continue;
      const scripts = (
        JSON.parse(readFileSync(manifest, "utf8")) as { scripts?: { test?: string } }
      ).scripts;
      if (scripts?.test) found.push({ name: `${group}/${entry.name}`, command: scripts.test });
    }
  }
  return found;
}

describe("the unit step of the gate", () => {
  const commands = testCommands();

  it("finds the packages at all", () => {
    // A walk that found nothing would pass everything below.
    expect(commands.length).toBeGreaterThan(20);
    expect(commands.map((each) => each.name)).toContain("apps/server");
    expect(commands.map((each) => each.name)).toContain("apps/web");
  });

  it("runs every package's tests with the same limit, every time it runs them", () => {
    const without = commands.flatMap(({ name, command }) => {
      // Each run in the command, since some run the suite more than once.
      const runs = command.split("&&").map((part) => part.trim());
      const lacking = runs.filter((run) => /\bvitest\b/.test(run) && !run.includes(LIMIT));
      return lacking.map((run) => `${name}: ${run}`);
    });
    expect(without, `these run without ${LIMIT}`).toEqual([]);
  });

  it("names one runner, so that the rule above is the whole rule", () => {
    // A package that tested with something else would have a limit of its
    // own that this file knows nothing about.
    const other = commands.filter(({ command }) => !/\bvitest\b/.test(command));
    expect(other.map((each) => `${each.name}: ${each.command}`)).toEqual([]);
  });
});
