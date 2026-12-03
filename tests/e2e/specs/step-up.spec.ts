import postgres from "postgres";
import { expect, request as pwRequest, test } from "./fixtures";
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

/**
 * B149 — a proof is about one session, and ends with it.
 *
 * The row was keyed by the session's token and tied to nothing but the
 * account, so signing out left it behind, and so did every other way a
 * session ends. Two sessions of one account, here, because the fault in the
 * other direction would be worse: ending one session must not cost the
 * other the proof it earned.
 */
test("a proof goes when its session does, and the account's other session keeps its own", async () => {
  const CONTROL_DB =
    process.env.CONTROL_DATABASE_URL ??
    "postgres://simitless:simitless@localhost:5433/simitless_control";
  const sql = postgres(CONTROL_DB, { onnotice: () => {} });
  const { api: laptop, email, password } = await freshApp();
  /** The account's proofs, and how many of them have no session left. */
  const proofs = async () => {
    const [row] = await sql<{ held: number; orphaned: number }[]>`
      SELECT count(*)::int AS held,
             count(*) FILTER (
               WHERE NOT EXISTS (SELECT 1 FROM sessions WHERE sessions.token = proof.session_token)
             )::int AS orphaned
      FROM step_up_verifications AS proof
      JOIN users ON users.id = proof.user_id
      WHERE users.email = ${email}`;
    return row;
  };
  const fresh = async (session: typeof laptop) =>
    ((await (await session.get("/api/me/step-up")).json()) as { fresh: boolean }).fresh;
  const prove = async (session: typeof laptop) => {
    const proved = await session.post("/api/me/step-up", { data: { password }, headers: ORIGIN });
    expect(proved.ok(), await proved.text()).toBeTruthy();
  };

  try {
    // The same person, signed in a second time somewhere else.
    const phone = await pwRequest.newContext({ baseURL: API_BASE });
    const signedIn = await phone.post("/api/auth/sign-in/email", {
      data: { email, password },
      headers: ORIGIN,
    });
    expect(signedIn.ok(), await signedIn.text()).toBeTruthy();

    await prove(laptop);
    await prove(phone);
    expect(await proofs()).toEqual({ held: 2, orphaned: 0 });

    // 1. Signing out takes that session's proof, and only that one.
    const out = await laptop.post("/api/auth/sign-out", { data: {}, headers: ORIGIN });
    expect(out.ok(), await out.text()).toBeTruthy();
    expect(await proofs()).toEqual({ held: 1, orphaned: 0 });
    expect(await fresh(phone)).toBe(true);

    // Proving again does not bring a second row for the one session.
    await prove(phone);
    expect(await proofs()).toEqual({ held: 1, orphaned: 0 });

    // 2. A session that is ended from elsewhere — revoked, replaced by a
    // hand-over, gone with its workspace — is a row deleted from `sessions`
    // by something that knows nothing of proofs. Whatever does it, the
    // proof goes in the same statement.
    await sql`
      DELETE FROM sessions
      WHERE token IN (
        SELECT proof.session_token FROM step_up_verifications AS proof
        JOIN users ON users.id = proof.user_id WHERE users.email = ${email}
      )`;
    expect(await proofs()).toEqual({ held: 0, orphaned: 0 });
    expect((await phone.get("/api/me/step-up")).status()).toBe(401);

    // 3. And a proof cannot be written for a session that is not there:
    // the database refuses the row the old table would have kept.
    const [account] = await sql<{ id: string }[]>`SELECT id FROM users WHERE email = ${email}`;
    await expect(
      sql`INSERT INTO step_up_verifications (session_token, user_id)
          VALUES ('no-such-session', ${account?.id ?? ""})`,
    ).rejects.toThrow(/step_up_verifications_session_token_fkey/);
    await phone.dispose();
  } finally {
    await sql.end();
  }
});
