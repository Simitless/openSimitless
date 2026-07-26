import nodemailer from "nodemailer";
import { decryptIfEncrypted } from "./credentials";

/**
 * Per-application SMTP (legacy app.smtp): the workspace's own mail server,
 * used to email records CRM-style on the sender's behalf. Distinct from the
 * platform transport in email.ts, which handles transactional mail.
 */
export interface AppSmtp {
  host: string;
  port: number;
  user: string;
  pass: string;
}

export function asAppSmtp(value: unknown): AppSmtp | null {
  const candidate = (value ?? null) as Record<string, unknown> | null;
  if (!candidate || typeof candidate !== "object") return null;
  if (typeof candidate.host !== "string" || candidate.host === "") return null;
  const port = Number(candidate.port);
  if (!Number.isFinite(port) || port <= 0) return null;
  return {
    host: candidate.host,
    port,
    user: typeof candidate.user === "string" ? candidate.user : "",
    // Encrypted at rest since the credential store landed; rows saved before
    // then hold plaintext and pass through unchanged (re-encrypted on next
    // save). The API never returns the password either way.
    pass: typeof candidate.pass === "string" ? decryptIfEncrypted(candidate.pass) : "",
  };
}

function buildTransport(smtp: AppSmtp, pooled: boolean) {
  const base = {
    host: smtp.host,
    port: smtp.port,
    secure: smtp.port === 465,
    ...(smtp.user ? { auth: { user: smtp.user, pass: smtp.pass } } : {}),
  };
  // Separate calls: nodemailer's pooled options are a distinct overload.
  return pooled
    ? nodemailer.createTransport({ ...base, pool: true })
    : nodemailer.createTransport(base);
}

/** Throws with a friendly message when the SMTP details don't check out. */
export async function verifyAppSmtp(smtp: AppSmtp): Promise<void> {
  const transport = buildTransport(smtp, false);
  try {
    await transport.verify();
  } catch (error) {
    throw new Error(
      `SMTP details could not be validated: ${error instanceof Error ? error.message : String(error)}`,
    );
  } finally {
    transport.close();
  }
}

export interface AppMail {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

const RATE_DELAY_MS = 50;

/**
 * Send a batch through the app's SMTP with the acting user as the sender.
 * Verifies the transport first, then sends one-by-one (legacy 50ms pacing).
 * Each result is recorded in the control email_log. Returns per-mail errors
 * instead of throwing mid-batch.
 */
export async function sendViaAppSmtp(
  smtp: AppSmtp,
  sender: { name: string; email: string },
  mails: AppMail[],
): Promise<{ sent: number; errors: { to: string; message: string }[] }> {
  await verifyAppSmtp(smtp);
  const transport = buildTransport(smtp, mails.length > 1);
  const from = sender.name ? `${sender.name} <${sender.email}>` : sender.email;

  const record = (mail: AppMail, status: string, error?: string) => {
    void import("../db/control").then(({ controlDb }) =>
      import("@simitless/core").then(({ controlSchema }) =>
        controlDb
          .insert(controlSchema.emailLog)
          .values({ recipient: mail.to, subject: mail.subject, status, error })
          .catch(() => {}),
      ),
    );
  };

  let sent = 0;
  const errors: { to: string; message: string }[] = [];
  try {
    for (const mail of mails) {
      try {
        await transport.sendMail({ from, replyTo: sender.email, ...mail });
        record(mail, "sent-app-smtp");
        sent++;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        record(mail, "failed", message);
        errors.push({ to: mail.to, message });
      }
      await new Promise((resolve) => setTimeout(resolve, RATE_DELAY_MS));
    }
  } finally {
    transport.close();
  }
  return { sent, errors };
}
