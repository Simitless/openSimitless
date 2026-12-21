import { expect, request as pwRequest, test } from "./fixtures";
import postgres from "postgres";
import {
  API_BASE,
  addMember,
  createField,
  dataOf,
  entryPath,
  freshApp,
  oneEntryPath,
  signUp,
} from "./helpers";

/**
 * M48 external end-user portals — phase 1 (signup, own-rows security) and
 * phase 2 (claim after magic-link sign-in, maker visibility rules with
 * {{me.*}} substitution, submit gating, portal-user management).
 */

const portalPath = (workspaceId: string, appId: string) => `/portal/${workspaceId}/${appId}`;

/**
 * Portal data routes require a verified email, but without SMTP the
 * verification link only ever reaches the server log — so the suite flips the
 * flag directly in the control database (same URL locally and in CI).
 */
const CONTROL_DB =
  process.env.CONTROL_DATABASE_URL ??
  "postgres://simitless:simitless@localhost:5433/simitless_control";
async function markEmailVerified(email: string): Promise<void> {
  const sql = postgres(CONTROL_DB, { onnotice: () => {} });
  try {
    await sql`UPDATE users SET email_verified = true WHERE email = ${email}`;
  } finally {
    await sql.end();
  }
}

/** Maker fixture: portal-enabled app with Name + Customer email fields. */
async function portalApp() {
  const maker = await freshApp();
  const name = await createField(
    maker.api,
    maker.workspaceId,
    maker.appId,
    maker.tableId,
    "text",
    "Name",
  );
  const email = await createField(
    maker.api,
    maker.workspaceId,
    maker.appId,
    maker.tableId,
    "text",
    "Customer email",
  );
  const enabled = await maker.api.patch(
    `/api/workspaces/${maker.workspaceId}/applications/${maker.appId}`,
    { data: { config: { portalSignup: true } } },
  );
  expect(enabled.ok(), await enabled.text()).toBeTruthy();
  return { ...maker, nameField: name.id, emailField: email.id };
}

async function setPortalConfig(
  maker: Awaited<ReturnType<typeof portalApp>>,
  portalAccess: Record<string, unknown> | undefined,
) {
  const res = await maker.api.patch(
    `/api/workspaces/${maker.workspaceId}/applications/${maker.appId}/types/${maker.tableId}`,
    { data: { config: { portal: true, portalAccess } } },
  );
  expect(res.ok(), await res.text()).toBeTruthy();
}

test("visibility rules: filter with {{me.email}}, all, and submit gating", async () => {
  const maker = await portalApp();
  const { workspaceId, appId, tableId, nameField, emailField } = maker;

  // A platform user claims portal access (the magic-link landing flow).
  const visitor = await signUp();
  await markEmailVerified(visitor.email);
  const claimed = await visitor.api.post(`/api${portalPath(workspaceId, appId)}/claim`, {
    data: {},
  });
  expect(claimed.status(), await claimed.text()).toBe(201);
  // Claiming twice is idempotent.
  expect(
    (await visitor.api.post(`/api${portalPath(workspaceId, appId)}/claim`, { data: {} })).status(),
  ).toBe(200);

  // The maker files two records; one belongs to the visitor by email.
  await maker.api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [nameField]: "Visitor order", [emailField]: visitor.email } },
  });
  await maker.api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: tableId,
      data: { [nameField]: "Someone else's", [emailField]: "other@example.com" },
    },
  });

  // Rule: rows whose Customer email equals the signed-in user's email.
  await setPortalConfig(maker, {
    mode: "filter",
    filters: [{ fieldId: emailField, op: "eq", value: "{{me.email}}" }],
  });
  const filtered = await visitor.api.get(
    `/api${portalPath(workspaceId, appId)}/entries?typeId=${tableId}`,
  );
  expect(filtered.ok(), await filtered.text()).toBeTruthy();
  const filteredRows = (await filtered.json()) as { data: Record<string, unknown> }[];
  expect(filteredRows).toHaveLength(1);
  expect(filteredRows[0] && dataOf(filteredRows[0])[nameField]).toBe("Visitor order");

  // "all" publishes every row.
  await setPortalConfig(maker, { mode: "all" });
  const all = (await (
    await visitor.api.get(`/api${portalPath(workspaceId, appId)}/entries?typeId=${tableId}`)
  ).json()) as unknown[];
  expect(all).toHaveLength(2);

  // submit: false turns off both create and edit.
  await setPortalConfig(maker, { mode: "all", submit: false });
  const refused = await visitor.api.post(`/api${portalPath(workspaceId, appId)}/entries`, {
    data: { typeId: tableId, data: { [nameField]: "nope" } },
  });
  expect(refused.status()).toBe(403);

  // /me reports the access mode + submit flag for the page to adapt.
  const me = (await (await visitor.api.get(`/api${portalPath(workspaceId, appId)}/me`)).json()) as {
    tables: { id: string; access: string; submit: boolean }[];
  };
  expect(me.tables[0]).toMatchObject({ id: tableId, access: "all", submit: false });
});

test("default own-rows security still holds between two portal users", async () => {
  const maker = await portalApp();
  const { workspaceId, appId, tableId, nameField } = maker;
  await setPortalConfig(maker, undefined);

  const signupPortalUser = async (label: string) => {
    const api = await pwRequest.newContext({
      baseURL: API_BASE,
      extraHTTPHeaders: { Origin: "http://localhost:5173" },
    });
    const email = `portal-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
    const res = await api.post(`/api${portalPath(workspaceId, appId)}/signup`, {
      data: { name: label, email, password: "a-strong-password-1" },
    });
    expect(res.status(), await res.text()).toBe(201); // instant mode (no SMTP)
    await markEmailVerified(email);
    return { api, email };
  };
  const alice = await signupPortalUser("alice");
  const bob = await signupPortalUser("bob");

  const created = await alice.api.post(`/api${portalPath(workspaceId, appId)}/entries`, {
    data: { typeId: tableId, data: { [nameField]: "Alice's record" } },
  });
  expect(created.status(), await created.text()).toBe(201);
  const entryId = ((await created.json()) as { id: string }).id;

  const aliceRows = (await (
    await alice.api.get(`/api${portalPath(workspaceId, appId)}/entries?typeId=${tableId}`)
  ).json()) as unknown[];
  expect(aliceRows).toHaveLength(1);
  const bobRows = (await (
    await bob.api.get(`/api${portalPath(workspaceId, appId)}/entries?typeId=${tableId}`)
  ).json()) as unknown[];
  expect(bobRows).toHaveLength(0);
  // Bob cannot edit Alice's record either (IDOR guard).
  const stolen = await bob.api.patch(
    `/api${portalPath(workspaceId, appId)}/entries/${entryId}?typeId=${tableId}`,
    { data: { data: { [nameField]: "hijack" } } },
  );
  expect(stolen.status()).toBe(403);

  // Maker-side management: list shows both users; a plain member may not look.
  const listed = await maker.api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/portal-users`,
  );
  expect(listed.ok(), await listed.text()).toBeTruthy();
  const users = (await listed.json()) as { email: string; userId: string }[];
  expect(users.map((u) => u.email)).toEqual(expect.arrayContaining([alice.email, bob.email]));
  const member = await addMember(maker.api, workspaceId, "member");
  expect(
    (
      await member.api.get(`/api/workspaces/${workspaceId}/applications/${appId}/portal-users`)
    ).status(),
  ).toBe(403);

  // Revoking Bob shuts his portal out; his platform account is untouched.
  const bobId = users.find((u) => u.email === bob.email)?.userId;
  const revoked = await maker.api.delete(
    `/api/workspaces/${workspaceId}/applications/${appId}/portal-users/${bobId}`,
  );
  expect(revoked.status()).toBe(204);
  expect((await bob.api.get(`/api${portalPath(workspaceId, appId)}/me`)).status()).toBe(403);
});

test("magic-link requests always answer the same neutral 202", async () => {
  const maker = await portalApp();
  const { workspaceId, appId } = maker;
  const anonymous = await pwRequest.newContext({ baseURL: API_BASE });

  // Unknown email on a signup-enabled app.
  const unknown = await anonymous.post(`/api${portalPath(workspaceId, appId)}/magic-link`, {
    data: { email: `ghost-${Date.now()}@example.com` },
  });
  expect(unknown.status(), await unknown.text()).toBe(202);

  // Sign-ups off: same answer, no oracle about the app's configuration.
  await maker.api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { config: { portalSignup: false } },
  });
  const closed = await anonymous.post(`/api${portalPath(workspaceId, appId)}/magic-link`, {
    data: { email: `ghost-${Date.now()}@example.com` },
  });
  expect(closed.status(), await closed.text()).toBe(202);
  // And with sign-ups off, a fresh session cannot claim access.
  const visitor = await signUp();
  expect(
    (await visitor.api.post(`/api${portalPath(workspaceId, appId)}/claim`, { data: {} })).status(),
  ).toBe(403);
});

/**
 * The 2026-08-14 visitor sweep: what the portal's front door says.
 *
 * An end user meets this page from their supplier's email, and until the
 * sweep it was an unlabelled "Create account" box on a white page — no app
 * name, no heading, nothing saying what was being joined — with a sign-up tab
 * open by default even on the apps whose server refuses sign-ups outright.
 */
test("the portal names the app, and offers sign-up only where it works", async ({ browser }) => {
  const maker = await portalApp(); // portalSignup: true
  const named = await maker.api.patch(
    `/api/workspaces/${maker.workspaceId}/applications/${maker.appId}`,
    { data: { name: "Bluebird Deliveries" } },
  );
  expect(named.ok(), await named.text()).toBeTruthy();

  const stranger = await browser.newContext(); // no session: the real audience
  const page = await stranger.newPage();
  await page.goto(portalPath(maker.workspaceId, maker.appId));
  await expect(page.getByTestId("portal-app-name")).toHaveText("Bluebird Deliveries");
  // Scoped to the tab row: "Create account" is also the form's submit button,
  // and the question here is which doors are offered, not what the open form
  // says on its button.
  const tabs = page.getByTestId("portal-tabs");
  await expect(tabs.getByRole("button", { name: "Create account" })).toBeVisible();

  // Sign-ups off, but a table still exposed: a portal people are invited to
  // one at a time, which is the ordinary shape for a supplier or client list.
  // The tab that cannot work is gone, and log-in is what the visitor lands on
  // rather than a form the server would refuse.
  await setPortalConfig(maker, undefined);
  await maker.api.patch(`/api/workspaces/${maker.workspaceId}/applications/${maker.appId}`, {
    data: { config: { portalSignup: false } },
  });
  await page.reload();
  await expect(page.getByTestId("portal-app-name")).toHaveText("Bluebird Deliveries");
  await expect(tabs.getByRole("button", { name: "Create account" })).toHaveCount(0);
  await expect(tabs.getByRole("button", { name: "Log in" })).toBeVisible();

  await stranger.close();
});

test("an app with no portal says so instead of asking for an account", async ({ browser }) => {
  // No sign-up, no exposed table: there is nothing here to sign in to, and
  // asking a stranger to make an account for it would be a dead end.
  const plain = await freshApp();
  const stranger = await browser.newContext();
  const page = await stranger.newPage();
  await page.goto(portalPath(plain.workspaceId, plain.appId));
  await expect(page.getByTestId("public-notice")).toBeVisible();
  await expect(page.getByTestId("portal-app-name")).toHaveCount(0);
  await stranger.close();
});

/**
 * M58 P2's last piece — the portal remembers my content language.
 *
 * On the grant, not the account (languages are declared per app), and
 * server-resolved on every read: the preference follows the person across
 * devices with no ?lang= carried around. Explicit ?lang= still wins for a
 * shared link, and an undeclared language is refused rather than stored.
 */
test("a stored language preference translates my portal reads until I clear it", async () => {
  const maker = await portalApp();
  const { workspaceId, appId, tableId, nameField } = maker;
  const declared = await maker.api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { config: { portalSignup: true, contentLangs: ["fr"] } },
  });
  expect(declared.ok(), await declared.text()).toBeTruthy();
  const translatable = await maker.api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${nameField}`,
    { data: { config: { i18n: true } } },
  );
  expect(translatable.ok(), await translatable.text()).toBeTruthy();
  await setPortalConfig(maker, { mode: "all" });
  await maker.api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: tableId,
      data: { [nameField]: "Chair" },
      i18n: { fr: { [nameField]: "Chaise" } },
    },
  });

  const visitor = await signUp();
  await markEmailVerified(visitor.email);
  const claimed = await visitor.api.post(`/api${portalPath(workspaceId, appId)}/claim`, {
    data: {},
  });
  expect(claimed.status(), await claimed.text()).toBe(201);
  const entriesUrl = `/api${portalPath(workspaceId, appId)}/entries?typeId=${tableId}`;
  const nameOf = async (response: Awaited<ReturnType<typeof visitor.api.get>>) => {
    const rows = (await response.json()) as { data: Record<string, unknown> }[];
    return rows[0] && dataOf(rows[0])[nameField];
  };

  // Before any preference: the default language.
  expect(await nameOf(await visitor.api.get(entriesUrl))).toBe("Chair");

  // /me advertises what the switcher offers, and where it last landed.
  const before = (await (
    await visitor.api.get(`/api${portalPath(workspaceId, appId)}/me`)
  ).json()) as { contentLangs: string[]; lang: string | null };
  expect(before).toMatchObject({ contentLangs: ["fr"], lang: null });

  // An undeclared language is refused, not stored.
  const refused = await visitor.api.put(`/api${portalPath(workspaceId, appId)}/lang`, {
    data: { lang: "de" },
  });
  expect(refused.status()).toBe(422);

  // Stored once, applied to every read after — no ?lang= anywhere.
  const stored = await visitor.api.put(`/api${portalPath(workspaceId, appId)}/lang`, {
    data: { lang: "fr" },
  });
  expect(stored.ok(), await stored.text()).toBeTruthy();
  expect(await nameOf(await visitor.api.get(entriesUrl))).toBe("Chaise");

  // An explicit ?lang= still wins over the stored choice ("" = the default,
  // out loud) — a shared link must show what its sender saw.
  expect(await nameOf(await visitor.api.get(`${entriesUrl}&lang=`))).toBe("Chair");

  // Null returns to the default.
  await visitor.api.put(`/api${portalPath(workspaceId, appId)}/lang`, {
    data: { lang: null },
  });
  expect(await nameOf(await visitor.api.get(entriesUrl))).toBe("Chair");
});

/**
 * M48 — the two data rights an end-user can exercise without asking.
 *
 * The judgement under test is the erasure one: the maker is the data
 * controller, so ending my access must not let me take their records out of
 * their books. Default is detach — the rows survive with `created_by`
 * severed — and true deletion is the maker's opt-in.
 */
test("export carries my records and not somebody else's", async () => {
  const maker = await portalApp();
  const { workspaceId, appId, tableId, nameField } = maker;
  await setPortalConfig(maker, { mode: "all" }); // I can SEE everything…

  const mine = await signUp();
  await markEmailVerified(mine.email);
  await mine.api.post(`/api${portalPath(workspaceId, appId)}/claim`, { data: {} });
  const submitted = await mine.api.post(`/api${portalPath(workspaceId, appId)}/entries`, {
    data: { typeId: tableId, data: { [nameField]: "my submission" } },
  });
  expect(submitted.ok(), await submitted.text()).toBeTruthy();
  // …including a record the maker filed, which is NOT mine to export.
  await maker.api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [nameField]: "the maker's own" } },
  });

  const exported = await mine.api.get(`/api${portalPath(workspaceId, appId)}/export`);
  expect(exported.ok(), await exported.text()).toBeTruthy();
  const body = (await exported.json()) as {
    account: { email: string };
    tables: { id: string; records: { data: Record<string, unknown> }[] }[];
  };
  expect(body.account.email).toBe(mine.email);
  const records = body.tables.find((table) => table.id === tableId)?.records ?? [];
  const names = records.map((row) => dataOf(row)[nameField]);
  expect(names, "only what I created — access mode 'all' is not ownership").toEqual([
    "my submission",
  ]);
});

test("erasing me ends my access and detaches my records by default", async () => {
  const maker = await portalApp();
  const { workspaceId, appId, tableId, nameField } = maker;
  await setPortalConfig(maker, { mode: "all" });

  const visitor = await signUp();
  await markEmailVerified(visitor.email);
  await visitor.api.post(`/api${portalPath(workspaceId, appId)}/claim`, { data: {} });
  await visitor.api.post(`/api${portalPath(workspaceId, appId)}/entries`, {
    data: { typeId: tableId, data: { [nameField]: "kept" } },
  });

  const erased = await visitor.api.delete(`/api${portalPath(workspaceId, appId)}/me`);
  expect(erased.ok(), await erased.text()).toBeTruthy();
  expect((await erased.json()) as { mode: string; records: number }).toMatchObject({
    mode: "detach",
    records: 1,
  });

  // The grant is gone: the portal refuses me now.
  const after = await visitor.api.get(
    `/api${portalPath(workspaceId, appId)}/entries?typeId=${tableId}`,
  );
  expect(after.status()).toBe(403);

  // The maker still has the record — it is their book, not mine to burn.
  const rows = (await (
    await maker.api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`)
  ).json()) as { id: string; createdBy: string | null; data: Record<string, unknown> }[];
  expect(rows).toHaveLength(1);
  expect(dataOf(rows[0]!)[nameField]).toBe("kept");
  expect(rows[0]?.createdBy, "no longer attributable to a person").toBeNull();
});

test("a maker who opts in gets true deletion instead", async () => {
  const maker = await portalApp();
  const { workspaceId, appId, tableId, nameField } = maker;
  await setPortalConfig(maker, { mode: "all" });
  const configured = await maker.api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { config: { portalSignup: true, portalErasure: "delete" } },
  });
  expect(configured.ok(), await configured.text()).toBeTruthy();

  const visitor = await signUp();
  await markEmailVerified(visitor.email);
  await visitor.api.post(`/api${portalPath(workspaceId, appId)}/claim`, { data: {} });
  await visitor.api.post(`/api${portalPath(workspaceId, appId)}/entries`, {
    data: { typeId: tableId, data: { [nameField]: "gone" } },
  });

  const erased = await visitor.api.delete(`/api${portalPath(workspaceId, appId)}/me`);
  expect((await erased.json()) as { mode: string }).toMatchObject({ mode: "delete", records: 1 });
  const rows = (await (
    await maker.api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`)
  ).json()) as unknown[];
  expect(rows).toHaveLength(0);
});

/**
 * B155 — a deletion takes the records' history with them. Every edit left a
 * snapshot of the record as it was before, so without this the history kept
 * copies of exactly what the person asked to have removed, and any member
 * could read them. Other records' history is untouched.
 */
test("a deleting erasure leaves no copy of my records in their history", async () => {
  const maker = await portalApp();
  const { workspaceId, appId, tableId, nameField } = maker;
  await setPortalConfig(maker, { mode: "all" });
  const configured = await maker.api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { config: { portalSignup: true, portalErasure: "delete" } },
  });
  expect(configured.ok(), await configured.text()).toBeTruthy();

  const visitor = await signUp();
  await markEmailVerified(visitor.email);
  await visitor.api.post(`/api${portalPath(workspaceId, appId)}/claim`, { data: {} });
  const submitted = await visitor.api.post(`/api${portalPath(workspaceId, appId)}/entries`, {
    data: { typeId: tableId, data: { [nameField]: "my first draft" } },
  });
  expect(submitted.ok(), await submitted.text()).toBeTruthy();
  const { id: mine } = (await submitted.json()) as { id: string };
  const theirs = (await (
    await maker.api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [nameField]: "the maker's own" } },
    })
  ).json()) as { id: string };

  // The maker edits both: each edit keeps the record as it was before.
  for (const id of [mine, theirs.id]) {
    const edited = await maker.api.patch(oneEntryPath(workspaceId, appId, tableId, id), {
      data: { data: { [nameField]: "edited by the maker" } },
    });
    expect(edited.ok(), await edited.text()).toBeTruthy();
  }
  const historyOf = async (id: string) =>
    (await (
      await maker.api.get(
        `/api/workspaces/${workspaceId}/applications/${appId}/entries/${id}/history`,
      )
    ).json()) as { data: Record<string, unknown> }[];
  const copies = async () =>
    (await historyOf(mine)).filter((row) => row.data[nameField] === "my first draft").length;
  await expect.poll(copies, { timeout: 15_000 }).toBeGreaterThan(0);
  await expect.poll(async () => (await historyOf(theirs.id)).length).toBeGreaterThan(0);
  const theirsBefore = (await historyOf(theirs.id)).length;

  const erased = await visitor.api.delete(`/api${portalPath(workspaceId, appId)}/me`);
  expect(erased.ok(), await erased.text()).toBeTruthy();
  expect(await erased.json()).toMatchObject({ mode: "delete", records: 1 });

  expect(await historyOf(mine)).toEqual([]);
  expect(await historyOf(theirs.id)).toHaveLength(theirsBefore);
  // The rows that left the workspace's history chain are accounted for.
  type Activity = { kind: string; workspaceId: string | null; detail: Record<string, unknown> };
  const activity = (await (await visitor.api.get("/api/me/activity")).json()) as Activity[];
  const entry = activity.find(
    (row) => row.kind === "portal.erased" && row.workspaceId === workspaceId,
  );
  expect(entry?.detail.historyRows).toBeGreaterThan(0);
});

/**
 * B138 — the sign-in card is for somebody who is not signed in.
 *
 * The page used to read "signed in, with no access here yet" as "not signed
 * in". Somebody arriving signed in at a portal that accepts sign-ups is
 * granted access on arrival, and for the moment that took was shown a form
 * asking them to sign in. Where access could not be granted the form simply
 * stayed, with no word about why.
 */
test("somebody who arrives signed in is never shown the sign-in card", async ({ browser }) => {
  const maker = await portalApp(); // accepts sign-ups
  await setPortalConfig(maker, undefined);
  const visitor = await signUp();
  const context = await browser.newContext({ storageState: await visitor.api.storageState() });
  const page = await context.newPage();
  // Watch the whole visit, not the moment an assertion happens to look: the
  // card was on screen for as long as granting access took, and no longer.
  await page.addInitScript(() => {
    const seen = window as unknown as { sawSignInCard: boolean };
    seen.sawSignInCard = false;
    new MutationObserver(() => {
      if (document.querySelector('[data-testid="portal-app-name"]')) seen.sawSignInCard = true;
    }).observe(document, { childList: true, subtree: true });
  });
  // Granting access is given time to be seen, so that this does not pass by
  // being quick.
  await page.route("**/api/portal/*/*/claim", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 600));
    await route.continue();
  });
  await page.goto(portalPath(maker.workspaceId, maker.appId));
  await expect(page.getByRole("button", { name: "Log out" })).toBeVisible();
  expect(
    await page.evaluate(() => (window as unknown as { sawSignInCard: boolean }).sawSignInCard),
    "the sign-in card was drawn for somebody who was signed in",
  ).toBe(false);
  await expect(page.locator('input[type="password"]')).toHaveCount(0);
  await context.close();
});

test("somebody signed in with no access is told so, and can use another account", async ({
  browser,
}) => {
  const maker = await portalApp();
  await setPortalConfig(maker, undefined);
  // People are invited to this one: it does not accept sign-ups.
  const closed = await maker.api.patch(
    `/api/workspaces/${maker.workspaceId}/applications/${maker.appId}`,
    { data: { name: "Bluebird Deliveries", config: { portalSignup: false } } },
  );
  expect(closed.ok(), await closed.text()).toBeTruthy();
  const visitor = await signUp();
  const context = await browser.newContext({ storageState: await visitor.api.storageState() });
  const page = await context.newPage();
  await page.goto(portalPath(maker.workspaceId, maker.appId));

  // Which account, and that it has not been let in here. Not a form asking
  // somebody who is signed in to sign in.
  const told = page.getByTestId("portal-no-access");
  await expect(told).toContainText(visitor.email);
  await expect(told).toContainText("Bluebird Deliveries");
  await expect(page.getByTestId("portal-app-name")).toHaveCount(0);
  await expect(page.locator("input")).toHaveCount(0);

  // The way on: out, and in as somebody else.
  await told.getByRole("button", { name: "Sign out and use another account" }).click();
  await expect(page.getByTestId("portal-app-name")).toHaveText("Bluebird Deliveries");
  await expect(page.getByTestId("portal-no-access")).toHaveCount(0);
  expect(await (await context.request.get("/api/auth/get-session")).json()).toBeNull();

  await context.close();
});

test("an app with no portal says so to somebody signed in too", async ({ browser }) => {
  const plain = await freshApp();
  const visitor = await signUp();
  const context = await browser.newContext({ storageState: await visitor.api.storageState() });
  const page = await context.newPage();
  await page.goto(portalPath(plain.workspaceId, plain.appId));
  await expect(page.getByTestId("public-notice")).toBeVisible();
  await expect(page.getByTestId("portal-no-access")).toHaveCount(0);
  await expect(page.getByTestId("portal-app-name")).toHaveCount(0);
  await context.close();
});

// ---- B147: letting a named person in ----------------------------------------

async function control<T>(run: (sql: ReturnType<typeof postgres>) => Promise<T>): Promise<T> {
  const sql = postgres(CONTROL_DB, { onnotice: () => {} });
  try {
    return await run(sql);
  } finally {
    await sql.end();
  }
}

/**
 * The token of the sign-in link last sent to an address, or "" if none was.
 * With no mail server in a test run the message goes to the server's log;
 * the token is read from where the auth library keeps it.
 */
const linkTokenFor = async (email: string) => {
  const rows = await control(
    (sql) =>
      sql`SELECT identifier FROM verifications WHERE value LIKE ${`%${email}%`} ORDER BY created_at DESC LIMIT 1`,
  );
  return ((rows[0] as { identifier: string } | undefined)?.identifier ?? "").replace(
    /^magic-link:/,
    "",
  );
};

const subjectsSentTo = async (email: string) =>
  (await control((sql) => sql`SELECT subject FROM email_log WHERE recipient = ${email}`)).map(
    (row) => (row as { subject: string }).subject,
  );

interface Invitation {
  id: string;
  email: string;
  orgId: string | null;
  role: string;
  lastSentAt: string | null;
}
interface Invitations {
  portal: boolean;
  address: string | null;
  mail: boolean;
  invitations: Invitation[];
}

/** A portal people are invited to: a table shown in it, and no sign-ups. */
async function closedPortal(name = "Client Area") {
  const maker = await portalApp();
  await setPortalConfig(maker, undefined);
  const closed = await maker.api.patch(
    `/api/workspaces/${maker.workspaceId}/applications/${maker.appId}`,
    { data: { name, config: { portalSignup: false } } },
  );
  expect(closed.ok(), await closed.text()).toBeTruthy();
  return {
    ...maker,
    invitations: `/api/workspaces/${maker.workspaceId}/applications/${maker.appId}/portal-invitations`,
  };
}

test("a named person is let into a portal that takes no sign-ups, and nobody else is", async () => {
  const maker = await closedPortal();
  const { workspaceId, appId, invitations } = maker;
  const portal = `/api${portalPath(workspaceId, appId)}`;
  const claim = (who: { api: typeof maker.api }) => who.api.post(`${portal}/claim`, { data: {} });
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const made = await maker.api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/portal-orgs`,
    { data: { name: "Acme" } },
  );
  const org = (await made.json()) as { id: string };

  // Somebody with an account whose address was never proved, and somebody
  // whose address is proved and who is not on the list.
  const cass = await signUp();
  const stranger = await signUp();
  await markEmailVerified(stranger.email);
  const hal = `hal-${stamp}@example.test`;

  // The list as it gets pasted: a name beside an address, capitals, and a
  // typing mistake.
  const invited = await maker.api.post(invitations, {
    data: {
      addresses: `Cass Jones <${cass.email.toUpperCase()}>, ${hal}\nnot-an-address`,
      orgId: org.id,
      role: "admin",
    },
  });
  expect(invited.status(), await invited.text()).toBe(201);
  const outcome = (await invited.json()) as { address: string };
  expect(outcome).toMatchObject({
    invited: [cass.email, hal],
    already: [],
    hasAccess: [],
    // Reported, not skipped.
    invalid: ["not-an-address"],
    // No mail server in a test run, and it says so.
    mailed: false,
  });
  // The portal as its customers reach it: by its names, not its ids.
  expect(outcome.address).toMatch(/^http:\/\/localhost:5173\/portal\/[^/]+\/[^/]+$/);
  expect(outcome.address).not.toContain(workspaceId);

  // Each was written to, and told which app. (Sent after the answer.)
  await expect.poll(() => subjectsSentTo(hal)).toEqual(["You have access to Client Area"]);
  await expect.poll(() => subjectsSentTo(cass.email)).toContain("You have access to Client Area");

  // Listed as still to arrive, with the place each will be given — and not
  // as emailed, which nobody was.
  const listed = (await (await maker.api.get(invitations)).json()) as Invitations;
  expect(listed).toMatchObject({ portal: true, mail: false, address: outcome.address });
  expect(
    listed.invitations.map((each) => [each.email, each.orgId, each.role, each.lastSentAt]),
  ).toEqual([
    [cass.email, org.id, "admin", null],
    [hal, org.id, "admin", null],
  ]);

  // Being on the list is not enough: the address has to be proved. Signing
  // up with somebody's address is not being them — and is answered exactly
  // as not being invited at all.
  const unproved = await claim(cass);
  const uninvited = await claim(stranger);
  expect(unproved.status()).toBe(403);
  expect(uninvited.status()).toBe(403);
  expect(await unproved.json()).toEqual(await uninvited.json());

  await markEmailVerified(cass.email);
  expect((await claim(cass)).status()).toBe(201);
  expect((await claim(cass)).status()).toBe(200);
  // In — in the organisation, and with the role, the invitation held.
  const mine = await cass.api.get(`${portal}/org`);
  expect(mine.status(), await mine.text()).toBe(200);
  expect(((await mine.json()) as { org: { name: string } }).org.name).toBe("Acme");
  // The invitation is spent, and it let in nobody else.
  const after = (await (await maker.api.get(invitations)).json()) as Invitations;
  expect(after.invitations.map((each) => each.email)).toEqual([hal]);
  expect((await claim(stranger)).status()).toBe(403);

  // The list named again, with one new address: each is answered for.
  const kit = `kit-${stamp}@example.test`;
  const again = await maker.api.post(invitations, {
    data: { addresses: [cass.email, hal, kit], role: "member" },
  });
  expect(again.status(), await again.text()).toBe(201);
  expect(await again.json()).toMatchObject({
    invited: [kit],
    already: [hal],
    hasAccess: [cass.email],
    invalid: [],
  });
  await expect.poll(() => subjectsSentTo(kit)).toHaveLength(1);
  // Somebody already invited is not written to again for being named again…
  expect(await subjectsSentTo(hal)).toHaveLength(1);
  // …but what was said about them now is taken: the role given, and the
  // organisation left alone, because none was named.
  const now = (await (await maker.api.get(invitations)).json()) as Invitations;
  expect(now.invitations.map((each) => [each.email, each.orgId, each.role])).toEqual([
    [hal, org.id, "member"],
    [kit, null, "member"],
  ]);

  // Somebody with no account at all: the emailed link is how their address
  // proves itself, and this portal sends one to an invited address only.
  // Every answer is the same 202.
  const anonymous = await pwRequest.newContext({ baseURL: API_BASE });
  const ask = (email: string) => anonymous.post(`${portal}/magic-link`, { data: { email } });
  const ghost = `ghost-${stamp}@example.test`;
  expect((await ask(ghost)).status()).toBe(202);
  // As somebody types their own address: with a capital.
  expect((await ask(`H${hal.slice(1)}`)).status()).toBe(202);
  expect(await linkTokenFor(ghost)).toBe("");
  const token = await linkTokenFor(hal);
  expect(token).not.toBe("");
  const arriving = await pwRequest.newContext({ baseURL: API_BASE });
  const landed = await arriving.get(
    `/api/auth/magic-link/verify?token=${encodeURIComponent(token)}&callbackURL=${encodeURIComponent(
      `http://localhost:5173${portalPath(workspaceId, appId)}`,
    )}`,
    { maxRedirects: 0 },
  );
  expect(landed.status(), await landed.text()).toBe(302);
  expect((await arriving.post(`${portal}/claim`, { data: {} })).status()).toBe(201);
  expect((await arriving.get(`${portal}/me`)).status()).toBe(200);

  // An invitation taken back lets nobody in, and gets no link.
  const kitRow = now.invitations.find((each) => each.email === kit);
  expect((await maker.api.delete(`${invitations}/${kitRow?.id}`)).status()).toBe(204);
  expect((await maker.api.delete(`${invitations}/${kitRow?.id}`)).status()).toBe(404);
  expect((await ask(kit)).status()).toBe(202);
  expect(await linkTokenFor(kit)).toBe("");
  const left = (await (await maker.api.get(invitations)).json()) as Invitations;
  expect(left.invitations).toEqual([]);

  await anonymous.dispose();
  await arriving.dispose();
});

test("what an invitation is refused for, and what goes with a deleted app", async () => {
  const maker = await closedPortal();
  const { workspaceId, appId, invitations } = maker;
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const pendingFor = async (app: string) =>
    (
      await control(
        (sql) => sql`SELECT count(*)::int AS n FROM portal_invitations WHERE app_id = ${app}`,
      )
    )[0]?.n as number;

  // An app with no portal: there is nowhere to send anybody.
  const plain = await maker.api.post(`/api/workspaces/${workspaceId}/applications`, {
    data: { name: "Back Office", slug: `back-office-${stamp}` },
  });
  const plainId = ((await plain.json()) as { id: string }).id;
  const ofPlain = `/api/workspaces/${workspaceId}/applications/${plainId}/portal-invitations`;
  const nowhere = await maker.api.post(ofPlain, { data: { addresses: "a@example.test" } });
  expect(nowhere.status(), await nowhere.text()).toBe(409);
  expect(await (await maker.api.get(ofPlain)).json()).toMatchObject({
    portal: false,
    address: null,
    invitations: [],
  });

  // A list over the limit is refused whole, not cut short.
  const many = Array.from({ length: 201 }, (_, index) => `c${index}-${stamp}@example.test`);
  const tooMany = await maker.api.post(invitations, { data: { addresses: many.join("\n") } });
  expect(tooMany.status(), await tooMany.text()).toBe(422);
  expect(await pendingFor(appId)).toBe(0);
  // Two hundred is a list.
  const full = await maker.api.post(invitations, {
    data: { addresses: many.slice(0, 200).join(", ") },
  });
  expect(full.status(), await full.text()).toBe(201);
  expect(await pendingFor(appId)).toBe(200);

  // Nothing that is an address.
  const none = await maker.api.post(invitations, { data: { addresses: "cass.example.test" } });
  expect(none.status()).toBe(422);
  expect(await none.json()).toMatchObject({ invalid: ["cass.example.test"] });

  // An organisation of another app's portal is not a place in this one.
  const elsewhere = await maker.api.post(
    `/api/workspaces/${workspaceId}/applications/${plainId}/portal-orgs`,
    { data: { name: "Not here" } },
  );
  const foreign = await maker.api.post(invitations, {
    data: {
      addresses: `x-${stamp}@example.test`,
      orgId: ((await elsewhere.json()) as { id: string }).id,
    },
  });
  expect(foreign.status(), await foreign.text()).toBe(422);

  // No mail server: sending again is refused, not pretended.
  const [first] = ((await (await maker.api.get(invitations)).json()) as Invitations).invitations;
  const resent = await maker.api.post(`${invitations}/${first?.id}/send`, { data: {} });
  expect(resent.status(), await resent.text()).toBe(409);

  // Who is let in is the workspace's admins' to say.
  const member = await addMember(maker.api, workspaceId, "member");
  expect((await member.api.get(invitations)).status()).toBe(403);
  expect(
    (await member.api.post(invitations, { data: { addresses: "m@example.test" } })).status(),
  ).toBe(403);
  expect((await member.api.delete(`${invitations}/${first?.id}`)).status()).toBe(403);
  // And nobody else's at all.
  const outsider = await signUp();
  expect((await outsider.api.get(invitations)).status()).toBeGreaterThanOrEqual(403);
  expect(await pendingFor(appId)).toBe(200);

  // The addresses go with the app they were for.
  const deleted = await maker.api.delete(`/api/workspaces/${workspaceId}/applications/${appId}`);
  expect(deleted.ok(), await deleted.text()).toBeTruthy();
  expect(await pendingFor(appId)).toBe(0);
});

test("the maker pastes a list, and the person invited arrives with their address filled in", async ({
  browser,
}) => {
  const maker = await closedPortal("Client Area");
  const { workspaceId, appId } = maker;
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const ada = `ada-${stamp}@example.test`;
  const bo = `bo-${stamp}@example.test`;

  const context = await browser.newContext({ storageState: await maker.api.storageState() });
  const page = await context.newPage();
  page.on("dialog", (dialog) => void dialog.accept());
  const openSettings = async () => {
    await page.goto(`/w/${workspaceId}/a/${appId}`);
    await page
      .getByRole("navigation", { name: /data types/i })
      .getByRole("button", { name: /Settings/ })
      .click();
    await expect(page.getByTestId("portal-invite")).toBeVisible();
  };
  await openSettings();
  // An organisation can be made before anybody has arrived, to invite into.
  await page.getByTestId("portal-org-name").fill("Acme");
  await page.getByTestId("portal-org-name").press("Enter");
  await expect(page.getByTestId("portal-invite-org")).toContainText("Acme");

  const box = page.getByTestId("portal-invite-addresses");
  await box.fill(`${ada}\n${bo}, not-an-address`);
  await page.getByTestId("portal-invite-org").selectOption({ label: "Acme" });
  await page.getByTestId("portal-invite-submit").click();
  const result = page.getByTestId("portal-invite-result");
  await expect(result).toContainText("Invited: 2.");
  // Nobody is being written to here, and the maker is the one who has to:
  // it says so, and what to tell them is beside the address to give out.
  await expect(result).toContainText("No email was sent.");
  await expect(page.getByTestId("portal-invite")).toContainText(
    "Tell the people you invite to sign in, with the address you invited, at:",
  );
  await expect(result).toContainText("Not an email address: not-an-address.");
  // What was understood is gone from the box; the mistake is left to correct.
  await expect(box).toHaveValue("not-an-address");
  const pending = page.getByTestId("portal-invitations");
  await expect(pending.getByRole("listitem")).toHaveCount(2);
  await expect(pending).toContainText(ada);
  await expect(pending).toContainText("Acme");
  await expect(pending).toContainText("not emailed");
  // No button for a thing this server cannot do.
  await expect(pending.getByRole("button", { name: /^Send/ })).toHaveCount(0);
  const address = (await page.getByTestId("portal-address").getAttribute("href")) ?? "";
  expect(address).toMatch(/^http:\/\/localhost:5173\/portal\/[^/]+\/[^/]+$/);

  // Taken back from the list.
  await pending.getByRole("listitem").filter({ hasText: bo }).getByRole("button").click();
  await expect(pending.getByRole("listitem")).toHaveCount(1);
  await expect(pending).not.toContainText(bo);

  // The person invited, following the link in their email: the portal, and
  // who it is for after the #. (The one fact changed is "this deployment can
  // send mail"; the form then talks to the real server.)
  const theirs = await browser.newContext();
  const visitor = await theirs.newPage();
  await visitor.route("**/api/portal/*/*/meta", async (route) => {
    const real = await route.fetch();
    await route.fulfill({ response: real, json: { ...(await real.json()), magicLink: true } });
  });
  await visitor.goto(`${address}#as=${encodeURIComponent(ada)}`);
  await expect(visitor.getByTestId("portal-app-name")).toHaveText("Client Area");
  await expect(visitor.getByTestId("portal-card-intro")).toContainText(ada);
  // Their address is filled in, and the way in is the one that needs no
  // account and no password.
  await expect(visitor.locator('input[type="email"]')).toHaveValue(ada);
  await expect(visitor.locator('input[type="password"]')).toHaveCount(0);
  // Opening the link sent nothing: a mail scanner opens links too.
  expect(await linkTokenFor(ada)).toBe("");
  await visitor.getByRole("button", { name: "Email me a link" }).click();
  await expect(visitor.getByText("Check your inbox")).toBeVisible();
  const token = await linkTokenFor(ada);
  expect(token).not.toBe("");
  await visitor.goto(
    `/api/auth/magic-link/verify?token=${encodeURIComponent(token)}&callbackURL=${encodeURIComponent(
      `http://localhost:5173${portalPath(workspaceId, appId)}`,
    )}`,
  );
  // The portal itself: only it offers the way out.
  await expect(visitor.getByRole("button", { name: "Log out" })).toBeVisible();
  await theirs.close();

  // And the maker's lists have changed places: nobody still to arrive, one
  // person with access, in the organisation they were invited into.
  await openSettings();
  await expect(page.getByTestId("portal-invitations")).toHaveCount(0);
  await expect(page.getByText("Portal users (1)")).toBeVisible();
  await expect(page.getByTestId("portal-user-org")).toHaveValue(/.+/);

  // Somebody signed in whose address is not confirmed is told that
  // confirming it is what an invitation waits for — invited or not.
  const unconfirmed = await signUp();
  const other = await browser.newContext({ storageState: await unconfirmed.api.storageState() });
  const told = await other.newPage();
  await told.goto(portalPath(workspaceId, appId));
  await expect(told.getByTestId("portal-no-access")).toContainText(unconfirmed.email);
  await expect(told.getByTestId("portal-unconfirmed")).toBeVisible();
  await other.close();
  await context.close();
});
