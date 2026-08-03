import { expect, request as pwRequest, test } from "@playwright/test";
import { API_BASE, createField, entryPath, freshApp, signUp } from "./helpers";

/**
 * B15 guest capture (legacy openAccessIntersticial → guestsGainAccess →
 * Prospects): an open app can ask visitors for name/email/phone before
 * showing data. Required fields block, optional ones don't; every submit
 * records a lead for the owner; addToWorkspace turns a captured account
 * into a read-only member.
 */
test("capture gates the data, validates required fields, and records a lead", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [title.id]: "Secret row" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();

  const patched = await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: {
      open: true,
      config: { collectUserData: { name: "required", email: "optional" } },
    },
  });
  expect(patched.ok(), await patched.text()).toBeTruthy();

  const anon = await pwRequest.newContext({ baseURL: API_BASE });

  // The meta/schema route stays open (the interstitial needs it to render)…
  const meta = await anon.get(`/api/open/${workspaceId}/${appId}`);
  expect(meta.ok(), await meta.text()).toBeTruthy();

  // …but the data is gated until capture.
  const gated = await anon.get(`/api/open/${workspaceId}/${appId}/entries?typeId=${tableId}`);
  expect(gated.status()).toBe(403);
  expect((await gated.json()).needsCapture).toBe(true);

  // Required field missing → 422; malformed optional email → 422.
  const noName = await anon.post(`/api/open/${workspaceId}/${appId}/access`, { data: {} });
  expect(noName.status()).toBe(422);
  expect((await noName.json()).missing).toContain("name");
  const badEmail = await anon.post(`/api/open/${workspaceId}/${appId}/access`, {
    data: { name: "Ada Visitor", email: "not-an-email" },
  });
  expect(badEmail.status()).toBe(422);

  // A valid capture returns the unlocking token.
  const granted = await anon.post(`/api/open/${workspaceId}/${appId}/access`, {
    data: { name: "Ada Visitor", email: "ada@example.com" },
  });
  expect(granted.status(), await granted.text()).toBe(201);
  const { token } = (await granted.json()) as { token: string };
  expect(token).toBeTruthy();

  const unlocked = await anon.get(
    `/api/open/${workspaceId}/${appId}/entries?typeId=${tableId}&captureToken=${encodeURIComponent(token)}`,
  );
  expect(unlocked.ok(), await unlocked.text()).toBeTruthy();
  expect((await unlocked.json()).entries.length).toBe(1);

  // The owner sees the lead.
  const leads = await api.get(`/api/workspaces/${workspaceId}/applications/${appId}/prospects`);
  expect(leads.ok(), await leads.text()).toBeTruthy();
  const rows = (await leads.json()) as { name: string; email: string; userId: string | null }[];
  expect(rows.length).toBe(1);
  expect(rows[0]!.name).toBe("Ada Visitor");
  expect(rows[0]!.email).toBe("ada@example.com");
  expect(rows[0]!.userId).toBeNull(); // fully anonymous visitor

  await anon.dispose();
});

test("addToWorkspace turns a captured signed-in visitor into a viewer member", async () => {
  const owner = await freshApp();
  const patched = await owner.api.patch(
    `/api/workspaces/${owner.workspaceId}/applications/${owner.appId}`,
    {
      data: {
        open: true,
        config: { collectUserData: { name: "required" }, addToWorkspace: true },
      },
    },
  );
  expect(patched.ok(), await patched.text()).toBeTruthy();

  const visitor = await signUp();
  const granted = await visitor.api.post(`/api/open/${owner.workspaceId}/${owner.appId}/access`, {
    data: { name: "Joining Visitor" },
  });
  expect(granted.status(), await granted.text()).toBe(201);

  const members = await owner.api.get(`/api/workspaces/${owner.workspaceId}/members`);
  expect(members.ok(), await members.text()).toBeTruthy();
  const rows = (await members.json()) as { email: string; role: string }[];
  const joined = rows.find((member) => member.email === visitor.email);
  expect(joined, "captured visitor should have been added").toBeTruthy();
  expect(joined!.role).toBe("viewer");
});

test("the interstitial shows in the browser and unlocks the table", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [title.id]: "Visible after capture" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const patched = await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { open: true, config: { collectUserData: { name: "required" } } },
  });
  expect(patched.ok(), await patched.text()).toBeTruthy();

  const context = await browser.newContext(); // no session — a true visitor
  const page = await context.newPage();
  await page.goto(`/open/${workspaceId}/${appId}`);

  await expect(page.getByText("introduce themselves")).toBeVisible();
  await expect(page.getByText("Visible after capture")).toHaveCount(0);
  await page.getByLabel(/Name/).fill("Browser Visitor");
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByText("Visible after capture")).toBeVisible();
  // The token is remembered — a reload goes straight to the data.
  await page.reload();
  await expect(page.getByText("Visible after capture")).toBeVisible();

  await context.close();
});
