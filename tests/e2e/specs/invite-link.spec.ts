import { expect, test } from "./fixtures";
import { API_BASE, createWorkspace, markEmailVerified, signUp } from "./helpers";

/**
 * The 2026-08-14 visitor sweep: an emailed invitation, opened by somebody who
 * is not signed in — which is what a new colleague's first click always is.
 *
 * It used to show the platform's ordinary sign-in card: no workspace name, no
 * role, no mention that an invitation existed at all. These assertions are
 * about the page saying what it is *before* asking for anything, and about
 * the refusals telling the holder what to do next.
 */

/** Invite an address that already has an account, and recover its token. */
async function invitation(role: "viewer" | "member" | "admin" = "member") {
  const { api: owner } = await signUp();
  const workspace = await createWorkspace(owner);
  const invitee = await signUp();
  // The in-app notice carrying the token goes only to a proved address.
  await markEmailVerified(invitee.email);

  const invited = await owner.post(`/api/workspaces/${workspace.id}/invitations`, {
    data: { email: invitee.email, role },
  });
  expect(invited.ok(), `invite failed: ${invited.status()} ${await invited.text()}`).toBeTruthy();

  const notifications = await invitee.api.get("/api/notifications");
  const rows = (await notifications.json()) as { kind: string; link: string | null }[];
  const link = rows.find((row) => row.kind === "invitation")?.link ?? "";
  const token = link.split("/invite/")[1] ?? "";
  expect(token, "no invitation token in the invitee's notifications").toBeTruthy();
  return { owner, workspace, invitee, token };
}

test("a signed-out invitee is told what they were invited to, then signs up and accepts", async ({
  browser,
}) => {
  const { workspace, token } = await invitation("admin");

  // A browser with no session at all — the state an emailed link arrives in.
  const stranger = await browser.newContext();
  const page = await stranger.newPage();
  await page.goto(`/invite/${token}`);

  // What it is, before anything is asked for.
  await expect(page.getByRole("heading", { name: `Join ${workspace.name}` })).toBeVisible();
  await expect(page.getByTestId("invite-card")).toContainText("admin");
  await expect(page.getByTestId("invite-needs-account")).toBeVisible();
  // And no Accept button yet: there is nobody to accept as.
  await expect(page.getByRole("button", { name: "Accept invitation" })).toHaveCount(0);

  // The account it needs, made on this page rather than somewhere else.
  const stamp = Date.now();
  await page.getByPlaceholder(/name/i).first().fill("Newcomer");
  await page.getByPlaceholder(/email/i).fill(`newcomer-${stamp}@example.com`);
  await page.getByPlaceholder(/password/i).fill("a-strong-password-1");
  await page.getByTestId("terms-checkbox").check();
  await page.getByRole("button", { name: /create account/i }).click();

  // Same page, invitation still on it, now with something to press.
  await expect(page.getByRole("heading", { name: `Join ${workspace.name}` })).toBeVisible({
    timeout: 15_000,
  });
  await page.getByRole("button", { name: "Accept invitation" }).click();

  // Landing on the workspace is the proof: the route is member-only.
  await expect(page.getByRole("heading", { name: new RegExp(workspace.name, "i") })).toBeVisible({
    timeout: 15_000,
  });
  await stranger.close();
});

test("a spent invitation says so, and a guessed one says nothing", async ({ browser }) => {
  const { invitee, workspace, token } = await invitation();

  // Accepted already — the advice is "sign in", not "ask for another".
  const accepted = await invitee.api.post(`/api/invitations/${token}/accept`, { data: {} });
  expect(accepted.ok(), await accepted.text()).toBeTruthy();

  const stranger = await browser.newContext();
  const page = await stranger.newPage();
  await page.goto(`/invite/${token}`);
  await expect(page.getByTestId("invite-problem")).toContainText("already been used");
  // The workspace it belonged to is not named to whoever holds a spent link.
  await expect(page.getByText(workspace.name)).toHaveCount(0);

  // A token that was never real: one wording, no detail, nothing learned.
  await page.goto("/invite/not-a-real-token");
  await expect(page.getByTestId("invite-problem")).toContainText("not valid");
  await stranger.close();
});

test("the public reader answers the invitee and refuses a guess", async ({ request }) => {
  const { workspace, token } = await invitation("viewer");

  // No session, no cookies: the token is the grant, exactly like a share.
  const open = await request.get(`${API_BASE}/api/public/invitation/${token}`);
  expect(open.ok(), await open.text()).toBeTruthy();
  expect(await open.json()).toEqual({ workspaceName: workspace.name, role: "viewer" });

  const guessed = await request.get(`${API_BASE}/api/public/invitation/inv_not_a_real_token`);
  expect(guessed.status()).toBe(404);
  expect(await guessed.text()).not.toContain(workspace.name);
});
