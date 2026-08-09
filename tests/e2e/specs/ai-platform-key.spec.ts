import { expect, test } from "@playwright/test";
import { freshApp, signInAsPlatformAdmin } from "./helpers";

/**
 * R3 — a deployment that provides AI itself.
 *
 * The test server runs with `AI_PROVIDER`/`AI_MODEL`/`AI_API_KEY` set (see
 * `playwright.config.ts`), which is the hosted shape: a new workspace has
 * working AI before anybody has been asked for an API key. Every assertion
 * below is about which configuration is *chosen* and what it reports — the
 * endpoint is a `.invalid` address that cannot resolve, so no completion ever
 * happens and none is needed.
 */

interface AiStatus {
  configured: boolean;
  source: "workspace" | "platform" | "platform-free" | null;
  provider?: string;
  model?: string;
  baseUrl?: string;
  hasKey?: boolean;
}

const statusOf = async (
  api: import("@playwright/test").APIRequestContext,
  workspaceId: string,
): Promise<AiStatus> => {
  const response = await api.get(`/api/workspaces/${workspaceId}/ai`);
  expect(response.ok(), await response.text()).toBeTruthy();
  return (await response.json()) as AiStatus;
};

test("a brand-new workspace has working AI, provided by the platform", async () => {
  const { api, workspaceId } = await freshApp();
  const status = await statusOf(api, workspaceId);

  expect(status.configured, "AI must work without the workspace configuring it").toBe(true);
  // On the free tier, because the test deployment configures one and a new
  // workspace has no plan. `platform-free` is still the platform providing it
  // — the difference from `platform` is which model, and it is reported rather
  // than hidden so a person knows what is answering them.
  expect(status.source).toBe("platform-free");
  expect(status.model).toBe("platform-free-test-model");

  // The operator's endpoint and whether they hold a key are the operator's
  // business. A workspace admin is told AI works, not how it is plumbed —
  // and that holds on either platform tier.
  expect(status.baseUrl).toBe("");
  expect(status.hasKey).toBe(false);
});

test("a workspace's own configuration overrides the platform's", async () => {
  const { api, workspaceId } = await freshApp();
  const saved = await api.put(`/api/workspaces/${workspaceId}/ai`, {
    data: {
      provider: "openai-compatible",
      model: "workspace-test-model",
      baseUrl: "http://workspace-ai.invalid/v1",
      apiKey: "sk-workspace-not-a-real-key",
    },
  });
  expect(saved.ok(), await saved.text()).toBeTruthy();

  const status = await statusOf(api, workspaceId);
  expect(status.source).toBe("workspace");
  expect(status.model).toBe("workspace-test-model");
  expect(status.baseUrl).toBe("http://workspace-ai.invalid/v1");
  expect(status.hasKey).toBe(true);

  // And clearing it falls back to the platform rather than turning AI off —
  // which is what makes "try your own key" a safe thing to do.
  const cleared = await api.delete(`/api/workspaces/${workspaceId}/ai`);
  expect(cleared.status()).toBe(204);
  expect(await statusOf(api, workspaceId)).toMatchObject({
    configured: true,
    source: "platform-free",
    model: "platform-free-test-model",
  });
});

/**
 * The blank-key path, which is where the platform's credential could have
 * leaked into a workspace.
 *
 * `PUT` treats a blank `apiKey` as "keep the stored one" so the UI never has
 * to echo a secret. Resolving "the stored one" through the same lookup the
 * *features* use would have found the PLATFORM's key for a workspace that had
 * none — copying the operator's credential into workspace settings, where a
 * workspace admin could go on using it after the platform rotated or withdrew
 * it. Nothing would have looked wrong: AI would work, on somebody else's key,
 * charged to the operator, outside the operator's control.
 */
test("saving with a blank key does not adopt the platform's", async () => {
  const { api, workspaceId } = await freshApp();
  // Precondition: this workspace has no key of its own, only the platform's.
  expect((await statusOf(api, workspaceId)).source).toBe("platform-free");

  const saved = await api.put(`/api/workspaces/${workspaceId}/ai`, {
    data: {
      provider: "openai-compatible",
      model: "byo-no-key-yet",
      baseUrl: "http://byo.invalid/v1",
      apiKey: "",
    },
  });
  expect(saved.ok(), await saved.text()).toBeTruthy();

  const status = await statusOf(api, workspaceId);
  expect(status.source).toBe("workspace");
  expect(status.model).toBe("byo-no-key-yet");
  expect(status.hasKey, "the platform's key must not have been inherited").toBe(false);
});

test("the admin report says whose key pays, and what it cost", async () => {
  const admin = await signInAsPlatformAdmin();
  const response = await admin.get("/api/admin/ai-usage?days=1");
  expect(response.ok(), await response.text()).toBeTruthy();
  const report = (await response.json()) as {
    platformProvider: { provider: string; model: string } | null;
    totalCost: string;
    budgets: Record<string, number | null>;
    workspaces: { cost: string; costMicrocents: number }[];
  };

  // Without this, the spend column is ambiguous: the same numbers mean "our
  // bill" on a hosted deployment and "our customers' bills" on a BYO-key one.
  expect(report.platformProvider).toEqual({
    provider: "openai-compatible",
    model: "platform-test-model",
  });
  // Money, formatted, present even at zero — a report that omits the column
  // until somebody spends is a report nobody learns to read.
  expect(report.totalCost).toMatch(/^(\$[\d.]+|<\$0\.01)$/);
  expect(report.budgets).toHaveProperty("spendPerDayPerWorkspaceMicrocents");
});
