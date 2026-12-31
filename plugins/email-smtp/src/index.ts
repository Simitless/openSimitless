import type { EmailTransportPlugin } from "@simitless/plugin-sdk";
import { definePlugin } from "@simitless/plugin-sdk";
import nodemailer, { type Transporter } from "nodemailer";

/**
 * The platform's built-in email transport (M44 Phase 2): SMTP via
 * nodemailer, reading its own `SMTP_URL`/`EMAIL_FROM` from the process
 * environment rather than the host's typed config — a third-party
 * transport (SES, Mailgun, Postmark) would need its own distinct
 * credentials regardless, so there is no single "email config" shape for
 * the host to own on a plugin's behalf.
 */

const DEFAULT_FROM = "Simitless <no-reply@localhost>";

/**
 * How long a send may wait on the mail server (B159).
 *
 * nodemailer's own defaults are two minutes to connect, thirty seconds for
 * the greeting and ten minutes of silence on an open socket. Those suit a
 * batch job. They do not suit a person waiting on a sign-up: the day ws4
 * could not reach its SMTP server, every sign-up, new-device sign-in and
 * reset on simitless.com hung for exactly two minutes. A server that has not
 * answered in ten seconds is not going to, and the send is recorded as
 * failed rather than left hanging.
 *
 * Defaults, not limits: `SMTP_URL`'s query wins (`?connectionTimeout=…`),
 * because nodemailer merges the URL over these options. A relay that is
 * genuinely slow can be given longer without a release.
 */
export const SMTP_TIMEOUTS = {
  connectionTimeout: 10_000,
  greetingTimeout: 10_000,
  socketTimeout: 30_000,
} as const;

let transporter: Transporter | null = null;

function getTransporter(): Transporter | null {
  if (!process.env.SMTP_URL) return null;
  if (!transporter)
    transporter = nodemailer.createTransport({ url: process.env.SMTP_URL, ...SMTP_TIMEOUTS });
  return transporter;
}

const smtp: EmailTransportPlugin = {
  kind: "smtp",
  label: "SMTP",
  isConfigured() {
    return Boolean(process.env.SMTP_URL);
  },
  async send(message) {
    const transport = getTransporter();
    if (!transport) return { status: "logged" };
    try {
      await transport.sendMail({
        from: process.env.EMAIL_FROM || DEFAULT_FROM,
        ...message,
        attachments: message.attachments?.map((file) => ({
          ...file,
          content: Buffer.from(file.content),
        })),
      });
      return { status: "sent" };
    } catch (error) {
      return { status: "failed", error: error instanceof Error ? error.message : String(error) };
    }
  },
};

export default definePlugin({
  name: "@simitless/email-smtp",
  version: "0.1.0",
  emailTransports: [smtp],
});
