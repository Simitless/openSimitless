import { expect, request as pwRequest, test } from "@playwright/test";
import { API_BASE, signUp } from "./helpers";

/**
 * B38 — an agent builds in a guest account, then hands it over.
 *
 * The whole point is the seam: the agent's session and the person's browser are
 * different places, and before this there was no way across. So the assertions
 * that matter are the ones about *who ends up owning what* — and the refusals,
 * because this is a link that grants something and every refusal is a door.
 */

/** A guest, as an agent makes one: no email, no password, no browser. */
async function guestAgent() {
  const api = await pwRequest.newContext({ baseURL: API_BASE });
  const signedIn = await api.post("/api/auth/sign-in/anonymous");
  expect(signedIn.status()).toBe(200);
  const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const workspace = await api.post("/api/workspaces", {
    data: { name: `Built for you ${stamp}`, slug: `built-${stamp}` },
  });
  expect(workspace.status(), await workspace.text()).toBe(201);
  return { api, workspace: (await workspace.json()) as { id: string; name: string } };
}

test("an agent hands a guest-built workspace to a real account", async () => {
  const { api: agent, workspace } = await guestAgent();

  const minted = await agent.post("/api/me/claim-link", { data: {} });
  expect(minted.status(), await minted.text()).toBe(201);
  const { url, expiresInHours } = (await minted.json()) as {
    url: string;
    expiresInHours: number;
  };
  expect(url).toContain("/claim/");
  expect(expiresInHours).toBe(24);
  const token = url.split("/claim/")[1] as string;

  // The offer is readable with no session at all — a person must be able to
  // see what they are accepting before they sign up to accept it.
  const anonymous = await pwRequest.newContext({ baseURL: API_BASE });
  const offer = await anonymous.get(`/api/claim/${token}`);
  expect(offer.status(), "readable by a stranger, on purpose").toBe(200);
  const offered = (await offer.json()) as { workspaces: { id: string; name: string }[] };
  expect(offered.workspaces.map((row) => row.name)).toContain(workspace.name);
  // And it says nothing else about the account it came from.
  expect(JSON.stringify(offered)).not.toContain("email");

  // A real person, signed up the ordinary way, takes it.
  const { api: person } = await signUp();
  const before = (await (await person.get("/api/workspaces")).json()) as { id: string }[];
  expect(before.some((row) => row.id === workspace.id)).toBe(false);

  const redeemed = await person.post(`/api/claim/${token}`, { data: {} });
  expect(redeemed.status(), await redeemed.text()).toBe(200);

  const after = (await (await person.get("/api/workspaces")).json()) as {
    id: string;
    role: string;
  }[];
  const taken = after.find((row) => row.id === workspace.id);
  expect(taken, "the workspace is now theirs").toBeTruthy();
  expect(taken?.role, "and they own it").toBe("owner");

  // The guest keeps nothing — which is what makes leaving the account to the
  // dormancy sweep safe rather than lazy.
  const leftBehind = (await (await agent.get("/api/workspaces")).json()) as { id: string }[];
  expect(leftBehind.some((row) => row.id === workspace.id)).toBe(false);

  await anonymous.dispose();
  await agent.dispose();
  await person.dispose();
});

test("a link is single use", async () => {
  const { api: agent } = await guestAgent();
  const { url } = (await (await agent.post("/api/me/claim-link", { data: {} })).json()) as {
    url: string;
  };
  const token = url.split("/claim/")[1] as string;

  const { api: first } = await signUp();
  expect((await first.post(`/api/claim/${token}`, { data: {} })).status()).toBe(200);

  const { api: second } = await signUp();
  const again = await second.post(`/api/claim/${token}`, { data: {} });
  expect(again.status(), "a used link grants nothing to the next person").toBe(400);
  expect(((await again.json()) as { refusal: string }).refusal).toBe("redeemed");
  await agent.dispose();
});

test("a real account cannot mint one — this is a guest hand-over, not a session", async () => {
  // The line that keeps a leaked API token from becoming account takeover.
  const { api } = await signUp();
  const refused = await api.post("/api/me/claim-link", { data: {} });
  expect(refused.status()).toBe(403);
  expect(((await refused.json()) as { error: string }).error).toContain("guest account");
});

test("a guest cannot receive one either", async () => {
  const { api: agent } = await guestAgent();
  const { url } = (await (await agent.post("/api/me/claim-link", { data: {} })).json()) as {
    url: string;
  };
  const token = url.split("/claim/")[1] as string;

  const other = await pwRequest.newContext({ baseURL: API_BASE });
  await other.post("/api/auth/sign-in/anonymous");
  const refused = await other.post(`/api/claim/${token}`, { data: {} });
  expect(refused.status(), "handing a throwaway to a throwaway helps nobody").toBe(400);
  expect(((await refused.json()) as { refusal: string }).refusal).toBe("guest-receiver");
  await other.dispose();
  await agent.dispose();
});

test("redeeming needs a session — the link alone is not one", async () => {
  const { api: agent } = await guestAgent();
  const { url } = (await (await agent.post("/api/me/claim-link", { data: {} })).json()) as {
    url: string;
  };
  const token = url.split("/claim/")[1] as string;

  const stranger = await pwRequest.newContext({ baseURL: API_BASE });
  expect((await stranger.post(`/api/claim/${token}`, { data: {} })).status()).toBe(401);
  await stranger.dispose();
  await agent.dispose();
});

test("the page shows the offer, then takes it after a signup", async ({ page }) => {
  const { api: agent, workspace } = await guestAgent();
  const { url } = (await (await agent.post("/api/me/claim-link", { data: {} })).json()) as {
    url: string;
  };
  const token = url.split("/claim/")[1] as string;

  await page.goto(`/claim/${token}`);
  // What is on offer, before anybody is asked for anything.
  await expect(page.getByText(workspace.name)).toBeVisible();

  const stamp = Date.now();
  await page.getByPlaceholder(/name/i).first().fill("Claimer");
  await page.getByPlaceholder(/email/i).fill(`claimer-${stamp}@example.com`);
  await page.getByPlaceholder(/password/i).fill("a-strong-password-1");
  await page.getByTestId("terms-checkbox").check();
  await page.getByRole("button", { name: /create account/i }).click();

  await page.getByTestId("claim-accept").click();
  // Landing on the workspace is the proof it moved: the route is
  // member-only, so a stranger would not be looking at its name.
  await expect(page.getByRole("heading", { name: new RegExp(workspace.name, "i") })).toBeVisible();
  await agent.dispose();
});
