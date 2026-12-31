import {
  assertPublicHost,
  BlockedDestinationError,
  resolvePublicAddress,
} from "@simitless/connector-http";
import type { EmailAttachment } from "@simitless/plugin-sdk";
import nodemailer from "nodemailer";
import { env } from "../config";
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

/**
 * The ports mail submission actually uses: 25 (relay), 465 (implicit TLS),
 * 587 (submission) and 2525 (the common alternative when 587 is filtered).
 *
 * The host and port are typed by a workspace admin, and "try to talk SMTP to
 * host:port and tell me what happened" is a port scanner with a friendly
 * face — the answer distinguishes closed, filtered and open-with-a-banner.
 * Pinning the port to these four leaves the feature intact and the scanner
 * without a dial.
 */
export const APP_SMTP_PORTS: readonly number[] = [25, 465, 587, 2525];

/**
 * Why these SMTP details cannot be saved, or null when they can.
 *
 * Like the AI base URL check: only a *definite* refusal fails the save — a
 * private literal, a reserved name, a name that resolves privately, or a port
 * outside the four. A host that does not resolve right now is let through;
 * the send resolves again and refuses then.
 */
export async function appSmtpProblem(
  host: string,
  port: number,
  allowPrivate: boolean,
): Promise<string | null> {
  if (allowPrivate) return null;
  if (!APP_SMTP_PORTS.includes(port))
    return `SMTP port must be one of ${APP_SMTP_PORTS.join(", ")}`;
  try {
    await assertPublicHost(host.replace(/^\[|\]$/g, ""));
  } catch (error) {
    if (error instanceof BlockedDestinationError)
      return `SMTP host is not allowed: ${error.message}`;
  }
  return null;
}

/**
 * Where to connect: the host, resolved ONCE and checked, handed to nodemailer
 * as a literal — with the original name kept for TLS (SNI and certificate
 * checks). Giving nodemailer the name instead would have it resolve again,
 * and a rebinding resolver answers the second question differently.
 */
async function connectTarget(
  smtp: AppSmtp,
): Promise<{ host: string; tls?: { servername: string } }> {
  if (env.ALLOW_PRIVATE_TENANT_ENDPOINTS) return { host: smtp.host };
  if (!APP_SMTP_PORTS.includes(smtp.port))
    throw new BlockedDestinationError(`port ${smtp.port} is not an SMTP submission port`);
  const address = await resolvePublicAddress(smtp.host);
  const name = smtp.host.replace(/^\[|\]$/g, "");
  return address === name ? { host: address } : { host: address, tls: { servername: name } };
}

async function buildTransport(smtp: AppSmtp, pooled: boolean) {
  const target = await connectTarget(smtp);
  const base = {
    ...target,
    port: smtp.port,
    secure: smtp.port === 465,
    ...(smtp.user ? { auth: { user: smtp.user, pass: smtp.pass } } : {}),
  };
  // Separate calls: nodemailer's pooled options are a distinct overload.
  return pooled
    ? nodemailer.createTransport({ ...base, pool: true })
    : nodemailer.createTransport(base);
}

/**
 * What the person testing their settings is told when they do not work.
 *
 * Coarse on purpose. nodemailer's own message carries the far end's words —
 * a greeting banner, "connect ECONNREFUSED 10.0.0.5:22" — and returning it
 * made the test button a way to read whatever answered on a host:port of the
 * tenant's choosing. The full error goes to the server log.
 */
export function smtpFailureMessage(error: unknown): string {
  if (error instanceof BlockedDestinationError)
    return `SMTP details could not be validated: ${error.message}`;
  const code = (error as { code?: unknown })?.code;
  if (code === "EAUTH")
    return "SMTP details could not be validated: the server rejected the username or password";
  return "SMTP details could not be validated: could not connect to the SMTP server — check the host, port and credentials";
}

/** Throws with a friendly message when the SMTP details don't check out. */
export async function verifyAppSmtp(smtp: AppSmtp): Promise<void> {
  let transport: Awaited<ReturnType<typeof buildTransport>> | null = null;
  try {
    transport = await buildTransport(smtp, false);
    await transport.verify();
  } catch (error) {
    console.warn(
      `[app-smtp] verify failed for ${smtp.host}:${smtp.port}: ${error instanceof Error ? error.message : String(error)}`,
    );
    throw new Error(smtpFailureMessage(error));
  } finally {
    transport?.close();
  }
}

export interface AppMail {
  to: string;
  subject: string;
  text: string;
  html?: string;
  /** Read when this message's turn comes (B166); a throw fails it alone. */
  attachments?: () => Promise<EmailAttachment[]>;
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
): Promise<{ sent: number; errors: { to: string; message: string; index: number }[] }> {
  await verifyAppSmtp(smtp);
  const transport = await buildTransport(smtp, mails.length > 1);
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
  /** `index` is the message's place in `mails`: two can go to one address. */
  const errors: { to: string; message: string; index: number }[] = [];
  try {
    for (const [index, mail] of mails.entries()) {
      try {
        const { attachments, ...message } = mail;
        await transport.sendMail({
          from,
          replyTo: sender.email,
          ...message,
          ...(attachments
            ? {
                attachments: (await attachments()).map((file) => ({
                  ...file,
                  content: Buffer.from(file.content),
                })),
              }
            : {}),
        });
        record(mail, "sent-app-smtp");
        sent++;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        record(mail, "failed", message);
        errors.push({ to: mail.to, message, index });
      }
      await new Promise((resolve) => setTimeout(resolve, RATE_DELAY_MS));
    }
  } finally {
    transport.close();
  }
  return { sent, errors };
}
