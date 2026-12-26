import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * `sendMail`'s observable contract — what it prints, what it writes to
 * `email_log`, and what it throws — first run here against the UNMODIFIED
 * nodemailer-in-`email.ts` implementation (M44 Phase 2 parity: this function
 * was about to move behind an `EmailTransportPlugin`), then again unchanged
 * after the refactor to prove behavioral parity. Nothing exercised this path
 * before; the three call-site behaviors (log-only, sent, failed) had zero
 * test coverage, same gap dashboard widgets had.
 *
 * `../db/control` is mocked rather than hit for real: this is a unit test
 * (`pnpm turbo test`'s CI job runs with no database at all — only the
 * separate e2e job provisions Postgres), and no other unit test in this
 * codebase touches `controlDb` directly. SMTP configuration is read from
 * `process.env.SMTP_URL` either way — by `../config` before the refactor, by
 * `@simitless/email-smtp` after — so each scenario stubs the env and
 * `resetModules()`s before re-importing `./email`, mirroring
 * `app.rateLimit.test.ts`, and needed no change across the refactor. The
 * `email_log` write is fire-and-forget inside `sendMail` (not awaited), so
 * assertions on it poll with `vi.waitFor`. That write's `record()` closure
 * still dynamically imports the real `@simitless/core` (only `../db/control`
 * is mocked — `controlSchema.emailLog` itself is just passed through, opaque
 * to the mock), and `resetModules()` before every test forces a cold
 * re-import of that large package each time. Harmless locally, but a loaded
 * CI runner needs real headroom for it — both the `vi.waitFor` timeout and
 * each test's own timeout are raised well past vitest's 5s default so green
 * doesn't depend on how busy the runner is (same reasoning as this package's
 * `vitest.config.ts` `hookTimeout`).
 */

const sendMailMock = vi.fn();
const createTransportMock = vi.fn(() => ({ sendMail: sendMailMock }));

vi.mock("nodemailer", () => ({
  default: { createTransport: createTransportMock },
}));

const insertedRows: Record<string, unknown>[] = [];
const valuesMock = vi.fn((row: Record<string, unknown>) => {
  insertedRows.push(row);
  return Promise.resolve();
});
const insertMock = vi.fn(() => ({ values: valuesMock }));

vi.mock("../db/control", () => ({
  controlDb: { insert: insertMock },
}));

const mail = { to: "jane-sendmail-parity@example.com", subject: "Hi Jane", text: "body text" };

async function freshSendMail() {
  vi.resetModules();
  const mod = await import("./email");
  return mod.sendMail;
}

describe("sendMail (M44 Phase 2 parity)", () => {
  let consoleLogSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    insertedRows.length = 0;
    consoleLogSpy = vi.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    consoleLogSpy.mockRestore();
  });

  it("without SMTP_URL: never touches the transport, logs to the console, records status logged", async () => {
    vi.stubEnv("SMTP_URL", "");
    const sendMail = await freshSendMail();

    await sendMail(mail);

    expect(createTransportMock).not.toHaveBeenCalled();
    expect(sendMailMock).not.toHaveBeenCalled();
    expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining(mail.to));
    expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining(mail.subject));

    await vi.waitFor(
      () => {
        expect(insertedRows).toHaveLength(1);
        expect(insertedRows[0]).toMatchObject({
          recipient: mail.to,
          subject: mail.subject,
          status: "logged",
        });
      },
      { timeout: 15000 },
    );
  }, 20000);

  it("with SMTP_URL configured: sends through the transport with EMAIL_FROM, records status sent", async () => {
    vi.stubEnv("SMTP_URL", "smtp://user:pass@localhost:2525");
    vi.stubEnv("EMAIL_FROM", "Test Sender <test@example.com>");
    sendMailMock.mockResolvedValue(undefined);
    const sendMail = await freshSendMail();

    await sendMail(mail);

    // B159 — the URL, with the transport's time limits beside it.
    expect(createTransportMock).toHaveBeenCalledWith(
      expect.objectContaining({ url: "smtp://user:pass@localhost:2525" }),
    );
    expect(sendMailMock).toHaveBeenCalledWith({ from: "Test Sender <test@example.com>", ...mail });

    await vi.waitFor(
      () => {
        expect(insertedRows).toHaveLength(1);
        expect(insertedRows[0]).toMatchObject({
          recipient: mail.to,
          subject: mail.subject,
          status: "sent",
        });
      },
      { timeout: 15000 },
    );
  }, 20000);

  it("reuses one transport across two sends with the same config (only one createTransport call)", async () => {
    vi.stubEnv("SMTP_URL", "smtp://user:pass@localhost:2525");
    sendMailMock.mockResolvedValue(undefined);
    const sendMail = await freshSendMail();

    await sendMail(mail);
    await sendMail({ ...mail, subject: "Second" });

    expect(createTransportMock).toHaveBeenCalledTimes(1);
    expect(sendMailMock).toHaveBeenCalledTimes(2);
    await vi.waitFor(
      () => {
        expect(insertedRows).toHaveLength(2);
      },
      { timeout: 15000 },
    );
  }, 20000);

  it("when the transport rejects: rethrows the error and records status failed with its message", async () => {
    vi.stubEnv("SMTP_URL", "smtp://user:pass@localhost:2525");
    sendMailMock.mockRejectedValue(new Error("connection refused"));
    const sendMail = await freshSendMail();

    await expect(sendMail(mail)).rejects.toThrow("connection refused");

    await vi.waitFor(
      () => {
        expect(insertedRows).toHaveLength(1);
        expect(insertedRows[0]).toMatchObject({
          recipient: mail.to,
          subject: mail.subject,
          status: "failed",
          error: "connection refused",
        });
      },
      { timeout: 15000 },
    );
  }, 20000);
});
