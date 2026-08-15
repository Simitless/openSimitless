import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { API_BASE, createField, dataOf, freshApp, signUp } from "./helpers";

/**
 * M48 — organisations and roles for portal end-users.
 *
 * The claim under test is the row-level one: with `portalAccess.mode:
 * "org"`, a supplier's staff see their company's records and nobody
 * else's — and an end-user who belongs to NO organisation falls back to
 * their own rows rather than to everybody's, which is the direction this
 * class of bug always goes.
 */

const CONTROL_DB =
  process.env.CONTROL_DATABASE_URL ??
  "postgres://simitless:simitless@localhost:5433/simitless_control";

const portalPath = (workspaceId: string, appId: string) => `/portal/${workspaceId}/${appId}`;

async function markEmailVerified(email: string): Promise<void> {
  const sql = postgres(CONTROL_DB, { onnotice: () => {} });
  try {
    await sql`UPDATE users SET email_verified = true WHERE email = ${email}`;
  } finally {
    await sql.end();
  }
}

/** A verified end-user holding a portal grant, with one record filed. */
async function joinPortal(
  maker: Awaited<ReturnType<typeof freshApp>>,
  tableId: string,
  nameField: string,
  value: string,
) {
  const user = await signUp();
  await markEmailVerified(user.email);
  const claimed = await user.api.post(
    `${API_BASE}/api${portalPath(maker.workspaceId, maker.appId)}/claim`,
    { data: {} },
  );
  expect(claimed.status(), await claimed.text()).toBe(201);
  const filed = await user.api.post(
    `${API_BASE}/api${portalPath(maker.workspaceId, maker.appId)}/entries`,
    { data: { typeId: tableId, data: { [nameField]: value } } },
  );
  expect(filed.ok(), await filed.text()).toBeTruthy();
  return user;
}

test("an organisation shares its records, and an org-less user still sees only their own", async () => {
  const maker = await freshApp();
  const { workspaceId, appId, tableId } = maker;
  const name = await createField(maker.api, workspaceId, appId, tableId, "text", "Name");
  await maker.api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { config: { portalSignup: true } },
  });
  // The table shares by organisation.
  await maker.api.patch(`/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}`, {
    data: { config: { portal: true, portalAccess: { mode: "org" } } },
  });

  const ana = await joinPortal(maker, tableId, name.id, "ana's order");
  const bob = await joinPortal(maker, tableId, name.id, "bob's order");
  const carol = await joinPortal(maker, tableId, name.id, "carol's order");

  // The maker creates one organisation and puts Ana and Bob in it.
  const created = await maker.api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/portal-orgs`,
    { data: { name: "Acme Supplies" } },
  );
  expect(created.status(), await created.text()).toBe(201);
  const orgId = ((await created.json()) as { id: string }).id;
  const users = (await (
    await maker.api.get(`/api/workspaces/${workspaceId}/applications/${appId}/portal-users`)
  ).json()) as { userId: string; email: string }[];
  const idOf = (email: string) => users.find((row) => row.email === email)?.userId ?? "";
  for (const [email, role] of [
    [ana.email, "admin"],
    [bob.email, "member"],
  ] as const) {
    const patched = await maker.api.patch(
      `/api/workspaces/${workspaceId}/applications/${appId}/portal-users/${idOf(email)}`,
      { data: { orgId, role } },
    );
    expect(patched.ok(), await patched.text()).toBeTruthy();
  }

  const namesFor = async (user: Awaited<ReturnType<typeof signUp>>) => {
    const res = await user.api.get(
      `${API_BASE}/api${portalPath(workspaceId, appId)}/entries?typeId=${tableId}`,
    );
    expect(res.ok(), await res.text()).toBeTruthy();
    return ((await res.json()) as { data: Record<string, unknown> }[])
      .map((row) => dataOf(row)[name.id] as string)
      .sort();
  };

  // Ana and Bob share the organisation's records — both of them, not three.
  expect(await namesFor(ana)).toEqual(["ana's order", "bob's order"]);
  expect(await namesFor(bob)).toEqual(["ana's order", "bob's order"]);
  // Carol belongs to no organisation: own rows, NOT everybody's.
  expect(await namesFor(carol)).toEqual(["carol's order"]);
});

test("an org admin sees the roster; a plain member and an outsider do not", async () => {
  const maker = await freshApp();
  const { workspaceId, appId, tableId } = maker;
  const name = await createField(maker.api, workspaceId, appId, tableId, "text", "Name");
  await maker.api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { config: { portalSignup: true } },
  });
  await maker.api.patch(`/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}`, {
    data: { config: { portal: true, portalAccess: { mode: "org" } } },
  });

  const ana = await joinPortal(maker, tableId, name.id, "a");
  const bob = await joinPortal(maker, tableId, name.id, "b");
  const carol = await joinPortal(maker, tableId, name.id, "c");
  const orgId = (
    (await (
      await maker.api.post(`/api/workspaces/${workspaceId}/applications/${appId}/portal-orgs`, {
        data: { name: "Acme" },
      })
    ).json()) as { id: string }
  ).id;
  const users = (await (
    await maker.api.get(`/api/workspaces/${workspaceId}/applications/${appId}/portal-users`)
  ).json()) as { userId: string; email: string }[];
  const idOf = (email: string) => users.find((row) => row.email === email)?.userId ?? "";
  await maker.api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/portal-users/${idOf(ana.email)}`,
    { data: { orgId, role: "admin" } },
  );
  await maker.api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/portal-users/${idOf(bob.email)}`,
    { data: { orgId, role: "member" } },
  );

  const roster = await ana.api.get(`${API_BASE}/api${portalPath(workspaceId, appId)}/org`);
  expect(roster.ok(), await roster.text()).toBeTruthy();
  const body = (await roster.json()) as {
    org: { name: string };
    members: { email: string; role: string }[];
  };
  expect(body.org.name).toBe("Acme");
  expect(body.members.map((member) => member.email).sort()).toEqual([ana.email, bob.email].sort());

  // A member of the same org may READ its records but not its roster: the
  // list of people is a different fact from the records they filed.
  expect((await bob.api.get(`${API_BASE}/api${portalPath(workspaceId, appId)}/org`)).status()).toBe(
    403,
  );
  // Carol is in no organisation at all.
  expect(
    (await carol.api.get(`${API_BASE}/api${portalPath(workspaceId, appId)}/org`)).status(),
  ).toBe(404);
});

test("an organisation from another app cannot be pinned to this app's grant", async () => {
  const first = await freshApp();
  const second = await freshApp();
  await first.api.patch(`/api/workspaces/${first.workspaceId}/applications/${first.appId}`, {
    data: { config: { portalSignup: true } },
  });
  const name = await createField(
    first.api,
    first.workspaceId,
    first.appId,
    first.tableId,
    "text",
    "Name",
  );
  await first.api.patch(
    `/api/workspaces/${first.workspaceId}/applications/${first.appId}/types/${first.tableId}`,
    { data: { config: { portal: true, portalAccess: { mode: "org" } } } },
  );
  const ana = await joinPortal(first, first.tableId, name.id, "a");

  // An org that belongs to the SECOND app — a different portal entirely.
  const foreign = (
    (await (
      await second.api.post(
        `/api/workspaces/${second.workspaceId}/applications/${second.appId}/portal-orgs`,
        { data: { name: "Elsewhere" } },
      )
    ).json()) as { id: string }
  ).id;
  const users = (await (
    await first.api.get(
      `/api/workspaces/${first.workspaceId}/applications/${first.appId}/portal-users`,
    )
  ).json()) as { userId: string; email: string }[];
  const anaId = users.find((row) => row.email === ana.email)?.userId ?? "";
  const refused = await first.api.patch(
    `/api/workspaces/${first.workspaceId}/applications/${first.appId}/portal-users/${anaId}`,
    { data: { orgId: foreign } },
  );
  expect(refused.status(), "one maker's roster must not leak through another's").toBe(422);
});
