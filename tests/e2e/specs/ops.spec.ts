import { expect, request as pwRequest, test } from "@playwright/test";
import { API_BASE, signUp } from "./helpers";

/**
 * B26 ops surfaces. The admin screens themselves need ADMIN_EMAILS (unset
 * in the e2e server), so what is assertable here is the contract around
 * them: health carries the build identity the update banner polls, and the
 * new admin endpoints refuse non-admins.
 */

test("health exposes the build identity for the update check", async () => {
  const res = await (await pwRequest.newContext({ baseURL: API_BASE })).get("/api/health");
  expect(res.ok()).toBeTruthy();
  const health = (await res.json()) as Record<string, unknown>;
  expect(health).toHaveProperty("version");
  expect(health).toHaveProperty("sha");
});

test("error-log and webhook-log endpoints are platform-admin only", async () => {
  const { api } = await signUp();
  expect((await api.get("/api/admin/errors")).status()).toBe(403);
  expect((await api.delete("/api/admin/errors")).status()).toBe(403);
  expect((await api.get("/api/admin/webhook-logs")).status()).toBe(403);
});
