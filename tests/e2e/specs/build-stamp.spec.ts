import { expect, test } from "./fixtures";
import { signUp } from "./helpers";

/**
 * The deployment's "Last update" line (#525). Which date and which version it
 * names is modules/version.ts's, pinned by its unit test; what only a browser
 * shows is that the line reaches the two places it is drawn, in the reader's
 * language, from what /api/health says.
 *
 * The suite's server is stamped with nothing, so this is the open build's
 * line: the server's start time and its package version.
 */
test("the public footer and the account page say when the deployment was last updated", async ({
  browser,
  request,
}) => {
  const health = await request.get("/api/health");
  expect(health.ok()).toBeTruthy();
  const stamp = (await health.json()) as { version: string; builtAt: string; sha: string | null };
  expect(Number.isNaN(Date.parse(stamp.builtAt))).toBe(false);

  const { api } = await signUp();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();

  await page.goto("/templates");
  const footer = page.getByTestId("build-stamp");
  await expect(footer).toHaveText(new RegExp(`^Last update .+ · v${stamp.version}`));
  await expect(footer).toHaveAttribute("title", /^Deployed /);

  await page.goto("/account");
  await expect(page.getByTestId("build-stamp")).toHaveText(/^Last update /);

  // In French, the words and the date are French.
  await page.evaluate(() => localStorage.setItem("simitless.lang", "fr"));
  await page.reload();
  await expect(page.getByTestId("build-stamp")).toHaveText(
    /^Dernière mise à jour le \d{1,2} [a-zéû]+ \d{4}/,
  );

  await context.close();
});
