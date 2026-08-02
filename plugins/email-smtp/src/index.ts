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

let transporter: Transporter | null = null;

function getTransporter(): Transporter | null {
  if (!process.env.SMTP_URL) return null;
  if (!transporter) transporter = nodemailer.createTransport(process.env.SMTP_URL);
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
      await transport.sendMail({ from: process.env.EMAIL_FROM || DEFAULT_FROM, ...message });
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
