import { expect, test } from "@playwright/test";
import { freshApp } from "./helpers";

/**
 * B32 — open-app passphrase comparison.
 *
 * A passphrase a maker reads out to guests must survive being retyped: a
 * phone that capitalises the first letter, a paste that brings a trailing
 * space. The dead `passphraseSensitive` config key promised the opposite
 * and never did anything; this is the behaviour that replaced it.
 */

test("an open app's passphrase is matched trimmed and case-folded", async ({ browser }) => {
  const { api, workspaceId, appId } = await freshApp();
  const updated = await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { open: true, openPassphrase: "SunFlower2026" },
  });
  expect(updated.ok(), await updated.text()).toBeTruthy();

  const visitor = await browser.newContext(); // no session — a real guest
  const openPath = `/api/open/${workspaceId}/${appId}`;

  // No passphrase at all: refused, and the refusal says what is missing.
  const bare = await visitor.request.get(openPath);
  expect(bare.status()).toBe(401);
  expect(((await bare.json()) as { needsPassphrase: boolean }).needsPassphrase).toBe(true);

  for (const attempt of ["SunFlower2026", "sunflower2026", "SUNFLOWER2026", "  SunFlower2026 "]) {
    const response = await visitor.request.get(
      `${openPath}?passphrase=${encodeURIComponent(attempt)}`,
    );
    expect(response.ok(), `"${attempt}" should have been accepted`).toBeTruthy();
  }

  // Still a gate: a wrong passphrase is still wrong.
  const wrong = await visitor.request.get(`${openPath}?passphrase=daisy2026`);
  expect(wrong.status()).toBe(401);
  await visitor.close();
});
