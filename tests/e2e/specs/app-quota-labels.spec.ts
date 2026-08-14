import { expect, test } from "@playwright/test";
import { createApp, freshApp, signUp, createWorkspace } from "./helpers";

/**
 * App-count usage reporting, label round-trips, and the portal sign-up mode
 * endpoint. The quota LIMITS themselves default to unlimited, so these assert
 * the reporting/plumbing rather than a specific cap — set MAX_APPS_PER_WORKSPACE
 * (or MAX_APPS_PER_USER) in the environment to exercise the refusal path.
 */

test("app-usage reports the count and the quota in force", async () => {
  const { api, workspaceId } = await freshApp();
  const before = await api.get(`/api/workspaces/${workspaceId}/app-usage`);
  expect(before.ok()).toBeTruthy();
  const first = (await before.json()) as { total: number; quota: number };
  expect(first.total).toBeGreaterThanOrEqual(1); // freshApp made one

  await createApp(api, workspaceId);
  const after = await api.get(`/api/workspaces/${workspaceId}/app-usage`);
  const second = (await after.json()) as { total: number; quota: number };
  expect(second.total).toBe(first.total + 1);
  expect(second.quota).toBe(first.quota);
});

test("labels are saved, de-duplicated and survive export/import", async () => {
  const { api, workspaceId, appId } = await freshApp();

  // Duplicates (case-insensitive) and blanks are normalised away on save.
  const saved = await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { labels: ["HR", "hr", "  Client work  ", "   "] },
  });
  expect(saved.ok(), `label save failed: ${saved.status()} ${await saved.text()}`).toBeTruthy();

  const list = await api.get(`/api/workspaces/${workspaceId}/applications`);
  const apps = (await list.json()) as { id: string; labels?: string[] }[];
  const labels = apps.find((a) => a.id === appId)?.labels ?? [];
  expect(labels).toEqual(["HR", "Client work"]);

  // Export carries them; importing the definition creates an app that keeps them.
  const exported = await api.get(`/api/workspaces/${workspaceId}/applications/${appId}/definition`);
  expect(exported.ok()).toBeTruthy();
  const definition = (await exported.json()) as Record<string, unknown>;
  expect(definition.labels).toEqual(["HR", "Client work"]);

  const imported = await api.post(`/api/workspaces/${workspaceId}/applications/import`, {
    data: definition,
  });
  expect(imported.status()).toBe(201);
  const clone = (await imported.json()) as { id: string };
  const after = await api.get(`/api/workspaces/${workspaceId}/applications`);
  const cloned = ((await after.json()) as { id: string; labels?: string[] }[]).find(
    (a) => a.id === clone.id,
  );
  expect(cloned?.labels).toEqual(["HR", "Client work"]);
});

test("portal meta reports which flow is active, and withholds an app with no portal", async () => {
  const { api } = await signUp();
  const ws = await createWorkspace(api);
  const app = await createApp(api, ws.id);

  const res = await api.get(`/api/portal/${ws.id}/${app.id}/meta`);
  expect(res.ok()).toBeTruthy();
  const { mode, social, portal, signup, name } = (await res.json()) as {
    mode: string;
    social: string[];
    portal: boolean;
    signup: boolean;
    name?: string;
  };
  // This app publishes no portal — no sign-up, no exposed table — so it says
  // so and stops there. The name is withheld deliberately: the endpoint is
  // public, and an app nobody was invited to is not something to describe to
  // whoever guessed its id.
  expect(portal, "an app with no portal has no front door").toBe(false);
  expect(signup).toBe(false);
  expect(name, "no name for an app with no portal").toBeUndefined();
  // "verify-email" once SMTP_URL is configured; "instant" (with a UI warning)
  // when it is not — the dev stack has no SMTP, so this is normally "instant".
  expect(["verify-email", "instant"]).toContain(mode);
  // B28: an OAuth button is drawn only for a provider this deployment has
  // credentials for. The dev stack has none, so the portal offers none — which
  // is also the answer every existing deployment gets without changing a thing.
  expect(social, "no credentials, no buttons").toEqual([]);
});
