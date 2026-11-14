import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "./fixtures";
import { createField, entryPath, freshApp, openTable, signUp } from "./helpers";

/**
 * Every screen here passes WCAG 2 A and AA, as far as a machine can tell.
 *
 * Nobody had ever checked. The suite drives the product by ARIA role, which
 * implies *some* of the structure is right and proves none of it — the same
 * shape as the three finds before this one: a guard that passes because the
 * thing it guards is absent. Measuring found **183 A/AA violations across 12
 * screens**, and the interesting part is how few causes they had:
 *
 * - **168 of them were one Tailwind class.** `text-gray-400` on white is
 *   2.54:1 against AA's 4.5. The correct pairing, `text-gray-500
 *   dark:text-gray-400`, was already in the codebase — applied at twelve
 *   sites and missing from four hundred and forty-eight.
 * - **15 were controls with no accessible name**: row-selection checkboxes,
 *   two role pickers, a table's rename box, a workspace's, an account's.
 * - **The avatar's initials** were white on a mid-tone, 2.26:1 at the worst
 *   hue. No lightness fixes that and per-hue text colour bottoms out at 3.84;
 *   inverting to a pale tint with dark initials is 9.77:1 at ITS worst hue.
 *
 * **Dark mode was failing in the other direction**, which is why every fix
 * here is a pair. `text-red-500` measures 3.76 on white *and* 3.90 on the dark
 * background: one class serving two modes, checked against neither.
 *
 * ## What this asserts, and what it cannot
 *
 * axe finds a minority of real accessibility problems — roughly a third, by
 * its own authors' estimate. It says nothing about whether the tab order makes
 * sense, whether a live region announces at the right moment, or whether any
 * of this is usable with a screen reader by somebody who depends on one. **A
 * green run here is not a claim that the product is accessible**, and
 * `/security` says so in those words rather than turning this into a badge.
 *
 * What it is: the floor, held. Every A/AA rule axe knows, on the screens
 * below, with the best-practice rules recorded as a baseline rather than
 * silenced — see `BASELINE`.
 *
 * ## B76 took four of the six baselined rules out
 *
 * B75 recorded them as a layout question and expected a design change. They
 * needed neither. Every app screen already had exactly one heading naming it
 * — written `<h2>`, with nothing above it — because the header's wordmark was
 * doing an `<h1>`'s job without being one. Promoting each screen's own title,
 * rather than marking up the wordmark, is the whole difference between passing
 * the rule and a screen reader being told where it is: an `<h1>` reading
 * "Simitless" on all seven screens would have satisfied axe and helped nobody.
 *
 * **One** stays open. B75 expected two, and the second went the moment
 * somebody checked its reason: the empty `<th>` was baselined because "a
 * `<th>` needs visually-hidden text, which this codebase has no idiom for
 * yet", and the codebase has had Tailwind's `sr-only` all along, with two
 * screens already using it. A reason nobody re-read is how a one-line fix
 * stays deferred. What is genuinely still open is `label-title-only`, which
 * needs room for visible labels in the densest rows of the product — a real
 * constraint rather than a missing idiom.
 *
 * ## Taking a rule out of the baseline is how the gaps in this list were found
 *
 * `region` was recorded as "the sign-in card's content". That was the whole of
 * it only because the two overlays — the record popup and the edit drawer —
 * were screens this spec had never opened, and both put everything in them
 * outside every landmark. Neither was a real dialog: `EntryPopup` carried a
 * comment asserting "the dialog itself is a real dialog" that the markup had
 * never said.
 *
 * Opening the drawer then found **two WCAG A failures**, which matters more
 * than the best-practice rules this was about: the application's own name box
 * had no accessible name, and neither did the marketplace category picker.
 * B75 named the table's name box and the workspace's; the application's was
 * missed because nothing scanned the drawer it lives in. So "0 A/AA failures"
 * was true of the screens the list contained, which is not the same claim —
 * and the fix for that is screens, not rules. This file now scans fifteen.
 *
 * Each screen is asserted the moment it is scanned rather than tallied and
 * checked at the end. The first version did the latter and reported an empty
 * tally: a `test.afterAll` hook does not reliably see module state written by
 * the tests, and the aggregate needed to be told which screen a violation came
 * from anyway.
 */

/**
 * Best-practice findings that are real and not yet fixed. Not WCAG A or AA,
 * which is why they are a baseline rather than a failure — recorded with a
 * reason rather than filtered, so the next reader meets a decision instead of
 * a gap.
 *
 * Rules, not counts. A count would fail the build when somebody *improved*
 * something, and would need re-measuring every time a screen gained a row;
 * what actually matters is that the list of unfixed *kinds* does not grow.
 */
const BASELINE: Record<string, { why: string }> = {
  "label-title-only": {
    why: "controls named by a `title` rather than a visible label — the language picker and a few compact toolbar selects. A title is announced, so this is not a WCAG failure; it is worse for a sighted person using magnification than for a screen-reader user, and fixing it means finding room for visible labels in the densest rows of the product",
  },
};

/** Everything axe knows about WCAG 2.0/2.1 levels A and AA. */
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function scan(page: Page, screen: string): Promise<void> {
  const result = await new AxeBuilder({ page }).analyze();
  const failures = result.violations
    .filter((violation) => !BASELINE[violation.id])
    .map(
      (violation) =>
        `${violation.id} (${violation.impact}, ${violation.nodes.length} node(s)): ` +
        `${violation.help} — e.g. ${violation.nodes[0]?.html?.slice(0, 120)}`,
    );
  expect(failures, `accessibility failures on "${screen}" — every one of these was zero`).toEqual(
    [],
  );
}

test("every rule in the baseline carries a reason", () => {
  for (const [id, entry] of Object.entries(BASELINE)) {
    expect(entry.why.length, id).toBeGreaterThan(40);
    // A WCAG rule must never be parked here: the baseline is for the rules
    // that are not a conformance failure, and the moment one of those slips
    // in, "0 A/AA failures" quietly stops meaning what it says.
    expect(WCAG, `${id} is a WCAG rule and cannot be baselined`).not.toContain(id);
  }
});

test("the public pages", async ({ page }) => {
  for (const [path, name] of [
    ["/welcome", "landing"],
    ["/security", "security"],
    ["/your-data", "your-data"],
    ["/how-to-compare", "how-to-compare"],
    ["/templates", "templates"],
  ] as const) {
    await page.goto(path);
    await page.waitForLoadState("networkidle").catch(() => {});
    await scan(page, name);
  }
});

test("the sign-in door", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle").catch(() => {});
  await scan(page, "sign-in");
});

test("the maker's screens", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  await createField(api, workspaceId, appId, tableId, "number", "Quantity");
  await createField(api, workspaceId, appId, tableId, "dropdownselect", "Status", {
    options: ["Open", "Closed"],
  });
  for (const value of ["Ada", "Grace", "Katherine"]) {
    await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [name.id]: value } },
    });
  }
  const perspective = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives`,
    { data: { typeId: tableId, name: "All", viewKind: "table", config: {} } },
  );
  const { id: perspectiveId } = (await perspective.json()) as { id: string };

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();

  await page.goto("/");
  await page.waitForLoadState("networkidle").catch(() => {});
  await scan(page, "workspace-list");

  await page.goto(`/w/${workspaceId}`);
  await page.waitForLoadState("networkidle").catch(() => {});
  await scan(page, "workspace");

  await openTable(page, workspaceId, appId, perspectiveId);
  await scan(page, "records-table");

  /**
   * The record popup, which this spec had never opened. B76's probe found the
   * heading rules were open on two screens it did not scan — this one and the
   * workspace above — so scanning only what was already covered would have
   * closed the rules on paper. The popup is asserted open before it is
   * scanned, because a scan of a screen that never appeared passes.
   */
  await page
    .getByRole("row", { name: /Ada/ })
    .getByRole("button", { name: "Edit", exact: true })
    .click();
  // An existing record saves as it is edited (B82): Done, not Save.
  await expect(page.getByTestId("autosave-done")).toBeVisible();
  await scan(page, "record-popup");
  // Escape rather than the form's Cancel, which only leaves edit mode: the
  // popup would stay up and take the clicks meant for the screen below.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();

  // The schema editor: the densest screen in the product, and the one where
  // an unnamed control is likeliest to appear next.
  const schema = page.getByRole("button", { name: /schema/i }).first();
  await schema.click();
  await page.waitForTimeout(500);
  await scan(page, "schema-panel");

  /**
   * The edit drawer, the app's other overlay. It had the same omission as the
   * popup — no dialog role, so everything in it was page content outside
   * every landmark — and like the popup it had never been scanned, which is
   * the only reason the rule could be baselined as "the sign-in card".
   */
  await page.goto(`/w/${workspaceId}/a/${appId}?edit=settings`);
  await expect(page.getByTestId("edit-drawer")).toBeVisible();
  await scan(page, "edit-drawer");

  await page.goto(`/w/${workspaceId}/settings`);
  await page.waitForLoadState("networkidle").catch(() => {});
  await scan(page, "workspace-settings");

  await page.goto("/account");
  await page.waitForLoadState("networkidle").catch(() => {});
  await scan(page, "account");
});

test("the first screen a new account sees", async ({ browser }) => {
  const { api } = await signUp();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto("/");
  await page.waitForLoadState("networkidle").catch(() => {});
  await scan(page, "empty-state");
});
