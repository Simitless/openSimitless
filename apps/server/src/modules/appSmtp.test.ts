import { describe, expect, it } from "vitest";
import {
  APP_SMTP_PORTS,
  appSmtpProblem,
  asAppSmtp,
  smtpFailureMessage,
  verifyAppSmtp,
} from "./appSmtp";

describe("asAppSmtp (M22 per-app SMTP settings)", () => {
  it("parses complete settings", () => {
    expect(asAppSmtp({ host: "smtp.example.com", port: 587, user: "u", pass: "p" })).toEqual({
      host: "smtp.example.com",
      port: 587,
      user: "u",
      pass: "p",
    });
  });

  it("coerces string ports and defaults missing credentials", () => {
    expect(asAppSmtp({ host: "smtp.example.com", port: "465" })).toEqual({
      host: "smtp.example.com",
      port: 465,
      user: "",
      pass: "",
    });
  });

  it("rejects unusable values", () => {
    expect(asAppSmtp(null)).toBeNull();
    expect(asAppSmtp("smtp.example.com")).toBeNull();
    expect(asAppSmtp({ host: "", port: 587 })).toBeNull();
    expect(asAppSmtp({ host: "smtp.example.com", port: 0 })).toBeNull();
    expect(asAppSmtp({ host: "smtp.example.com", port: "not-a-port" })).toBeNull();
  });
});

/**
 * P-S8 — the per-app SMTP host and port are typed by a workspace admin, and
 * "verify these SMTP details" against a host:port of their choosing used to be
 * an internal port scanner that read back whatever answered.
 */
describe("appSmtpProblem (the save-time check)", () => {
  it("refuses ports other than the four mail submission uses", async () => {
    for (const port of [22, 80, 443, 5432, 6379, 1025]) {
      expect(await appSmtpProblem("smtp.invalid", port, false), String(port)).toMatch(/port/);
    }
    for (const port of APP_SMTP_PORTS) {
      expect(await appSmtpProblem("smtp.invalid", port, false), String(port)).toBeNull();
    }
  });

  it("refuses private, loopback and reserved hosts", async () => {
    for (const host of [
      "127.0.0.1",
      "10.0.0.5",
      "169.254.169.254",
      "localhost",
      "mail.internal",
      "::1",
      "[::1]",
    ]) {
      expect(await appSmtpProblem(host, 587, false), host).toMatch(/not allowed/);
    }
  });

  it("lets through a host that does not resolve right now — the send re-checks", async () => {
    expect(await appSmtpProblem("smtp.invalid", 587, false)).toBeNull();
  });

  it("lets an operator who opted in use a private relay on any port", async () => {
    expect(await appSmtpProblem("10.0.0.5", 1025, true)).toBeNull();
  });
});

describe("smtpFailureMessage", () => {
  it("never carries the far end's words", () => {
    const banner = Object.assign(new Error("Greeting never received: SSH-2.0-OpenSSH_9.6"), {
      code: "EPROTOCOL",
    });
    const refused = Object.assign(new Error("connect ECONNREFUSED 10.0.0.5:6379"), {
      code: "ESOCKET",
    });
    for (const error of [banner, refused]) {
      const message = smtpFailureMessage(error);
      expect(message).not.toMatch(/SSH|ECONNREFUSED|10\.0\.0\.5/);
      expect(message).toMatch(/could not connect/);
    }
  });

  it("still tells a bad password from a bad host", () => {
    expect(smtpFailureMessage(Object.assign(new Error("535 nope"), { code: "EAUTH" }))).toMatch(
      /username or password/,
    );
  });
});

describe("verifyAppSmtp", () => {
  it("refuses a private host before connecting, with a message that says why", async () => {
    await expect(
      verifyAppSmtp({ host: "127.0.0.1", port: 25, user: "", pass: "" }),
    ).rejects.toThrow(/not allowed/);
  });

  it("refuses a non-SMTP port on a stored config that predates the check", async () => {
    await expect(
      verifyAppSmtp({ host: "8.8.8.8", port: 6379, user: "", pass: "" }),
    ).rejects.toThrow(/not an SMTP submission port/);
  });
});
