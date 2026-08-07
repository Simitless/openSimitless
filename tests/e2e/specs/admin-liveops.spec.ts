import { expect, test } from "@playwright/test";
import { signInAsPlatformAdmin, signUp } from "./helpers";

/**
 * B32 — the admin live-ops screens: server status and sessions.
 *
 * Legacy had `getStats` (cpu/memory/uptime/load/versions) and a sessions list
 * built on its DDP connection registry. The port splits what legacy conflated:
 * a websocket being open and a session existing are different facts here, and
 * the screen reports both rather than one number that means neither.
 */

test("server status reports limits this process could actually hit", async () => {
  const api = await signInAsPlatformAdmin();
  const res = await api.get("/api/admin/server");
  expect(res.ok(), await res.text()).toBeTruthy();

  const status = (await res.json()) as {
    cpu: { utilization: number | null; cores: number; coresSource: string; loadAvg: number[] };
    memory: { limitBytes: number; usedBytes: number; limitSource: string; heapUsedBytes: number };
    uptime: { systemSeconds: number; processSeconds: number };
    versions: { node: string };
  };

  expect(status.memory.limitBytes).toBeGreaterThan(0);
  expect(status.memory.usedBytes).toBeGreaterThan(0);
  expect(status.memory.heapUsedBytes).toBeGreaterThan(0);
  // Whichever source won, the response says which — an operator reading a
  // percentage needs to know what the denominator is.
  expect(["cgroup", "host"]).toContain(status.memory.limitSource);
  expect(["cgroup", "host"]).toContain(status.cpu.coresSource);
  expect(status.cpu.cores).toBeGreaterThan(0);
  expect(status.cpu.loadAvg).toHaveLength(3);
  expect(status.uptime.processSeconds).toBeGreaterThan(0);
  expect(status.versions.node).toMatch(/^\d+\./);

  // Second reading now has a window to average over, so the CPU figure that
  // was null on a cold start becomes a real fraction.
  const second = (await (await api.get("/api/admin/server")).json()) as {
    cpu: { utilization: number | null };
  };
  if (second.cpu.utilization !== null) {
    expect(second.cpu.utilization).toBeGreaterThanOrEqual(0);
    expect(second.cpu.utilization).toBeLessThanOrEqual(1);
  }
});

test("sessions count signed-in and connected as separate populations", async () => {
  const admin = await signInAsPlatformAdmin();
  // A second signed-in account with no socket open — the "away" case, which is
  // exactly what legacy's single connection count could not express.
  const { email } = await signUp();

  const res = await admin.get("/api/admin/sessions");
  expect(res.ok(), await res.text()).toBeTruthy();
  const body = (await res.json()) as {
    counts: {
      connections: number;
      connectedUsers: number;
      multiDevice: number;
      signedIn: number;
      signedInAway: number;
    };
    sessions: { email: string; connections: number; ipAddress: string | null }[];
  };

  expect(body.counts.signedIn).toBeGreaterThanOrEqual(2);
  expect(body.sessions.some((session) => session.email === email)).toBeTruthy();

  // The one who never opened a browser holds no socket.
  const theirs = body.sessions.find((session) => session.email === email);
  expect(theirs?.connections).toBe(0);

  // Away is derived, not stored: it must equal the sessions with no socket.
  const away = body.sessions.filter((session) => session.connections === 0).length;
  expect(body.counts.signedInAway).toBe(away);
  expect(body.counts.connectedUsers).toBeLessThanOrEqual(body.counts.connections);
});

test("an open browser shows up as a connection", async ({ browser }) => {
  const admin = await signInAsPlatformAdmin();
  const { api } = await signUp();

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto("/");
  // The realtime socket connects after the app mounts; poll rather than
  // guessing a delay, since the assertion is "eventually", not "immediately".
  await expect
    .poll(
      async () => {
        const body = (await (await admin.get("/api/admin/sessions")).json()) as {
          counts: { connections: number };
        };
        return body.counts.connections;
      },
      { timeout: 15_000 },
    )
    .toBeGreaterThan(0);

  await context.close();
});

test("both live-ops endpoints refuse a non-admin", async () => {
  const { api } = await signUp();
  expect((await api.get("/api/admin/server")).status()).toBe(403);
  expect((await api.get("/api/admin/sessions")).status()).toBe(403);
});

test("the admin page renders the status cards and the session list", async ({ browser }) => {
  const admin = await signInAsPlatformAdmin();
  const context = await browser.newContext({ storageState: await admin.storageState() });
  const page = await context.newPage();
  await page.goto("/admin");

  await expect(page.getByRole("heading", { name: "Server status" })).toBeVisible();
  await expect(page.getByTestId("server-status")).toBeVisible();
  // Not `exact`: both headings carry a ❔ HelpTip, and a button inside a heading
  // contributes its own accessible name — the heading announces as "Sessions
  // Help about sessions". Matching the exact string would assert the help is
  // absent, which is the opposite of what B32 P2 put there.
  await expect(page.getByRole("heading", { name: "Sessions" })).toBeVisible();
  await expect(page.getByTestId("session-counts")).toBeVisible();
  // The admin is looking at their own session, so the list cannot be empty.
  await expect(page.getByTestId("session-list").locator("tr")).not.toHaveCount(0);

  await context.close();
});
