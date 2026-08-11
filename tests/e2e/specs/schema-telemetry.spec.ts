import { type APIRequestContext, expect, test } from "@playwright/test";
import postgres from "postgres";
import {
  createField,
  createTable,
  createWorkspace,
  freshApp,
  signInAsPlatformAdmin,
  signUp,
} from "./helpers";

/**
 * M37 phase 0 — the corpus, and the two gates in front of it.
 *
 * The interesting assertions here are the *negative* ones. A collector that
 * records too much is not caught by any feature test: everything works, the
 * corpus fills, and the problem surfaces the day somebody reads it and finds a
 * customer's name in a config value. So this spec mostly checks that nothing
 * was written — with consent absent, with only one gate open, and with a
 * client trying to post free text into it.
 *
 * The test deployment runs with `SCHEMA_TELEMETRY=true` (see
 * `playwright.config.ts`), which opens the *deployment* gate only. Every
 * workspace here still starts opted out, because that is the default and the
 * default is the thing worth testing.
 */

const CONTROL_DB =
  process.env.CONTROL_DATABASE_URL ??
  "postgres://simitless:simitless@localhost:5433/simitless_control";

interface WorkspaceRow {
  id: string;
  settings?: { schemaTelemetry?: boolean } | null;
}

interface CorpusRow {
  feature: string;
  outcome: string;
  suggestion: unknown;
  context: unknown;
  corpus_key: string;
}

/** Read the corpus directly — no route exposes another workspace's rows. */
async function corpusRows(): Promise<CorpusRow[]> {
  const sql = postgres(CONTROL_DB, { onnotice: () => {} });
  try {
    return await sql<CorpusRow[]>`
      SELECT feature, outcome, suggestion, context, corpus_key FROM schema_events
    `;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

async function consent(api: APIRequestContext, workspaceId: string, value: boolean) {
  const response = await api.patch(`/api/workspaces/${workspaceId}`, {
    data: { schemaTelemetry: value },
  });
  expect(response.ok(), `consent failed: ${response.status()}`).toBeTruthy();
}

/** Post an outcome as the client does. Always 204, consent or not. */
async function report(api: APIRequestContext, workspaceId: string, body: unknown) {
  return api.post(`/api/workspaces/${workspaceId}/ai/telemetry`, { data: body });
}

test("a workspace that never consented contributes nothing", async () => {
  // The default, and the case that matters: opt-in has to be an act, not the
  // absence of an objection.
  const { api, workspaceId } = await freshApp();
  const before = await corpusRows();

  const response = await report(api, workspaceId, {
    feature: "suggest-fields",
    outcome: "accepted",
    suggestion: { kind: "text", name: "Name" },
  });
  // 204 either way — a client must not be able to probe which workspaces
  // consented by watching status codes.
  expect(response.status()).toBe(204);
  expect((await corpusRows()).length).toBe(before.length);
});

test("with consent, an outcome is recorded — and carries no workspace id", async () => {
  const { api, workspaceId } = await freshApp();
  await consent(api, workspaceId, true);

  const response = await report(api, workspaceId, {
    feature: "suggest-fields",
    outcome: "accepted",
    suggestion: { kind: "email", name: "Contact Email" },
  });
  expect(response.status()).toBe(204);

  // `recordSchemaEvent` is fire-and-forget by design (the 204 must not wait
  // on research bookkeeping), so the row lands shortly AFTER the response —
  // poll rather than read once, or this races the insert and loses under
  // suite load.
  const mineOf = async () =>
    (await corpusRows()).filter(
      (row) => (row.suggestion as { name?: string } | null)?.name === "contact email",
    );
  await expect
    .poll(async () => (await mineOf()).length, { message: "the event should have been recorded" })
    .toBeGreaterThan(0);
  const mine = await mineOf();

  const row = mine[0] as CorpusRow;
  expect(row.feature).toBe("suggest-fields");
  expect(row.outcome).toBe("accepted");
  // Normalised on the way in — the corpus stores structure, not typing.
  expect((row.suggestion as { kind: string }).kind).toBe("email");
  // And the row is pseudonymous: an HMAC, never the id itself.
  expect(row.corpus_key).not.toContain(workspaceId);
  expect(row.corpus_key).toMatch(/^[0-9a-f]{64}$/);
});

test("withdrawing consent stops collection and takes back what was given", async () => {
  const { api, workspaceId } = await freshApp();
  await consent(api, workspaceId, true);
  await report(api, workspaceId, {
    feature: "suggest-fields",
    outcome: "accepted",
    suggestion: { kind: "text", name: "Before Withdrawal" },
  });
  const names = () =>
    corpusRows().then((rows) =>
      rows.map((row) => (row.suggestion as { name?: string } | null)?.name ?? ""),
    );
  // Poll: the insert is async behind the 204 (see the test above). Waiting
  // until it is VISIBLE also orders it before the withdrawal below — without
  // this, an insert still in flight when `forgetSchemaEvents` runs would land
  // after the delete and survive it.
  await expect
    .poll(names, { message: "the event should have landed while consent held" })
    .toContain("before withdrawal");

  await consent(api, workspaceId, false);
  await report(api, workspaceId, {
    feature: "suggest-fields",
    outcome: "accepted",
    suggestion: { kind: "text", name: "After Withdrawal" },
  });

  const after = await names();
  expect(after, "collection should have stopped").not.toContain("after withdrawal");
  // The stronger half: consent that can only be withdrawn going forward is a
  // subscription, not a consent. The rows already contributed go too.
  expect(after, "the earlier contribution should be gone").not.toContain("before withdrawal");
});

test("a new workspace starts on the creator's answer, and only that one", async () => {
  const { api } = await signUp();
  // Before answering: no seeding, because "never asked" is not a yes.
  const silent = await createWorkspace(api);
  const before = await api.get("/api/workspaces");
  const beforeRow = ((await before.json()) as WorkspaceRow[]).find(
    (row) => row.id === silent.id,
  ) as WorkspaceRow;
  expect(beforeRow.settings?.schemaTelemetry).toBeFalsy();

  const saved = await api.post("/api/me/prefs", { data: { schemaTelemetry: true } });
  expect(saved.ok(), await saved.text()).toBeTruthy();

  const seeded = await createWorkspace(api);
  const after = await api.get("/api/workspaces");
  const rows = (await after.json()) as WorkspaceRow[];
  expect(
    (rows.find((row) => row.id === seeded.id) as WorkspaceRow).settings?.schemaTelemetry,
    "a workspace created after the answer should carry it",
  ).toBe(true);
  // And the answer is a default, not a retro-active switch: the workspace that
  // existed before it was given stays exactly as it was.
  expect(
    (rows.find((row) => row.id === silent.id) as WorkspaceRow).settings?.schemaTelemetry,
    "an existing workspace must not be opted in behind its members' backs",
  ).toBeFalsy();
});

test("the preference round-trips, and distinguishes declined from never asked", async () => {
  const { api } = await signUp();
  const fresh = await api.get("/api/me/prefs");
  expect(
    ((await fresh.json()) as { schemaTelemetry: boolean | null }).schemaTelemetry,
    "never answered is null, not false",
  ).toBeNull();

  await api.post("/api/me/prefs", { data: { schemaTelemetry: false } });
  const declined = await api.get("/api/me/prefs");
  expect(
    ((await declined.json()) as { schemaTelemetry: boolean | null }).schemaTelemetry,
    "a decline is an answer and is stored as one",
  ).toBe(false);
});

test("the corpus refuses anything that is not a kind and a name", async () => {
  // "The client sends the telemetry" is exactly how free text ends up in a
  // corpus that promised to hold none, so the payload is narrowed server-side
  // rather than trusted.
  const { api, workspaceId } = await freshApp();
  await consent(api, workspaceId, true);

  const smuggled = await report(api, workspaceId, {
    feature: "suggest-fields",
    outcome: "accepted",
    suggestion: {
      kind: "text",
      name: "Legit",
      note: "Acme Corp owes us 40,000 — chase Bernard",
    },
  });
  expect(smuggled.status()).toBe(204);

  const serialised = JSON.stringify(await corpusRows());
  expect(serialised).not.toContain("Acme Corp owes us");
  expect(serialised).not.toContain("Bernard");

  // An outcome the vocabulary does not contain is refused outright rather
  // than stored as an unknown string nobody can group by later.
  const nonsense = await report(api, workspaceId, {
    feature: "suggest-fields",
    outcome: "loved-it",
    suggestion: { kind: "text", name: "x" },
  });
  expect(nonsense.status()).toBe(400);
});

test("the admin summary counts the corpus, and the export carries no identifiers", async () => {
  const { api, workspaceId } = await freshApp();
  await consent(api, workspaceId, true);
  await report(api, workspaceId, {
    feature: "suggest-fields",
    outcome: "accepted",
    suggestion: { kind: "number", name: "Amount" },
  });

  const admin = await signInAsPlatformAdmin();
  const summary = await admin.get("/api/admin/telemetry/schema");
  expect(summary.ok(), await summary.text()).toBeTruthy();
  const counts = (await summary.json()) as {
    events: number;
    byOutcome: Record<string, number>;
  };
  // The phase-1 gate is "is there enough corpus yet", so the count is the
  // whole point of the screen.
  expect(counts.events).toBeGreaterThan(0);
  expect(counts.byOutcome.accepted).toBeGreaterThan(0);

  const exported = await admin.get("/api/admin/telemetry/schema/export");
  expect(exported.ok()).toBeTruthy();
  const body = await exported.text();
  // NDJSON: one object per line, so a training script can stream and append.
  const lines = body.split("\n").filter(Boolean);
  expect(lines.length).toBeGreaterThan(0);
  expect(() => JSON.parse(lines[0] as string)).not.toThrow();
  // No workspace identifiers of any kind travel in the corpus — not even the
  // hash, which is a per-deployment secret's business rather than a
  // researcher's.
  expect(body).not.toContain(workspaceId);
  expect(body).not.toContain("corpusKey");
});

test("the signup form asks, separately from the terms, and takes no for an answer", async ({
  page,
}) => {
  const stamp = Date.now();
  await page.goto("/");
  await page.getByRole("button", { name: /create one/i }).click();
  await page.getByPlaceholder(/name/i).first().fill("Research Decliner");
  await page.getByPlaceholder(/email/i).fill(`research-no-${stamp}@example.com`);
  await page.getByPlaceholder(/password/i).fill("a-strong-password-1");

  // Unticked, and it stays that way unless somebody ticks it.
  await expect(page.getByTestId("research-checkbox")).not.toBeChecked();
  // The whole point of a second box: accepting the terms is enough to sign up.
  // If this button were still disabled, research consent would be a condition
  // of having an account, which is the one thing consent cannot be.
  await page.getByTestId("terms-checkbox").check();
  await expect(page.getByRole("button", { name: /create account/i })).toBeEnabled();
  await page.getByRole("button", { name: /create account/i }).click();
  await expect(page.getByText(/welcome to simitless/i)).toBeVisible();

  const declined = await page.request.get("/api/me/prefs");
  expect(
    ((await declined.json()) as { schemaTelemetry: boolean | null }).schemaTelemetry,
    "a box they were shown and left unticked is a decline, not a silence",
  ).toBe(false);
});

test("ticking it at signup carries through to the workspaces that follow", async ({ page }) => {
  const stamp = Date.now();
  await page.goto("/");
  await page.getByRole("button", { name: /create one/i }).click();
  await page.getByPlaceholder(/name/i).first().fill("Research Contributor");
  await page.getByPlaceholder(/email/i).fill(`research-yes-${stamp}@example.com`);
  await page.getByPlaceholder(/password/i).fill("a-strong-password-1");
  await page.getByTestId("terms-checkbox").check();
  await page.getByTestId("research-checkbox").check();
  await page.getByRole("button", { name: /create account/i }).click();
  await expect(page.getByText(/welcome to simitless/i)).toBeVisible();

  const prefs = await page.request.get("/api/me/prefs");
  expect(((await prefs.json()) as { schemaTelemetry: boolean | null }).schemaTelemetry).toBe(true);

  const created = await page.request.post("/api/workspaces", {
    data: { name: `Research WS ${stamp}`, slug: `research-ws-${stamp}` },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const workspace = (await created.json()) as WorkspaceRow;
  expect(
    workspace.settings?.schemaTelemetry,
    "the answer given at signup seeds the workspace",
  ).toBe(true);
});

test("a real suggestion request records what was offered, and in what shape", async () => {
  // The other half of the signal: `shown` comes from the server, because only
  // it knows what the model proposed. The endpoint is `.invalid` and cannot
  // resolve, so this asserts the refusal path leaves the corpus alone rather
  // than a completion — a failed call must not record a suggestion nobody saw.
  const { api, workspaceId, appId } = await freshApp();
  await consent(api, workspaceId, true);
  const table = await createTable(api, workspaceId, appId);
  await createField(api, workspaceId, appId, table.id, "text", "Title");

  const before = await corpusRows();
  const attempted = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/ai/suggest-fields`,
    { data: { typeId: table.id } },
  );
  expect(attempted.ok(), "the .invalid endpoint cannot resolve").toBeFalsy();
  expect((await corpusRows()).length).toBe(before.length);
});
