import { controlSchema } from "@simitless/core";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { controlDb } from "../db/control";

/**
 * `sendMail`'s observable contract — what it prints, what it writes to
 * `email_log`, and what it throws — first run here against the UNMODIFIED
 * nodemailer-in-`email.ts` implementation (M44 Phase 2 parity: this function
 * was about to move behind an `EmailTransportPlugin`), then again unchanged
 * after the refactor to prove behavioral parity. Nothing exercised this path
 * before; the three call-site behaviors (log-only, sent, failed) had zero
 * test coverage, same gap dashboard widgets had.
 *
 * SMTP configuration is read from `process.env.SMTP_URL` either way — by
 * `../config` before the refactor, by `@simitless/email-smtp` after — so
 * each scenario stubs the env and `resetModules()`s before re-importing
 * `./email`, mirroring `app.rateLimit.test.ts`, and needed no change across
 * the refactor. The `email_log` write is fire-and-forget inside `sendMail`
 * (not awaited), so assertions on it poll with `vi.waitFor`.
 */

const sendMailMock = vi.fn();
const createTransportMock = vi.fn(() => ({ sendMail: sendMailMock }));

vi.mock("nodemailer", () => ({
  default: { createTransport: createTransportMock },
}));

const mail = { to: "jane-sendmail-parity@example.com", subject: "Hi Jane", text: "body text" };

async function freshSendMail() {
  vi.resetModules();
  const mod = await import("./email");
  return mod.sendMail;
}

async function logRows() {
  return controlDb
    .select()
    .from(controlSchema.emailLog)
    .where(eq(controlSchema.emailLog.recipient, mail.to));
}

describe("sendMail (M44 Phase 2 parity)", () => {
  let consoleLogSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    consoleLogSpy = vi.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    consoleLogSpy.mockRestore();
    await controlDb
      .delete(controlSchema.emailLog)
      .where(eq(controlSchema.emailLog.recipient, mail.to));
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
      async () => {
        const rows = await logRows();
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({
          recipient: mail.to,
          subject: mail.subject,
          status: "logged",
        });
      },
      { timeout: 5000 },
    );
  });

  it("with SMTP_URL configured: sends through the transport with EMAIL_FROM, records status sent", async () => {
    vi.stubEnv("SMTP_URL", "smtp://user:pass@localhost:2525");
    vi.stubEnv("EMAIL_FROM", "Test Sender <test@example.com>");
    sendMailMock.mockResolvedValue(undefined);
    const sendMail = await freshSendMail();

    await sendMail(mail);

    expect(createTransportMock).toHaveBeenCalledWith("smtp://user:pass@localhost:2525");
    expect(sendMailMock).toHaveBeenCalledWith({ from: "Test Sender <test@example.com>", ...mail });

    await vi.waitFor(
      async () => {
        const rows = await logRows();
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({
          recipient: mail.to,
          subject: mail.subject,
          status: "sent",
        });
      },
      { timeout: 5000 },
    );
  });

  it("reuses one transport across two sends with the same config (only one createTransport call)", async () => {
    vi.stubEnv("SMTP_URL", "smtp://user:pass@localhost:2525");
    sendMailMock.mockResolvedValue(undefined);
    const sendMail = await freshSendMail();

    await sendMail(mail);
    await sendMail({ ...mail, subject: "Second" });

    expect(createTransportMock).toHaveBeenCalledTimes(1);
    expect(sendMailMock).toHaveBeenCalledTimes(2);

    // Both sends' fire-and-forget log writes must land before afterEach's
    // cleanup runs, or they leak into the next test's row count.
    await vi.waitFor(
      async () => {
        expect(await logRows()).toHaveLength(2);
      },
      { timeout: 5000 },
    );
  });

  it("when the transport rejects: rethrows the error and records status failed with its message", async () => {
    vi.stubEnv("SMTP_URL", "smtp://user:pass@localhost:2525");
    sendMailMock.mockRejectedValue(new Error("connection refused"));
    const sendMail = await freshSendMail();

    await expect(sendMail(mail)).rejects.toThrow("connection refused");

    await vi.waitFor(
      async () => {
        const rows = await logRows();
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({
          recipient: mail.to,
          subject: mail.subject,
          status: "failed",
          error: "connection refused",
        });
      },
      { timeout: 5000 },
    );
  });
});
