import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "./fixtures";

/**
 * Rules the suite keeps about itself (specs/fixtures.ts).
 *
 * Not about the product. They are here because each was broken without
 * anybody noticing, and what broke was the suite's ability to say something
 * true: a failure illustrated with a different test's page, and two specs
 * whose browser was never asked whether it had complained.
 */
const here = dirname(fileURLToPath(import.meta.url));

test.describe("what a test leaves open", () => {
  // In order and in one worker: the second is about what the first left.
  test.describe.configure({ mode: "serial" });

  test("a test may forget to close a window it opened", async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto("about:blank");
    expect(browser.contexts().length).toBeGreaterThan(0);
    // No `context.close()`: thirty-three spec files were found doing this, and
    // a test that fails half-way does it whether it meant to or not.
  });

  test("and the next test starts with none open", async ({ browser }) => {
    // The browser is shared by every test this worker runs. A window left
    // open goes on polling, stays on the realtime socket, and is the page a
    // later failure gets illustrated with.
    expect(browser.contexts()).toHaveLength(0);
  });
});

test("every spec takes its test from the suite's fixtures", () => {
  // `test` from "@playwright/test" works, and quietly skips everything
  // fixtures.ts adds: the check on what the browser complained about, the
  // build-mode default, and the closing of what a test leaves open.
  const bypassing = readdirSync(here)
    .filter((name) => name.endsWith(".spec.ts"))
    .filter((name) =>
      /import\s*\{[^}]*\btest\b[^}]*\}\s*from\s*"@playwright\/test"/.test(
        readFileSync(join(here, name), "utf8"),
      ),
    );
  expect(bypassing).toEqual([]);
});
