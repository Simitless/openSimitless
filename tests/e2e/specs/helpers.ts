import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  request as pwRequest,
} from "@playwright/test";
import postgres from "postgres";

const CONTROL_DB =
  process.env.CONTROL_DATABASE_URL ??
  "postgres://simitless:simitless@localhost:5433/simitless_control";

/**
 * Mark an account's address verified, straight in the control database.
 *
 * The suite runs with no SMTP, so no verification link ever reaches anybody —
 * and several things now rightly wait for one: `/admin` (a listed address must
 * also be proved), and invitations found by address (the listing and the
 * in-app notice go only to an account that proved it owns it). This stands in
 * for the click, exactly as `pnpm admin:verify` does for an operator; it is
 * not a way around a check, it is the fact the check reads.
 */
export async function markEmailVerified(email: string): Promise<void> {
  const sql = postgres(CONTROL_DB, { onnotice: () => {} });
  try {
    await sql`UPDATE users SET email_verified = true WHERE lower(email) = ${email.toLowerCase()}`;
  } finally {
    await sql.end();
  }
}

/** The API runs on :3001; the web app (baseURL in the config) on :5173. */
export const API_BASE = "http://localhost:3001";

/**
 * A second server instance on :3002, configured for S3 against the in-memory
 * double (`s3-double.mjs`).
 *
 * A separate instance rather than switching the whole suite, because the
 * storage driver is chosen at boot from `S3_BUCKET` and the local-disk
 * assertions in `files-access.spec.ts` are worth keeping. Both instances share
 * one database, so an account made against either is the same account.
 */
export const API_BASE_S3 = "http://localhost:3002";

let counter = 0;
function unique(prefix: string): string {
  counter += 1;
  // A random component too: parallel workers each start counter=0 and can
  // land on the same millisecond, which collided on unique emails.
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${counter}`;
}

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "x"
  );
}

/**
 * Choose an option from a `<select>` whose options arrive asynchronously.
 *
 * `selectOption` retries, but only ever reports "did not find some options" —
 * so a select whose list never loads burns the whole 60-second budget and then
 * says nothing about why. Both of the browser specs that flake on a loaded
 * machine fail exactly this way (`record-rules`, `wizards-ui`), because the
 * options depend on a query that has not resolved when the click that opened
 * the row lands.
 *
 * Waiting for the option itself turns that into a normal assertion: it fails
 * in seconds, and it names the value that never appeared.
 */
export async function selectWhenReady(select: Locator, value: string): Promise<void> {
  await expect(
    select.locator(`option[value="${value}"]`),
    `the option "${value}" never appeared in this select`,
  ).toHaveCount(1);
  await select.selectOption(value);
}

export interface AuthedApi {
  api: APIRequestContext;
  email: string;
  password: string;
}

/** Create a fresh account and return an API context carrying its session cookie. */
export async function signUp(baseURL: string = API_BASE): Promise<AuthedApi> {
  const email = `${unique("e2e")}@example.com`;
  const password = "a-strong-password-1";
  const api = await pwRequest.newContext({ baseURL });
  const res = await api.post("/api/auth/sign-up/email", {
    data: { email, password, name: "E2E User" },
  });
  expect(res.ok(), `sign-up failed: ${res.status()} ${await res.text()}`).toBeTruthy();
  // Record terms consent like the real signup form does (B33) — otherwise
  // every spec would run under the re-acceptance banner. The terms spec
  // skips this deliberately to test that banner.
  const meta = await api.get("/api/meta/terms");
  if (meta.ok()) {
    const { version } = (await meta.json()) as { version: string };
    await api.post("/api/me/terms/accept", { data: { version } });
  }
  return { api, email, password };
}

/**
 * Open a table's records in the browser.
 *
 * The app page opens on the app's landing screen with **no table selected**,
 * and no route names a table (`/w/:ws/a/:app/t/:type` exists only with an entry
 * id), so reaching a list means dismissing the first-run tour and clicking the
 * table in the nav. A spec that skips that silently asserts against the landing
 * screen instead of the records — which is exactly how it fails without saying
 * why.
 *
 * `perspectiveId` rides along as `?ppv=` (B17's deep link). It is applied when
 * the table's perspectives load, which only happens once the table is open —
 * hence the ordering here.
 */
export async function openTable(
  page: Page,
  workspaceId: string,
  appId: string,
  perspectiveId?: string,
): Promise<void> {
  await page.goto(`/w/${workspaceId}/a/${appId}${perspectiveId ? `?ppv=${perspectiveId}` : ""}`);
  // Shown once per account, and every spec here uses a fresh one — but tolerate
  // its absence rather than making every list test depend on the tour existing.
  const tour = page.getByRole("button", { name: /got it/i });
  if (await tour.isVisible().catch(() => false)) await tour.click();
  await page.getByRole("link", { name: /^🗂/ }).first().click();
}

/**
 * Open a collapsible section of the workspace settings screen.
 *
 * The sweep's second pass made every advanced section closed on arrival —
 * the page used to be eleven expanded panels regardless of why anybody came
 * — so a spec reaching into one now has to say which one it wants, exactly
 * as a person does. Idempotent by design is deliberately NOT the contract
 * here: clicking a heading twice closes it again, and a spec that opened the
 * wrong thing should fail rather than quietly toggle.
 */
export async function openSettingsSection(page: Page, title: RegExp): Promise<void> {
  await page.getByRole("heading", { name: title }).first().click();
}

/** The address `playwright.config.ts` puts in ADMIN_EMAILS. */
export const ADMIN_EMAIL = "platform-admin@example.test";

/**
 * An API context for the platform admin. Unlike `signUp`, the address is fixed
 * — it has to match ADMIN_EMAILS — so the account survives between specs and
 * between runs against a reused server. Sign-up is therefore attempted once and
 * a failure falls through to signing in, rather than being asserted.
 */
export async function signInAsPlatformAdmin(
  baseURL: string = API_BASE,
): Promise<APIRequestContext> {
  const password = "a-strong-password-1";
  const api = await pwRequest.newContext({ baseURL });
  const created = await api.post("/api/auth/sign-up/email", {
    data: { email: ADMIN_EMAIL, password, name: "Platform Admin" },
  });
  if (!created.ok()) {
    const signedIn = await api.post("/api/auth/sign-in/email", {
      data: { email: ADMIN_EMAIL, password },
    });
    expect(
      signedIn.ok(),
      `admin sign-in failed: ${signedIn.status()} ${await signedIn.text()}`,
    ).toBeTruthy();
  }
  // Listed is not enough any more: the address has to be proved as well.
  await markEmailVerified(ADMIN_EMAIL);
  const meta = await api.get("/api/meta/terms");
  if (meta.ok()) {
    const { version } = (await meta.json()) as { version: string };
    await api.post("/api/me/terms/accept", { data: { version } });
  }
  return api;
}

async function postJson<T>(api: APIRequestContext, path: string, data: unknown): Promise<T> {
  const res = await api.post(path, { data });
  expect(res.ok(), `POST ${path} failed: ${res.status()} ${await res.text()}`).toBeTruthy();
  return (await res.json()) as T;
}

export async function createWorkspace(api: APIRequestContext, name = unique("WS")) {
  return postJson<{ id: string; name: string; slug: string }>(api, "/api/workspaces", {
    name,
    slug: slugify(name),
  });
}

export async function createApp(api: APIRequestContext, workspaceId: string, name = unique("App")) {
  return postJson<{ id: string; name: string; slug: string }>(
    api,
    `/api/workspaces/${workspaceId}/applications`,
    { name, slug: slugify(name) },
  );
}

export async function createTable(
  api: APIRequestContext,
  workspaceId: string,
  appId: string,
  name = unique("Table"),
) {
  return postJson<{ id: string }>(
    api,
    `/api/workspaces/${workspaceId}/applications/${appId}/types`,
    {
      kind: "object",
      name,
    },
  );
}

/** Add a field to a table; pass config for e.g. `{ unique: true }`. */
export async function createField(
  api: APIRequestContext,
  workspaceId: string,
  appId: string,
  typeId: string,
  kind: string,
  name: string,
  config: Record<string, unknown> = {},
) {
  return postJson<{ id: string }>(
    api,
    `/api/workspaces/${workspaceId}/applications/${appId}/types`,
    {
      parentId: typeId,
      kind,
      name,
      config,
    },
  );
}

export function entryPath(workspaceId: string, appId: string): string {
  return `/api/workspaces/${workspaceId}/applications/${appId}/entries`;
}

/**
 * One record's URL, table included.
 *
 * Records live in a table per type (docs/DESIGN-STORAGE.md §3), so an id alone
 * does not say where to read it from; §10 Q3 settled on requiring the type
 * rather than keeping a directory table. Every route whose path carries a bare
 * entry id takes `?typeId=`.
 */
export function oneEntryPath(
  workspaceId: string,
  appId: string,
  typeId: string,
  entryId: string,
): string {
  return `${entryPath(workspaceId, appId)}/${entryId}?typeId=${typeId}`;
}

/**
 * Add a second, LOW-PRIVILEGE user to `workspaceId` and return their API
 * context. This is the piece the unit suite cannot provide: almost every
 * authorization rule (field ACL, row-level security, capability gates) is a
 * no-op for the owner/admin who creates the fixture, so enforcement can only be
 * proven with a real member session.
 *
 * Uses the invitation flow end-to-end: the invitee already has an account, so
 * the invite raises an in-app notification whose link carries the accept token.
 */
export async function addMember(
  owner: APIRequestContext,
  workspaceId: string,
  role: "viewer" | "member" | "admin" = "member",
): Promise<AuthedApi> {
  const invitee = await signUp();
  // The in-app notice carrying the token goes only to a proved address.
  await markEmailVerified(invitee.email);

  const invited = await owner.post(`/api/workspaces/${workspaceId}/invitations`, {
    data: { email: invitee.email, role },
  });
  expect(invited.ok(), `invite failed: ${invited.status()} ${await invited.text()}`).toBeTruthy();

  // The invitee reads their own notification to recover the accept token.
  const notifications = await invitee.api.get("/api/notifications");
  expect(notifications.ok()).toBeTruthy();
  const rows = (await notifications.json()) as { kind: string; link: string | null }[];
  const link = rows.find((row) => row.kind === "invitation")?.link ?? "";
  const token = link.split("/invite/")[1];
  expect(token, "no invitation token in the invitee's notifications").toBeTruthy();

  const accepted = await invitee.api.post(`/api/invitations/${token}/accept`, { data: {} });
  expect(
    accepted.ok(),
    `accept failed: ${accepted.status()} ${await accepted.text()}`,
  ).toBeTruthy();
  return invitee;
}

/**
 * The subjects of the emails sent so far that start with `prefix`.
 *
 * Read from `email_log`: the suite has no mail server, so the log is where a
 * send can be seen. Subjects only — the log keeps no bodies, on purpose.
 */
export async function sentSubjects(prefix: string): Promise<string[]> {
  const sql = postgres(CONTROL_DB, { onnotice: () => {} });
  try {
    const rows = await sql<{ subject: string }[]>`
      SELECT subject FROM email_log WHERE starts_with(subject, ${prefix}) ORDER BY at`;
    return rows.map((row) => row.subject.trim());
  } finally {
    await sql.end();
  }
}

/**
 * B57 — satisfy the step-up gate, so a bulk-export call gets to the code
 * under test.
 *
 * Load-bearing in a way worth spelling out: several specs that export assert
 * a *refusal* — a member excluded from an app, a field the ACL hides. Without
 * this the step-up 403 arrives first, those assertions pass on the wrong
 * refusal, and the tests stop testing what their names say. Call it for every
 * context that is about to export, including added members.
 */
export async function proveStepUp(api: APIRequestContext, password: string): Promise<void> {
  const proved = await api.post("/api/me/step-up", {
    data: { password },
    headers: { Origin: "http://localhost:5173" },
  });
  expect(proved.ok(), `step-up failed: ${proved.status()} ${await proved.text()}`).toBeTruthy();
}

/** Convenience: sign up and build a workspace → app → table in one call. */
export async function freshApp(baseURL: string = API_BASE) {
  const { api, email, password } = await signUp(baseURL);
  const ws = await createWorkspace(api);
  const app = await createApp(api, ws.id);
  const table = await createTable(api, ws.id, app.id);
  // `password` is carried through because B57's step-up asks for it: a spec
  // that exports in bulk has to be able to prove itself, and re-deriving the
  // constant in each one is how two of them end up disagreeing.
  return { api, email, password, workspaceId: ws.id, appId: app.id, tableId: table.id };
}

/**
 * The bare values of a record, unwrapping the `Cell`s a response carries.
 *
 * Since the M62 sweep (DESIGN-FIELD-TYPES.md §10 Q2) a record's `data` is
 * `{ [fieldId]: { kind, value } }` rather than `{ [fieldId]: value }`. Most
 * specs assert on the value and do not care about the tag; they use this.
 * `cell-wire.spec.ts` is where the wire shape itself is pinned — if every spec
 * unwrapped and none asserted the envelope, the contract would be untested.
 */
export function dataOf(entry: { data: Record<string, unknown> }): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [fieldId, cell] of Object.entries(entry.data ?? {})) {
    out[fieldId] =
      cell && typeof cell === "object" && !Array.isArray(cell) && "kind" in cell && "value" in cell
        ? (cell as { invalid?: boolean; value: unknown; raw?: unknown }).invalid
          ? (cell as { raw: unknown }).raw
          : (cell as { value: unknown }).value
        : cell;
  }
  return out;
}

/** The bare values of one language's translations — `dataOf` for the i18n map. */
export function i18nOf(
  entry: { i18n?: Record<string, Record<string, unknown>> },
  lang: string,
): Record<string, unknown> {
  return dataOf({ data: entry.i18n?.[lang] ?? {} });
}

/**
 * Choose something from a row's "⋯" menu — Quick edit, Form, Delete.
 *
 * Those were three links in every row until B84 put them behind one button,
 * so a spec that wants one opens the menu first, as a person does.
 */
export async function rowAction(page: Page, item: RegExp | string, row = 0): Promise<void> {
  await page.getByTestId("row-menu").nth(row).click();
  await page.getByRole("menuitem", { name: item }).click();
}

/**
 * Open the list's Display menu, where grouping, page size and the column
 * picker live since B84. Idempotent: an open menu is left open.
 */
export async function openDisplayMenu(page: Page): Promise<void> {
  const grouping = page.getByTitle("Group rows by a field");
  if (await grouping.isVisible().catch(() => false)) return;
  await page.getByTestId("display-menu").click();
  await expect(grouping).toBeVisible();
}

/** Upload a small text file to a table, and answer what a file field stores. */
export async function uploadText(
  api: APIRequestContext,
  { workspaceId, appId, tableId }: { workspaceId: string; appId: string; tableId: string },
  name: string,
): Promise<{ url: string; name: string; size: number; mime: string }> {
  const res = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/files?typeId=${tableId}`,
    {
      multipart: { file: { name, mimeType: "text/plain", buffer: Buffer.from(`This is ${name}`) } },
    },
  );
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()) as { url: string; name: string; size: number; mime: string };
}
