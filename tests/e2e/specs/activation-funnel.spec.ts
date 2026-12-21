import { expect, request as pwRequest, test } from "./fixtures";
import postgres from "postgres";
import {
  API_BASE,
  createApp,
  createField,
  createTable,
  createWorkspace,
  entryPath,
  signInAsPlatformAdmin,
  signUp,
} from "./helpers";

/**
 * The activation funnel records what a real account actually did.
 *
 * LAUNCH.md §3 asks for this spec by name, and gives the reason: *a funnel that
 * quietly records nothing looks exactly like a funnel with no users*, and week
 * 4 — when somebody sits down to read it and decide — is the worst possible
 * moment to find that out. The unit tests pin the arithmetic; what cannot be
 * unit-tested is whether the events the funnel reads are the events the
 * platform writes.
 *
 * So this walks one account through all five steps against a real server and
 * asserts the report sees each of them.
 */

const CONTROL_DB =
  process.env.CONTROL_DATABASE_URL ??
  "postgres://simitless:simitless@localhost:5433/simitless_control";

interface ActivationReport {
  window: number;
  rows: {
    email: string;
    reached: {
      app: string | null;
      record: string | null;
      invite: string | null;
      returned: string | null;
    };
    firstAppFrom: "template" | "scratch" | null;
  }[];
  funnel: { signedUp: number; reached: Record<string, number> };
}

/**
 * Move the account and everything it has done back a day, so that the next
 * sign-in lands on a *later calendar day* than the sign-up.
 *
 * "Came back" means exactly that, and a suite that runs in twelve minutes
 * cannot produce it by waiting. Both halves have to move: backdating only the
 * session leaves the sign-up still today, so the second sign-in is the same
 * day and the step correctly reports nothing — which is how the first version
 * of this spec failed, and the failure was right.
 *
 * The account really signs in twice. Only the clock is staged.
 */
async function backdateSignup(email: string): Promise<void> {
  const sql = postgres(CONTROL_DB, { onnotice: () => {} });
  try {
    await sql`
      UPDATE users SET created_at = created_at - interval '1 day' WHERE email = ${email}`;
    await sql`
      UPDATE sessions
         SET created_at = created_at - interval '1 day'
       WHERE user_id = (SELECT id FROM users WHERE email = ${email})`;
  } finally {
    await sql.end();
  }
}

test("the funnel sees an account sign up, build, fill, invite and come back", async () => {
  const person = await signUp();
  const workspace = await createWorkspace(person.api);
  const app = await createApp(person.api, workspace.id);
  const table = await createTable(person.api, workspace.id, app.id, "Invoices");
  const amount = await createField(person.api, workspace.id, app.id, table.id, "number", "Amount");

  const record = await person.api.post(entryPath(workspace.id, app.id), {
    data: { typeId: table.id, data: { [amount.id]: 1200 } },
  });
  expect(record.status(), await record.text()).toBe(201);

  const invited = await person.api.post(`/api/workspaces/${workspace.id}/invitations`, {
    data: { email: `colleague-${Date.now()}@example.com`, role: "member" },
  });
  expect(invited.status(), await invited.text()).toBe(201);

  // The second sign-in really happens, from a fresh context — which is what
  // coming back on another day *is*, and it mints the second session row the
  // step is read from. Only the clock is staged. Better Auth refuses a
  // sign-in with no `Origin`, so this context carries the web app's.
  await backdateSignup(person.email);
  const nextDay = await pwRequest.newContext({
    baseURL: API_BASE,
    extraHTTPHeaders: { Origin: "http://localhost:5173" },
  });
  const again = await nextDay.post("/api/auth/sign-in/email", {
    data: { email: person.email, password: person.password },
  });
  expect(again.ok(), await again.text()).toBeTruthy();

  const admin = await signInAsPlatformAdmin();
  const response = await admin.get("/api/admin/activation?days=30");
  expect(response.status(), await response.text()).toBe(200);
  const report = (await response.json()) as ActivationReport;

  const row = report.rows.find((candidate) => candidate.email === person.email);
  expect(row, "the account should appear in its own cohort window").toBeTruthy();
  // Each assertion names the platform event behind it, because a step that
  // silently stopped being recorded is the failure this spec exists for.
  expect(row?.reached.app, "app.created").toBeTruthy();
  expect(row?.reached.record, "entry.created").toBeTruthy();
  expect(row?.reached.invite, "invitations.invitedBy").toBeTruthy();
  expect(row?.reached.returned, "a sign-in on a later day").toBeTruthy();
  expect(row?.firstAppFrom, "built rather than instantiated from a template").toBe("scratch");

  // And the cohort totals count this account — a per-row timeline that never
  // reached the summary would read as an empty funnel on the screen an
  // operator actually looks at.
  expect(report.funnel.signedUp).toBeGreaterThan(0);
  for (const step of ["app", "record", "invite", "returned"]) {
    expect(report.funnel.reached[step], `${step} in the totals`).toBeGreaterThan(0);
  }
});

test("the funnel is platform-admin only", async () => {
  const person = await signUp();
  const refused = await person.api.get("/api/admin/activation");
  expect(refused.status(), "an ordinary account must not read the cohort").toBe(403);
});

test("the funnel renders on the admin screen", async ({ browser }) => {
  // The report is only useful if somebody can read it without curl. Walked in
  // a browser for the reason the rest of this repo learned the hard way: an
  // endpoint that answers and a screen that shows it are different claims.
  const admin = await signInAsPlatformAdmin();
  const context = await browser.newContext({ storageState: await admin.storageState() });
  const page = await context.newPage();
  await page.goto("/admin");

  await expect(page.getByTestId("activation-funnel")).toBeVisible();
  await expect(page.getByTestId("activation-signed-up")).not.toHaveText("…");
  for (const step of ["app", "record", "invite", "returned"]) {
    await expect(page.getByTestId(`activation-${step}`)).toBeVisible();
  }

  // The window picker changes the cohort rather than decorating the heading.
  await page.getByTestId("activation-window").selectOption("7");
  await expect(page.getByTestId("activation-signed-up")).not.toHaveText("…");

  await context.close();
});

/**
 * Launch readiness (LAUNCH.md §2) is on the screen an operator actually opens.
 *
 * The suite's own server is a fresh box — no SMTP, no quotas, no operator
 * terms — so it is exactly the deployment the section exists to warn about,
 * and the assertion below is that it says so rather than showing green.
 */
test("the readiness section names what would fail silently", async ({ browser }) => {
  const admin = await signInAsPlatformAdmin();
  const response = await admin.get("/api/admin/readiness");
  expect(response.status(), await response.text()).toBe(200);
  const report = (await response.json()) as {
    checks: { id: string; state: string }[];
    summary: { notReady: number; blocking: string[] };
  };

  // The item the server cannot know, whatever else is configured. Green here
  // would launder a question nobody answered into a reassurance.
  expect(report.checks.find((check) => check.id === "restoreRehearsed")?.state).toBe("decide");
  expect(report.summary.blocking, "a test box has no SMTP and no quotas").toContain("email");

  const context = await browser.newContext({ storageState: await admin.storageState() });
  const page = await context.newPage();
  await page.goto("/admin");
  await expect(page.getByTestId("readiness")).toBeVisible();
  await expect(page.getByTestId("readiness-blocking")).toBeVisible();
  // Named, not counted: a red dot sends an operator back to the docs to work
  // out which of six settings it meant.
  await expect(page.getByTestId("readiness-email")).toContainText(/invitations/i);
  await context.close();
});

test("readiness is platform-admin only", async () => {
  const person = await signUp();
  expect((await person.api.get("/api/admin/readiness")).status()).toBe(403);
});

/**
 * B151 — the update check is off unless the operator turns it on, and the
 * admin screen says so rather than showing nothing. The suite's server sets
 * no UPDATE_CHECK, so this is the shipped default, read where an operator
 * reads it.
 */
test("the version section says the update check is off, and names the setting", async ({
  browser,
}) => {
  const admin = await signInAsPlatformAdmin();
  const response = await admin.get("/api/admin/update");
  expect(response.status(), await response.text()).toBe(200);
  const report = (await response.json()) as { running: string; status: string };
  expect(report.status).toBe("off");
  expect(report.running).toMatch(/^\d+\.\d+\.\d+/);

  const context = await browser.newContext({ storageState: await admin.storageState() });
  const page = await context.newPage();
  await page.goto("/admin");
  const section = page.getByTestId("update-check");
  await expect(section).toContainText(`Running ${report.running}`);
  await expect(section).toContainText("UPDATE_CHECK=true");
  await context.close();

  const person = await signUp();
  expect((await person.api.get("/api/admin/update")).status()).toBe(403);
});
