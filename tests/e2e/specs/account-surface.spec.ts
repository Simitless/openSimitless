import { expect, request as pwRequest, test } from "./fixtures";
import { API_BASE, createWorkspace, proveStepUp, signUp } from "./helpers";

/**
 * B22 account surface: active sessions (list + revoke via Better Auth core
 * endpoints), secondary emails, avatar stored inline in `users.image`.
 * The verification *link* itself can't be clicked here (it only leaves the
 * server by email), so the pending → verified transition stays manual.
 *
 * Better Auth's CSRF check rejects cookie-bearing POSTs without a trusted
 * Origin header (browsers always send one; API contexts don't) — so every
 * context that hits /api/auth mutation endpoints must carry it.
 */
const ORIGIN = { Origin: "http://localhost:5173" };

test("sessions: list shows every device, revoke-others signs the second device out", async () => {
  const { api, email, password } = await signUp();

  // Second "device": a separate context signing in with the same credentials.
  const phone = await pwRequest.newContext({ baseURL: API_BASE, extraHTTPHeaders: ORIGIN });
  const login = await phone.post("/api/auth/sign-in/email", { data: { email, password } });
  expect(login.ok()).toBeTruthy();

  const list = await api.get("/api/auth/list-sessions");
  expect(list.ok()).toBeTruthy();
  const sessions = (await list.json()) as { token: string }[];
  expect(sessions.length).toBe(2);

  const revoked = await api.post("/api/auth/revoke-other-sessions", {
    data: {},
    headers: ORIGIN,
  });
  expect(revoked.ok()).toBeTruthy();

  // The revoked device no longer has a session; the original still does.
  const phoneSession = await phone.get("/api/auth/get-session");
  expect(await phoneSession.json()).toBeNull();
  const remaining = (await (await api.get("/api/auth/list-sessions")).json()) as unknown[];
  expect(remaining.length).toBe(1);
  await phone.dispose();
});

test("secondary emails: add, duplicate refusal, resend, remove", async () => {
  const { api, email, password } = await signUp();
  const secondary = `sec-${email}`;

  // Adding an address decides where password resets can end up, so it wants
  // a fresh proof first (P-S3) — refused without one, allowed after.
  const unproved = await api.post("/api/me/emails", { data: { email: secondary } });
  expect(unproved.status()).toBe(403);
  expect(((await unproved.json()) as { stepUp?: unknown }).stepUp).toBeTruthy();
  await proveStepUp(api, password);

  const created = await api.post("/api/me/emails", { data: { email: secondary } });
  expect(created.status()).toBe(201);
  const row = (await created.json()) as { id: string; email: string; verifiedAt: string | null };
  expect(row.email).toBe(secondary);
  expect(row.verifiedAt).toBeNull();

  // The primary address and an already-added secondary are both refused.
  expect((await api.post("/api/me/emails", { data: { email } })).status()).toBe(400);
  expect((await api.post("/api/me/emails", { data: { email: secondary } })).status()).toBe(409);

  // Unverified addresses cannot become primary, but can get a fresh mail.
  expect((await api.post(`/api/me/emails/${row.id}/primary`, { data: {} })).status()).toBe(400);
  expect((await api.post(`/api/me/emails/${row.id}/resend`, { data: {} })).ok()).toBeTruthy();

  const listed = (await (await api.get("/api/me/emails")).json()) as unknown[];
  expect(listed.length).toBe(1);
  expect((await api.delete(`/api/me/emails/${row.id}`)).status()).toBe(204);
  expect(((await (await api.get("/api/me/emails")).json()) as unknown[]).length).toBe(0);
});

test("an API token cannot touch the account's identity", async () => {
  // P-S3: a workspace-scoped token could add an address, promote it and then
  // reset the password through it. Identity routes are sessions only.
  const { api, email } = await signUp();
  const workspace = await createWorkspace(api);
  const minted = await api.post("/api/me/tokens", {
    data: { name: "scoped", workspaceId: workspace.id },
  });
  expect(minted.ok(), await minted.text()).toBeTruthy();
  const { token } = (await minted.json()) as { token: string };

  const bearer = await pwRequest.newContext({
    baseURL: API_BASE,
    extraHTTPHeaders: { Authorization: `Bearer ${token}` },
  });
  const added = await bearer.post("/api/me/emails", { data: { email: `x-${email}` } });
  expect(added.status()).toBe(403);
  expect((await bearer.get("/api/me/tokens")).status()).toBe(403);
  // The token still works where it was meant to.
  expect((await bearer.get(`/api/workspaces/${workspace.id}/members`)).ok()).toBeTruthy();
  await bearer.dispose();
});

test("avatar: a data-URI image round-trips through the session user", async () => {
  const { api } = await signUp();
  const pixel =
    "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==";
  const updated = await api.post("/api/auth/update-user", {
    data: { image: pixel },
    headers: ORIGIN,
  });
  expect(updated.ok()).toBeTruthy();
  const session = (await (await api.get("/api/auth/get-session")).json()) as {
    user: { image: string | null };
  };
  expect(session.user.image).toBe(pixel);

  const cleared = await api.post("/api/auth/update-user", {
    data: { image: null },
    headers: ORIGIN,
  });
  expect(cleared.ok()).toBeTruthy();
});

test("verify landing rejects bad tokens", async () => {
  const bad = await (await pwRequest.newContext({ baseURL: API_BASE })).get(
    `/api/me/emails/verify?token=${"0".repeat(48)}`,
  );
  expect(bad.status()).toBe(400);
});
