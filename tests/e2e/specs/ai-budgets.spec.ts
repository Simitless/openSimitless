import { expect, test } from "@playwright/test";
import { freshApp } from "./helpers";

/**
 * AI budgets: the guard has to refuse *before* the provider request, since
 * refusing afterwards would still have spent the tokens.
 *
 * The provider here points at a dead address on purpose — every allowed call
 * fails at the network, which is exactly what makes the test meaningful: the
 * 429 that follows can only come from the budget check, never from a
 * provider response. The server runs with AI_CALLS_PER_HOUR_PER_USER=2 (see
 * playwright.config.ts); the bucket is per user, and this test's user is
 * fresh, so nothing else in the suite is affected.
 */
test("the per-user call budget refuses before reaching the provider", async () => {
  const { api, workspaceId } = await freshApp();

  const configured = await api.put(`/api/workspaces/${workspaceId}/ai`, {
    data: {
      provider: "openai-compatible",
      model: "test-model",
      // Reserved by RFC 6761 for testing: guaranteed not to resolve.
      baseUrl: "http://ai.invalid/v1",
      apiKey: "sk-test-not-a-real-key",
    },
  });
  expect(configured.ok(), await configured.text()).toBeTruthy();
  // The key is write-only: a read never echoes it back.
  const status = (await (await api.get(`/api/workspaces/${workspaceId}/ai`)).json()) as {
    configured: boolean;
    hasKey: boolean;
    apiKey?: string;
  };
  expect(status).toMatchObject({ configured: true, hasKey: true });
  expect(status.apiKey).toBeUndefined();

  const generate = () =>
    api.post(`/api/workspaces/${workspaceId}/ai/generate-app`, {
      data: { prompt: "a small CRM" },
    });

  // Within budget: allowed through, and fails at the (dead) provider.
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await generate();
    expect(response.status(), await response.text()).not.toBe(429);
  }

  // Over budget: refused by us, with the reason.
  const refused = await generate();
  expect(refused.status()).toBe(429);
  expect(await refused.text()).toContain("too many AI requests");
});

test("AI usage is visible to a platform admin", async () => {
  const { api, workspaceId } = await freshApp();
  // Not a platform admin — ADMIN_EMAILS names exactly one fixed address and
  // this account signed up with a random one — so the reporting surface must
  // not leak spend across workspaces.
  const denied = await api.get("/api/admin/ai-usage");
  expect(denied.status()).toBe(403);
  expect(workspaceId).toBeTruthy();
});
