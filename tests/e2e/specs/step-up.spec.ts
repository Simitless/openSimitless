import { expect, request as pwRequest, test } from "@playwright/test";
import { API_BASE, createApp, createField, createWorkspace, entryPath, freshApp } from "./helpers";

/**
 * B57 — step-up verification in front of the routes that hand over data in
 * bulk.
 *
 * The interesting assertions are the refusals and the *shape* of them: a
 * browser has to learn from one response that it should ask, and which of the
 * two things to ask for. And the exemptions matter as much as the gate — an
 * account with nothing to prove with must not be locked out of its own data,
 * and an API token must not be asked to answer a prompt it cannot.
 */

const ORIGIN = { Origin: "http://localhost:5173" };

test("a bulk export is refused until the session proves itself, and then is not", async () => {
  const { api, workspaceId, appId, tableId, password } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name.id]: "Ada" } },
  });

  const exportUrl = `/api/workspaces/${workspaceId}/applications/${appId}/export?typeId=${tableId}&format=csv`;
  const refused = await api.get(exportUrl);
  expect(refused.status(), "a whole table left without a fresh proof").toBe(403);
  const body = (await refused.json()) as {
    stepUp?: { required: boolean; methods: string[]; ttlMinutes: number };
  };
  // The refusal has to be actionable on its own: which methods, and how long
  // an answer will last. A bare 403 would make the browser ask again to find
  // out what to ask for.
  expect(body.stepUp?.required).toBe(true);
  expect(body.stepUp?.methods).toEqual(["password"]);
  expect(body.stepUp?.ttlMinutes).toBeGreaterThan(0);

  // The status endpoint agrees with the refusal, which is what lets the
  // browser prompt BEFORE following a download link.
  const status = (await (await api.get("/api/me/step-up")).json()) as {
    required: boolean;
    fresh: boolean;
  };
  expect(status).toMatchObject({ required: true, fresh: false });

  const wrong = await api.post("/api/me/step-up", {
    data: { password: "not-the-password" },
    headers: ORIGIN,
  });
  expect(wrong.status(), "a wrong password bought a step-up").toBe(400);
  expect((await api.get(exportUrl)).status()).toBe(403);

  const proved = await api.post("/api/me/step-up", { data: { password }, headers: ORIGIN });
  expect(proved.ok(), await proved.text()).toBeTruthy();

  const exported = await api.get(exportUrl);
  expect(exported.ok(), await exported.text()).toBeTruthy();
  expect(await exported.text()).toContain("Ada");

  // And it stands for the whole window, so exporting four tables is one
  // prompt rather than four.
  expect((await api.get(exportUrl)).ok()).toBeTruthy();
});

test("the app zip, a backup download and a bulk print are all behind the same gate", async () => {
  const { api, workspaceId, appId, tableId, password } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name.id]: "Ada" } },
  });
  const { id: entryId } = (await created.json()) as { id: string };
  const template = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/doc-templates`,
    { data: { typeId: tableId, name: "T", body: `<p>{{${name.id}}}</p>` } },
  );
  const { id: templateId } = (await template.json()) as { id: string };

  const gated = [
    `/api/workspaces/${workspaceId}/applications/${appId}/export.zip`,
    `/api/workspaces/${workspaceId}/applications/${appId}/export-app?format=csv`,
    `/api/workspaces/${workspaceId}/applications/${appId}/doc-templates/${templateId}/bulk?entryIds=${entryId}`,
  ];
  for (const url of gated) {
    expect((await api.get(url)).status(), `${url} was not gated`).toBe(403);
  }

  // A backup is the whole workspace in one file — the most valuable single
  // request a stolen session could make.
  const backup = await api.post(`/api/workspaces/${workspaceId}/backups`, { data: {} });
  expect(backup.ok(), await backup.text()).toBeTruthy();
  const { id: backupId } = (await backup.json()) as { id: string };
  const download = `/api/workspaces/${workspaceId}/backups/${backupId}/download`;
  expect((await api.get(download)).status(), "a backup left without a proof").toBe(403);
  // Listing is deliberately not gated: knowing a backup exists hands nothing
  // over, and gating it would prompt somebody just for opening the panel.
  expect((await api.get(`/api/workspaces/${workspaceId}/backups`)).ok()).toBeTruthy();

  await api.post("/api/me/step-up", { data: { password }, headers: ORIGIN });
  for (const url of [...gated, download]) {
    expect((await api.get(url)).ok(), `${url} still refused after a proof`).toBeTruthy();
  }
});

test("an account with nothing to prove with is never asked", async () => {
  // An anonymous guest has no password and no second factor. Demanding a
  // step-up would not make them safer — it would lock them out of the data
  // they just made, with no way forward.
  const guest = await pwRequest.newContext({ baseURL: API_BASE, extraHTTPHeaders: ORIGIN });
  const signedIn = await guest.post("/api/auth/sign-in/anonymous", { data: {} });
  expect(signedIn.ok(), await signedIn.text()).toBeTruthy();

  const status = (await (await guest.get("/api/me/step-up")).json()) as {
    required: boolean;
    methods: string[];
  };
  expect(status.required, "a guest was asked for a proof they cannot give").toBe(false);
  expect(status.methods).toEqual([]);

  const workspace = await createWorkspace(guest);
  const app = await createApp(guest, workspace.id);
  const zip = await guest.get(`/api/workspaces/${workspace.id}/applications/${app.id}/export.zip`);
  expect(zip.status(), "a guest was refused their own export").not.toBe(403);
  expect(zip.ok(), await zip.text()).toBeTruthy();
  await guest.dispose();
});

test("an API token exports without a prompt it could not answer", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const created = await api.post("/api/me/tokens", {
    data: { name: "export bot", workspaceId },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { token } = (await created.json()) as { token: string };

  // The session is not fresh — the same request through the cookie is 403.
  const url = `/api/workspaces/${workspaceId}/applications/${appId}/export?typeId=${tableId}&format=csv`;
  expect((await api.get(url)).status()).toBe(403);

  // A token is a credential somebody created on purpose, can scope read-only
  // and can revoke in one click; a script cannot answer a prompt, so gating
  // it would end automated exports rather than raise the bar.
  const viaToken = await api.get(url, { headers: { Authorization: `Bearer ${token}` } });
  expect(viaToken.ok(), await viaToken.text()).toBeTruthy();
});

test("the prompt appears in the browser, and the download follows it", async ({ browser }) => {
  const { api, password, workspaceId, appId } = await freshApp();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}`);

  // The gate intercepts the link rather than letting the browser land on a
  // tab full of JSON, which is the whole reason the dialog exists.
  await page.getByTestId("export-zip").click();
  await expect(page.getByTestId("step-up-dialog")).toBeVisible();
  await page.getByTestId("step-up-cancel").click();
  await expect(page.getByTestId("step-up-dialog")).toHaveCount(0);

  await page.getByTestId("export-zip").click();
  await expect(page.getByTestId("step-up-dialog")).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByTestId("step-up-secret").fill(password);
  await page.getByTestId("step-up-confirm").click();
  expect((await download).suggestedFilename()).toContain(".zip");
  await context.close();
});
