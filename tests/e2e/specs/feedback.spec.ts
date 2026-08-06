import { expect, test } from "@playwright/test";
import { freshApp, signUp } from "./helpers";

/**
 * B32 — telling the operators something, from inside the app and on the way out.
 *
 * The exit note is the interesting half. It is asked for at the one moment a
 * departing user will ever explain why, and the last moment they are still
 * around to ask — but it must never become a condition of leaving. Somebody who
 * has asked to delete their account gets to delete their account, whatever the
 * mail server thinks.
 */

test("feedback reaches the server, and is bounded per account", async () => {
  const { api } = await signUp();

  const sent = await api.post("/api/feedback", {
    data: { message: "The record table is excellent, the filter bar less so.", kind: "general" },
  });
  expect(sent.status(), await sent.text()).toBe(202);

  // Empty is refused rather than mailed as a blank line.
  const empty = await api.post("/api/feedback", { data: { message: "" } });
  expect(empty.ok()).toBeFalsy();

  // A signed-in account is not a reason to let one person bury the operators'
  // inbox: the allowance is generous, and it is real.
  let limited = false;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const response = await api.post("/api/feedback", { data: { message: `spam ${attempt}` } });
    if (response.status() === 429) {
      limited = true;
      break;
    }
  }
  expect(limited, "the per-account hourly ceiling applies").toBeTruthy();
});

test("feedback needs an account", async ({ request }) => {
  const anonymous = await request.post("http://localhost:3001/api/feedback", {
    data: { message: "hello from nobody" },
  });
  expect(anonymous.ok(), "an unauthenticated caller cannot mail the operators").toBeFalsy();
});

test("the widget sends what was typed, and says so", async ({ browser }) => {
  const { api, workspaceId, appId } = await freshApp();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}`);

  const sentBodies: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/api/feedback") && request.method() === "POST")
      sentBodies.push(request.postData() ?? "");
  });

  await page.getByTestId("feedback-open").click();
  await page.getByTestId("feedback-message").fill("The tour will not dismiss on mobile.");
  await page.getByTestId("feedback-send").click();
  await expect(page.getByText("that reached us")).toBeVisible();

  expect(sentBodies).toHaveLength(1);
  expect(sentBodies[0]).toContain("will not dismiss on mobile");
  // The page they were on rides along — "this screen is wrong" is only
  // actionable if you know which screen.
  expect(sentBodies[0]).toContain(appId);

  await context.close();
});

test("the exit note is optional, and never blocks the deletion", async ({ browser }) => {
  const { api } = await signUp();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto("/account");

  // Make the feedback call fail outright. The account must still go.
  await page.route("**/api/feedback", (route) => route.abort());
  page.on("dialog", (dialog) => void dialog.accept());

  await expect(page.getByTestId("exit-feedback")).toBeVisible();
  await page.getByTestId("exit-feedback").fill("Moving to a spreadsheet, sorry.");
  await page.getByTestId("delete-password").fill("a-strong-password-1");
  await page.getByRole("button", { name: /delete my account/i }).click();

  // The session is gone: the account was deleted despite the feedback failing.
  await expect
    .poll(async () => (await api.get("/api/me/prefs")).status(), { timeout: 20_000 })
    .toBeGreaterThanOrEqual(400);

  await context.close();
});
