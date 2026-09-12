import { expect, test } from "./fixtures";
import { API_BASE } from "./helpers";

/**
 * The security page is reachable, and says the true things.
 *
 * POSITION.md §3.5: the posture is a real differentiator that no prospect can
 * currently discover. A page nobody can reach would be the same failure this
 * platform keeps finding in its own features — built, correct, and unreachable
 * — so this walks in from the landing page rather than opening the URL
 * directly, and checks the crawler surface too, because a marketing page that
 * search engines and link previews cannot see is half-built.
 */

test("a visitor can reach the security page from the landing page", async ({ page }) => {
  await page.goto("/welcome");
  await page.getByRole("link", { name: "Security", exact: true }).click();
  await expect(page).toHaveURL(/\/security$/);

  // The claim the page exists to make, and the one a competitor's pricing
  // table implicitly denies.
  await expect(page.getByRole("heading", { name: "Security", level: 1 })).toBeVisible();
  await expect(page.getByText(/no SSO surcharge/i)).toBeVisible();
  await expect(page.getByRole("heading", { name: /Passkeys/i })).toBeVisible();

  // And the limits. A security page that only lists strengths teaches a
  // careful reader to discount all of it, so the absence of this section is a
  // regression worth failing on.
  await expect(page.getByRole("heading", { name: /What we do not claim/i })).toBeVisible();
  await expect(page.getByText(/No SOC 2 report/i)).toBeVisible();
  // B75 — the accessibility line is a *limit*, and the limit is the point:
  // "passes every rule a machine can check" is worth saying only next to
  // "which is about a third of what matters".
  await expect(page.getByText(/not an audited conformance claim/i)).toBeVisible();
  // B70's limit arrived with no assertion of its own, which this file exists
  // to prevent: every other line here is guarded, and an unguarded one is the
  // next to go quiet.
  await expect(page.getByText(/trusted inside its workspace/i)).toBeVisible();
});

test("crawlers and link previews can see it", async ({ request }) => {
  const sitemap = await request.get(`${API_BASE}/sitemap.xml`);
  expect(sitemap.ok()).toBeTruthy();
  expect(await sitemap.text(), "an unlisted page is one search engines never fetch").toContain(
    "/security",
  );

  // B25: bots do not run JavaScript, so the server renders the card.
  const card = await request.get(`${API_BASE}/security`, {
    headers: { "User-Agent": "Slackbot-LinkExpanding 1.0" },
  });
  expect(card.ok()).toBeTruthy();
  const html = await card.text();
  expect(html).toContain("Security — Simitless");
  expect(html.toLowerCase()).toContain("passkeys");
});

/**
 * The other two pages POSITION.md asked for, held to the same bar.
 *
 * Both make claims a prospect is meant to act on, so both are checked for the
 * part that is easy to drop later: the section that says where we are weak.
 * A page that quietly loses its limits over a few edits becomes the marketing
 * it was written not to be.
 */
test("the sovereignty page is reachable and names its seams", async ({ page }) => {
  await page.goto("/welcome");
  await page.getByRole("link", { name: "Your data", exact: true }).click();
  await expect(page).toHaveURL(/\/your-data$/);

  await expect(page.getByRole("heading", { name: "Your data", level: 1 })).toBeVisible();
  await expect(page.getByText(/own Postgres/i).first()).toBeVisible();
  // B72 — the claim, and immediately below it the one host that contradicts it.
  // A page that keeps the boast and loses the exception is the failure worth
  // catching: the exception is what makes the boast checkable.
  await expect(page.getByText(/No analytics, no font CDN, no avatar service/i)).toBeVisible();

  // The honesty half: leaving is possible, not automated.
  await expect(page.getByRole("heading", { name: /Where the seams are/i })).toBeVisible();
  await expect(page.getByText(/not automated end to end/i)).toBeVisible();
  await expect(page.getByText(/tiles come from OpenStreetMap/i)).toBeVisible();
});

test("the comparison page keeps the rows we lose", async ({ page }) => {
  await page.goto("/how-to-compare");
  await expect(page.getByRole("heading", { name: "How to compare", level: 1 })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /single sign-on on the price list/i }),
  ).toBeVisible();

  // The concessions. A comparison that wins every row is one nobody believes,
  // so their absence is the regression worth failing on.
  await expect(page.getByText(/this is the row where the established tools win/i)).toBeVisible();
  // B77 shipped capture, so the concession moved rather than disappearing:
  // what is still true is that an *edit* needs a connection. A row that stops
  // conceding anything is the regression, not a row whose concession changed.
  await expect(
    page.getByText(/Editing an existing record still needs a connection/i),
  ).toBeVisible();

  // And the claim that is *not* a concession, because the product earns it:
  // the screens are laid out for a phone and `mobile-fit.spec.ts` guards it.
  // An earlier draft of this page conceded mobile wholesale, which was unfair
  // to work that shipped and tested.
  await expect(page.getByText(/390px phone/i)).toBeVisible();
});

test("both are crawlable", async ({ request }) => {
  const sitemap = await (await request.get(`${API_BASE}/sitemap.xml`)).text();
  expect(sitemap).toContain("/your-data");
  expect(sitemap).toContain("/how-to-compare");

  for (const [path, marker] of [
    ["/your-data", "Your data — Simitless"],
    ["/how-to-compare", "How to compare — Simitless"],
  ]) {
    const card = await request.get(`${API_BASE}${path}`, {
      headers: { "User-Agent": "Slackbot-LinkExpanding 1.0" },
    });
    expect(card.ok(), `${path} should render a card for bots`).toBeTruthy();
    expect(await card.text()).toContain(marker);
  }
});
