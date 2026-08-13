import { expect, test } from "@playwright/test";
import { API_BASE, freshApp, signUp } from "./helpers";

/**
 * B6 P2 — SCIM provisioning, driven the way an IdP drives it.
 *
 * The requests below are the ones Entra and Okta actually send, in the order
 * they send them: discovery, then "does this user exist" as a filter, then a
 * create, then a PATCH replacing `active` to deprovision. Nothing here uses
 * a session — the token IS the caller, which is the whole point of the
 * feature and the thing most worth proving end to end.
 *
 * Two assertions carry the design:
 *  - deprovisioning ends the MEMBERSHIP and leaves the ACCOUNT, because an
 *    account belongs to other workspaces and authors records in them;
 *  - a token reaches exactly one workspace, so a directory misconfigured
 *    against the wrong tenant cannot touch anybody else's members.
 */

const scimBase = `${API_BASE}/api/scim/v2`;

/** A fresh address per run: the suite provisions into a shared database. */
let counter = 0;
const freshEmail = () => `scim-${Date.now()}-${++counter}@example.test`;

/** A SCIM client's request: bearer token, SCIM content type, no cookies. */
async function scim(
  request: import("@playwright/test").APIRequestContext,
  method: "get" | "post" | "patch" | "delete",
  path: string,
  token: string,
  body?: unknown,
) {
  return request[method](`${scimBase}${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/scim+json",
    },
    ...(body === undefined ? {} : { data: body }),
  });
}

async function connectionFor(
  api: import("@playwright/test").APIRequestContext,
  workspaceId: string,
  defaultRole = "member",
) {
  const created = await api.post(`${API_BASE}/api/workspaces/${workspaceId}/scim`, {
    data: { name: "Test directory", defaultRole },
  });
  expect(created.status(), await created.text()).toBe(201);
  return (await created.json()) as { id: string; token: string };
}

test("a directory provisions a member, renames them, and deprovisions — account intact", async ({
  request,
}) => {
  const { api, workspaceId } = await freshApp();
  const { token } = await connectionFor(api, workspaceId);
  const email = freshEmail();

  // Discovery: a client will not sync until it has read this.
  const config = await scim(request, "get", "/ServiceProviderConfig", token);
  expect(config.ok(), await config.text()).toBeTruthy();
  expect(config.headers()["content-type"]).toContain("application/scim+json");
  const configBody = (await config.json()) as { patch: { supported: boolean } };
  expect(configBody.patch.supported, "PATCH is how deprovisioning arrives").toBe(true);

  // "Does this user exist?" — always the first thing a create flow asks.
  const before = await scim(
    request,
    "get",
    `/Users?filter=${encodeURIComponent(`userName eq "${email}"`)}`,
    token,
  );
  expect(before.ok(), await before.text()).toBeTruthy();
  expect(((await before.json()) as { totalResults: number }).totalResults).toBe(0);

  // Create.
  const created = await scim(request, "post", "/Users", token, {
    schemas: ["urn:ietf:params:scim:schemas:core:2.0:User"],
    userName: email,
    name: { givenName: "Ada", familyName: "Lovelace" },
    emails: [{ value: email, primary: true }],
    active: true,
  });
  expect(created.status(), await created.text()).toBe(201);
  const user = (await created.json()) as { id: string; userName: string; active: boolean };
  expect(user.userName).toBe(email);
  expect(user.active).toBe(true);
  expect(created.headers().location, "clients follow Location to re-read").toContain(user.id);

  // They are a real member now, visible to the ordinary members API.
  const members = (await (
    await api.get(`${API_BASE}/api/workspaces/${workspaceId}/members`)
  ).json()) as { userId: string; email: string; role: string }[];
  const provisioned = members.find((member) => member.email === email);
  expect(provisioned, "provisioning adds a member the rest of the app can see").toBeTruthy();
  expect(provisioned?.role).toBe("member");

  // Creating the same person twice is a 409, not a duplicate account.
  const again = await scim(request, "post", "/Users", token, { userName: email });
  expect(again.status()).toBe(409);
  expect(((await again.json()) as { scimType: string }).scimType).toBe("uniqueness");

  // A rename arrives as a PATCH too.
  const renamed = await scim(request, "patch", `/Users/${user.id}`, token, {
    schemas: ["urn:ietf:params:scim:api:messages:2.0:PatchOp"],
    Operations: [{ op: "replace", path: "displayName", value: "Ada King" }],
  });
  expect(renamed.ok(), await renamed.text()).toBeTruthy();

  // Deprovision, sent the way Entra sends it: the STRING "False".
  const disabled = await scim(request, "patch", `/Users/${user.id}`, token, {
    schemas: ["urn:ietf:params:scim:api:messages:2.0:PatchOp"],
    Operations: [{ op: "Replace", path: "active", value: "False" }],
  });
  expect(disabled.ok(), await disabled.text()).toBeTruthy();
  expect(((await disabled.json()) as { active: boolean }).active).toBe(false);

  // The membership is gone…
  const after = (await (
    await api.get(`${API_BASE}/api/workspaces/${workspaceId}/members`)
  ).json()) as { email: string }[];
  expect(
    after.some((member) => member.email === email),
    "the membership ended",
  ).toBe(false);

  // …and the ACCOUNT is not, which is the part that matters: it authors
  // records here and may belong to other workspaces entirely.
  const readBack = await scim(request, "get", `/Users/${user.id}`, token);
  expect(readBack.status(), "gone from this workspace's directory view").toBe(404);
  const stillThere = await scim(request, "post", "/Users", token, { userName: email });
  expect(stillThere.status(), "re-provisioning the same person works").toBe(201);
  expect(
    ((await stillThere.json()) as { id: string }).id,
    "and lands in the SAME account, not a second one",
  ).toBe(user.id);
});

test("a SCIM token reaches exactly one workspace, and an unknown token reaches none", async ({
  request,
}) => {
  const mine = await freshApp();
  const theirs = await freshApp();
  const { token } = await connectionFor(mine.api, mine.workspaceId);

  // The token lists my workspace's members and knows nothing of the other's.
  const listed = await scim(request, "get", "/Users", token);
  expect(listed.ok(), await listed.text()).toBeTruthy();
  const emails = ((await listed.json()) as { Resources: { userName: string }[] }).Resources.map(
    (resource) => resource.userName,
  );
  expect(emails).toContain(mine.email);
  expect(emails, "another workspace's members are not this directory's business").not.toContain(
    theirs.email,
  );

  for (const bad of ["scim_not-a-real-token", "sim_wrong-scheme"]) {
    const refused = await scim(request, "get", "/Users", bad);
    expect(refused.status(), bad).toBe(401);
    expect(refused.headers()["www-authenticate"], "tells a client to stop retrying").toBe("Bearer");
  }
});

test("an unreadable filter is refused rather than guessed at", async ({ request }) => {
  const { api, workspaceId } = await freshApp();
  const { token } = await connectionFor(api, workspaceId);
  // A filter we cannot read must not fall back to "everyone": the directory
  // would take the answer at face value and act on the wrong people.
  const refused = await scim(
    request,
    "get",
    `/Users?filter=${encodeURIComponent('emails.value co "example"')}`,
    token,
  );
  expect(refused.status()).toBe(400);
  expect(((await refused.json()) as { scimType: string }).scimType).toBe("invalidFilter");
});

test("only an admin can mint a SCIM token, and revoking one stops the directory", async ({
  request,
}) => {
  const { api, workspaceId } = await freshApp();
  const { id, token } = await connectionFor(api, workspaceId);

  // Works before the revoke…
  expect((await scim(request, "get", "/Users", token)).ok()).toBeTruthy();

  const revoked = await api.delete(`${API_BASE}/api/workspaces/${workspaceId}/scim/${id}`);
  expect(revoked.ok(), await revoked.text()).toBeTruthy();
  expect((await scim(request, "get", "/Users", token)).status(), "…and not after").toBe(401);

  // A stranger cannot mint one against somebody else's workspace.
  const stranger = await signUp();
  const refused = await stranger.api.post(`${API_BASE}/api/workspaces/${workspaceId}/scim`, {
    data: { name: "Not mine", defaultRole: "admin" },
  });
  expect([401, 403, 404]).toContain(refused.status());
});
