import { expect, test } from "@playwright/test";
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
