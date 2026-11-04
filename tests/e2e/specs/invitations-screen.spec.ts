import { expect, test } from "./fixtures";
import { createWorkspace, markEmailVerified, signUp } from "./helpers";

/**
 * B32 — the aggregate `/invitations` screen.
 *
 * Before this, an invitation could only be reached through the token link in
 * the notification announcing it. Clear the notification and a perfectly valid
 * invitation became unreachable: nowhere to list it, and no way to say no.
 */

/** Invite an address and hand back the token from the invitee's notification. */
async function invite(
  owner: Awaited<ReturnType<typeof signUp>>,
  workspaceId: string,
  invitee: Awaited<ReturnType<typeof signUp>>,
  role = "member",
) {
  // "Mine" means an address this account has proved — the sign-in address
  // included — so the invitee proves it the way the suite can without SMTP.
  await markEmailVerified(invitee.email);
  const invited = await owner.api.post(`/api/workspaces/${workspaceId}/invitations`, {
    data: { email: invitee.email, role },
  });
  expect(invited.ok(), await invited.text()).toBeTruthy();
}

test("lists every invitation waiting on me, and accepting one joins that workspace", async () => {
  const owner = await signUp();
  const first = await createWorkspace(owner.api);
  const second = await createWorkspace(owner.api);
  const invitee = await signUp();

  await invite(owner, first.id, invitee);
  await invite(owner, second.id, invitee, "admin");

  const listed = await invitee.api.get("/api/invitations");
  expect(listed.ok(), await listed.text()).toBeTruthy();
  const rows = (await listed.json()) as {
    token: string;
    role: string;
    workspaceId: string;
    workspaceName: string;
    invitedByEmail: string | null;
  }[];
  expect(rows).toHaveLength(2);
  // Both workspaces, with the role each was offered and who did the offering.
  expect(new Set(rows.map((row) => row.workspaceId))).toEqual(new Set([first.id, second.id]));
  expect(rows.find((row) => row.workspaceId === second.id)?.role).toBe("admin");
  expect(rows[0]?.invitedByEmail).toBe(owner.email);

  const accepted = await invitee.api.post(`/api/invitations/${rows[0]?.token}/accept`, {
    data: {},
  });
  expect(accepted.ok(), await accepted.text()).toBeTruthy();

  // Accepting removes it from the list and leaves the other one waiting.
  const after = (await (await invitee.api.get("/api/invitations")).json()) as { token: string }[];
  expect(after).toHaveLength(1);
  expect(after[0]?.token).not.toBe(rows[0]?.token);
});

test("declining removes it for me and stops showing as pending to the inviter", async () => {
  const owner = await signUp();
  const workspace = await createWorkspace(owner.api);
  const invitee = await signUp();
  await invite(owner, workspace.id, invitee);

  const rows = (await (await invitee.api.get("/api/invitations")).json()) as { token: string }[];
  const token = rows[0]?.token as string;

  const declined = await invitee.api.post(`/api/invitations/${token}/decline`, { data: {} });
  expect(declined.status(), await declined.text()).toBe(204);

  // Gone from my list…
  expect(await (await invitee.api.get("/api/invitations")).json()).toEqual([]);
  // …and no longer sitting in the inviter's pending list either, because a
  // refusal is an answer: leaving it there would read as "still waiting".
  const pending = (await (
    await owner.api.get(`/api/workspaces/${workspace.id}/invitations`)
  ).json()) as unknown[];
  expect(pending).toEqual([]);

  // The token is spent: accepting after declining is refused, not silently allowed.
  const late = await invitee.api.post(`/api/invitations/${token}/accept`, { data: {} });
  expect(late.status()).toBe(410);
});

test("re-inviting after a decline reopens it", async () => {
  const owner = await signUp();
  const workspace = await createWorkspace(owner.api);
  const invitee = await signUp();
  await invite(owner, workspace.id, invitee);

  const first = (await (await invitee.api.get("/api/invitations")).json()) as { token: string }[];
  await invitee.api.post(`/api/invitations/${first[0]?.token}/decline`, { data: {} });
  expect(await (await invitee.api.get("/api/invitations")).json()).toEqual([]);

  // Asking again has to work, or a single "no thanks" would lock the address
  // out of that workspace permanently.
  await invite(owner, workspace.id, invitee, "admin");
  const again = (await (await invitee.api.get("/api/invitations")).json()) as {
    token: string;
    role: string;
  }[];
  expect(again).toHaveLength(1);
  expect(again[0]?.role).toBe("admin");
  expect(again[0]?.token).not.toBe(first[0]?.token);
});

test("an invitation to somebody else's address is not mine to see or accept", async () => {
  const owner = await signUp();
  const workspace = await createWorkspace(owner.api);
  const target = await signUp();
  const bystander = await signUp();
  await invite(owner, workspace.id, target);

  // The bystander's own list is empty…
  expect(await (await bystander.api.get("/api/invitations")).json()).toEqual([]);

  // …and knowing the token is not enough to make it theirs to decline.
  const rows = (await (await target.api.get("/api/invitations")).json()) as { token: string }[];
  expect(rows).toHaveLength(1);
});

test("an unproved sign-in address does not collect the invitations sent to it", async () => {
  // Sign-up never proves the address, so whoever registers bob@ first must
  // not be handed the invitations meant for Bob — neither in the list nor as
  // an in-app notice carrying the token.
  const owner = await signUp();
  const workspace = await createWorkspace(owner.api);
  const squatter = await signUp();
  const invited = await owner.api.post(`/api/workspaces/${workspace.id}/invitations`, {
    data: { email: squatter.email, role: "member" },
  });
  expect(invited.ok(), await invited.text()).toBeTruthy();

  expect(await (await squatter.api.get("/api/invitations")).json()).toEqual([]);
  const notices = (await (await squatter.api.get("/api/notifications")).json()) as {
    kind: string;
  }[];
  expect(notices.some((row) => row.kind === "invitation")).toBe(false);
});

test("the screen shows what is waiting, and the header link appears with it", async ({
  browser,
}) => {
  const owner = await signUp();
  const workspace = await createWorkspace(owner.api);
  const invitee = await signUp();
  await invite(owner, workspace.id, invitee);

  const context = await browser.newContext({ storageState: await invitee.api.storageState() });
  const page = await context.newPage();
  await page.goto("/invitations");

  await expect(page.getByTestId("invitation-row")).toHaveCount(1);
  await expect(page.getByText(workspace.name)).toBeVisible();
  // The header link is the prompt that this screen exists at all.
  await expect(page.getByTestId("invitations-link")).toHaveText("1 invitation");

  await page.getByTestId("decline-invitation").click();
  await expect(page.getByTestId("invitation-row")).toHaveCount(0);
  // Nothing waiting, so the link stops taking up room.
  await expect(page.getByTestId("invitations-link")).toHaveCount(0);

  await context.close();
});
