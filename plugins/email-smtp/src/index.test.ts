import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sendMailMock = vi.fn();
const createTransportMock = vi.fn(() => ({ sendMail: sendMailMock }));

vi.mock("nodemailer", () => ({
  default: { createTransport: createTransportMock },
}));

async function freshPlugin() {
  vi.resetModules();
  const mod = await import("./index");
  return mod.default.emailTransports![0]!;
}

describe("@simitless/email-smtp", () => {
  const message = { to: "jane@example.com", subject: "Hi", text: "body" };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("isConfigured is false without SMTP_URL and true with it", async () => {
    vi.stubEnv("SMTP_URL", "");
    const unconfigured = await freshPlugin();
    expect(unconfigured.isConfigured()).toBe(false);

    vi.stubEnv("SMTP_URL", "smtp://user:pass@localhost:2525");
    const configured = await freshPlugin();
    expect(configured.isConfigured()).toBe(true);
  });

  it("send() without SMTP_URL never touches the transport and reports logged", async () => {
    vi.stubEnv("SMTP_URL", "");
    const smtp = await freshPlugin();

    const outcome = await smtp.send(message);

    expect(createTransportMock).not.toHaveBeenCalled();
    expect(outcome).toEqual({ status: "logged" });
  });

  it("send() with SMTP_URL delivers through nodemailer with EMAIL_FROM and reports sent", async () => {
    vi.stubEnv("SMTP_URL", "smtp://user:pass@localhost:2525");
    vi.stubEnv("EMAIL_FROM", "Test Sender <test@example.com>");
    sendMailMock.mockResolvedValue(undefined);
    const smtp = await freshPlugin();

    const outcome = await smtp.send(message);

    expect(createTransportMock).toHaveBeenCalledWith({
      url: "smtp://user:pass@localhost:2525",
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 30_000,
    });
    expect(sendMailMock).toHaveBeenCalledWith({
      from: "Test Sender <test@example.com>",
      ...message,
    });
    expect(outcome).toEqual({ status: "sent" });
  });

  it("send() falls back to a default From when EMAIL_FROM is unset", async () => {
    vi.stubEnv("SMTP_URL", "smtp://user:pass@localhost:2525");
    vi.stubEnv("EMAIL_FROM", "");
    sendMailMock.mockResolvedValue(undefined);
    const smtp = await freshPlugin();

    await smtp.send(message);

    expect(sendMailMock).toHaveBeenCalledWith(
      expect.objectContaining({ from: "Simitless <no-reply@localhost>" }),
    );
  });

  it("send() reports failed with the error message when the transport rejects", async () => {
    vi.stubEnv("SMTP_URL", "smtp://user:pass@localhost:2525");
    sendMailMock.mockRejectedValue(new Error("connection refused"));
    const smtp = await freshPlugin();

    const outcome = await smtp.send(message);

    expect(outcome).toEqual({ status: "failed", error: "connection refused" });
  });

  it("reuses one transport across two sends with the same config", async () => {
    vi.stubEnv("SMTP_URL", "smtp://user:pass@localhost:2525");
    sendMailMock.mockResolvedValue(undefined);
    const smtp = await freshPlugin();

    await smtp.send(message);
    await smtp.send({ ...message, subject: "Second" });

    expect(createTransportMock).toHaveBeenCalledTimes(1);
    expect(sendMailMock).toHaveBeenCalledTimes(2);
  });
});
