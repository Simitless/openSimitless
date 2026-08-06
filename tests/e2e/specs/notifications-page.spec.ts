import { expect, test } from "@playwright/test";
import { addMember, createWorkspace, signUp } from "./helpers";

/**
 * B32 — the full notifications page, and replying to a person.
 *
 * The bell is for glancing: a handful of recent lines, no history, and no way
 * to answer somebody who has clearly written *to* you. Everything older than
 * the bell's window had nowhere to live.
 *
 * Replies exist only where there is somebody on the other end. A quota alert
 * or a failed workflow has no author, and `fromUserId` being null is what says
 * so — which is why the reply box is absent rather than special-cased.
 */

type Row = {
  id: string;
  kind: string;
  title: string;
  body: string;
  readAt: string | null;
  fromUserId: string | null;
  fromName: string | null;
  replyToId: string | null;
};

const listOf = async (who: Awaited<ReturnType<typeof signUp>>, query = "") =>
  (await (await who.api.get(`/api/notifications${query}`)).json()) as Row[];

test("a notification from a person can be answered, and the answer arrives", async () => {
  const owner = await signUp();
  const workspace = await createWorkspace(owner.api);
  // Joining raises an "X joined your workspace" notification for the owner,
  // from the joiner — a person, so it is repliable.
  const member = await addMember(owner.api, workspace.id, "member");

  const ownerInbox = await listOf(owner);
  const joined = ownerInbox.find((row) => row.kind === "invitation-accepted");
  expect(joined, "the owner was told somebody joined").toBeTruthy();
  expect(joined?.fromUserId, "and it says who").toBeTruthy();
  expect(joined?.fromName || member.email).toBeTruthy();

  const replied = await owner.api.post(`/api/notifications/${joined?.id}/reply`, {
    data: { body: "Welcome aboard — start with the Widgets table." },
  });
  expect(replied.status(), await replied.text()).toBe(201);

  const memberInbox = await listOf(member);
  const answer = memberInbox.find((row) => row.kind === "reply");
  expect(answer?.body).toContain("Welcome aboard");
  // Threaded onto what it answers, and attributed to its author.
  expect(answer?.replyToId).toBe(joined?.id);
  expect(answer?.fromUserId).toBeTruthy();
});

test("a notification in somebody else's inbox is not mine to answer", async () => {
  const owner = await signUp();
  const workspace = await createWorkspace(owner.api);
  const member = await addMember(owner.api, workspace.id, "member");

  // The reply target is read from the stored row, scoped to the caller — so
  // knowing an id is not enough to write to whoever sent it. Without this, any
  // notification id would be a channel to its author.
  const ownerInbox = await listOf(owner);
  const target = ownerInbox[0];
  expect(target).toBeTruthy();
  const stolen = await member.api.post(`/api/notifications/${target?.id}/reply`, {
    data: { body: "not mine to answer" },
  });
  expect(stolen.status(), "another account's notification is not mine to reply to").toBe(404);

  // Nothing reached anybody: the attempt did not create a notification.
  expect((await listOf(owner)).filter((row) => row.kind === "reply")).toHaveLength(0);
});

test("two replies the same day both arrive", async () => {
  const owner = await signUp();
  const workspace = await createWorkspace(owner.api);
  const member = await addMember(owner.api, workspace.id, "member");

  const joined = (await listOf(owner)).find((row) => row.kind === "invitation-accepted");
  for (const body of ["first thought", "second thought"]) {
    const sent = await owner.api.post(`/api/notifications/${joined?.id}/reply`, { data: { body } });
    expect(sent.status(), await sent.text()).toBe(201);
  }

  // The same-day dedup exists to stop a chatty workflow repeating itself. A
  // person writing twice is not that, and losing the second message silently
  // would be the worst possible failure for a reply.
  const replies = (await listOf(member)).filter((row) => row.kind === "reply");
  expect(replies).toHaveLength(2);
  expect(replies.map((row) => row.body).sort()).toEqual(["first thought", "second thought"]);
});

test("unread filtering and mark-all, over the full history", async () => {
  const owner = await signUp();
  const workspace = await createWorkspace(owner.api);
  await addMember(owner.api, workspace.id, "member");

  const all = await listOf(owner);
  expect(all.length).toBeGreaterThan(0);
  const unread = await listOf(owner, "?unread=1");
  expect(unread.length).toBe(all.filter((row) => row.readAt === null).length);

  const marked = await owner.api.post("/api/notifications/read-all", { data: {} });
  expect(marked.ok()).toBeTruthy();
  expect(await listOf(owner, "?unread=1")).toEqual([]);
  // Marking read is not deleting: the history is still all there.
  expect((await listOf(owner)).length).toBe(all.length);
});

test("the page lists history, filters unread, and sends a reply", async ({ browser }) => {
  const owner = await signUp();
  const workspace = await createWorkspace(owner.api);
  const member = await addMember(owner.api, workspace.id, "member");

  const context = await browser.newContext({ storageState: await owner.api.storageState() });
  const page = await context.newPage();
  await page.goto("/notifications");

  await expect(page.getByTestId("notification-row").first()).toBeVisible();
  const total = await page.getByTestId("notification-row").count();
  expect(total).toBeGreaterThan(0);

  // A reply box appears exactly where there is somebody to reply to — no more
  // boxes than notifications with a sender, and no fewer.
  const withSender = (await listOf(owner)).filter((row) => row.fromUserId !== null).length;
  await expect(page.getByTestId("reply-body")).toHaveCount(withSender);

  // Reply to the person who joined — the box exists only because they are one.
  await page.getByTestId("reply-body").first().fill("Welcome, shout if you get stuck.");
  await page.getByTestId("send-reply").first().click();
  await expect(page.getByText("Sent.")).toBeVisible();

  // It really left the building.
  const memberInbox = await listOf(member);
  expect(memberInbox.some((row) => row.body.includes("shout if you get stuck"))).toBeTruthy();

  // Mark everything read, then the unread filter empties while the list does not.
  await page.getByTestId("mark-all-read").click();
  await expect(page.getByTestId("mark-all-read")).toBeDisabled();
  await page.getByTestId("unread-only").check();
  await expect(page.getByTestId("notification-row")).toHaveCount(0);
  await page.getByTestId("unread-only").uncheck();
  await expect(page.getByTestId("notification-row")).toHaveCount(total);

  await context.close();
});
