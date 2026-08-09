import { type APIRequestContext, expect, test } from "@playwright/test";
import { freshApp, signInAsPlatformAdmin } from "./helpers";

/**
 * Which model a workspace gets, and why.
 *
 * COMMERCIAL.md §2.1's largest single lever: the same completion on a small
 * model costs an order of magnitude less, and for these prompts — short,
 * structured, schema-validated — it costs far less quality than you would
 * fear. What makes it a *tier* rather than a downgrade is that paying moves
 * you off it.
 *
 * The test deployment configures both providers and `AI_PAID_PLANS=team,
 * business` (see `playwright.config.ts`). Both endpoints are `.invalid` and
 * cannot resolve: every assertion here is about which configuration is
 * *chosen*, never about a completion.
 */

interface AiStatus {
  configured: boolean;
  source: "workspace" | "platform" | "platform-free" | null;
  model?: string;
  baseUrl?: string;
  hasKey?: boolean;
}

const statusOf = async (api: APIRequestContext, workspaceId: string): Promise<AiStatus> => {
  const response = await api.get(`/api/workspaces/${workspaceId}/ai`);
  expect(response.ok(), await response.text()).toBeTruthy();
  return (await response.json()) as AiStatus;
};

/** Set (or clear) a workspace's plan, as the commercial build would. */
async function setPlan(
  admin: APIRequestContext,
  workspaceId: string,
  plan: string | null,
): Promise<void> {
  const response = await admin.patch(`/api/admin/workspaces/${workspaceId}/quota`, {
    data: { quotaEntries: null, plan },
  });
  expect(response.ok(), `setting the plan failed: ${response.status()}`).toBeTruthy();
}

test("a workspace with no plan is served by the free model", async () => {
  const { api, workspaceId } = await freshApp();
  expect(await statusOf(api, workspaceId)).toMatchObject({
    configured: true,
    source: "platform-free",
    model: "platform-free-test-model",
  });
});

test("putting a workspace on a paid plan moves it to the standard model", async () => {
  const { api, workspaceId } = await freshApp();
  const admin = await signInAsPlatformAdmin();

  await setPlan(admin, workspaceId, "team");
  expect(await statusOf(api, workspaceId)).toMatchObject({
    source: "platform",
    model: "platform-test-model",
  });

  // And it is reversible, because a subscription that lapses has to land
  // somewhere: back on the free model, not on no AI at all.
  await setPlan(admin, workspaceId, null);
  expect(await statusOf(api, workspaceId)).toMatchObject({
    source: "platform-free",
    model: "platform-free-test-model",
  });

  await admin.dispose();
});

test("an unrecognised plan is treated as free, not as paid", async () => {
  // The safe direction for a typo or a plan the commercial build renamed: a
  // workspace lands on the cheap model, never silently on the expensive one.
  const { api, workspaceId } = await freshApp();
  const admin = await signInAsPlatformAdmin();

  await setPlan(admin, workspaceId, "enterprise-plus-typo");
  expect(await statusOf(api, workspaceId)).toMatchObject({ source: "platform-free" });

  await admin.dispose();
});

test("a workspace on its own key is on no tier at all", async () => {
  // BYO-key is the escape valve (§2.5), not a plan. A workspace paying its own
  // provider must not be quietly rerouted to ours by a plan field.
  const { api, workspaceId } = await freshApp();
  const admin = await signInAsPlatformAdmin();
  await setPlan(admin, workspaceId, null); // free tier, if anything

  const saved = await api.put(`/api/workspaces/${workspaceId}/ai`, {
    data: {
      provider: "openai-compatible",
      model: "their-own-model",
      baseUrl: "http://theirs.invalid/v1",
      apiKey: "sk-theirs-not-a-real-key",
    },
  });
  expect(saved.ok(), await saved.text()).toBeTruthy();

  expect(await statusOf(api, workspaceId)).toMatchObject({
    source: "workspace",
    model: "their-own-model",
  });

  await admin.dispose();
});

test("a free-tier admin is told AI works, not how the operator plumbed it", async () => {
  // The redaction has to cover the free tier too. It is still the platform's
  // key and the platform's endpoint, and a workspace admin has no business
  // reading either — the check is "is this config mine", not "is it the
  // expensive one".
  const { api, workspaceId } = await freshApp();
  const status = await statusOf(api, workspaceId);
  expect(status.source).toBe("platform-free");
  expect(status.baseUrl, "the operator's free endpoint must not leak").toBe("");
  expect(status.hasKey, "whether the operator holds a key must not leak").toBe(false);
});
