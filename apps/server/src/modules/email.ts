import nodemailer, { type Transporter } from "nodemailer";
import { env } from "../config";

/**
 * Transactional email (legacy emails/server). SMTP_URL configures a real
 * transport (smtp://user:pass@host:587); without it, emails are logged —
 * fine for development and for self-hosters who haven't set up email yet.
 * TODO: persist send history (legacy emailhistory/emailsent).
 */
let transporter: Transporter | null = null;

function getTransporter(): Transporter | null {
  if (!env.SMTP_URL) return null;
  if (!transporter) transporter = nodemailer.createTransport(env.SMTP_URL);
  return transporter;
}

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export async function sendMail(mail: Mail): Promise<void> {
  const transport = getTransporter();
  const record = (status: string, error?: string) => {
    void import("../db/control").then(({ controlDb }) =>
      import("@simitless/core").then(({ controlSchema }) =>
        controlDb
          .insert(controlSchema.emailLog)
          .values({ recipient: mail.to, subject: mail.subject, status, error })
          .catch(() => {}),
      ),
    );
  };
  if (!transport) {
    console.log(`[email:log-only] to=${mail.to} subject="${mail.subject}"\n${mail.text}`);
    record("logged");
    return;
  }
  try {
    await transport.sendMail({ from: env.EMAIL_FROM, ...mail });
    record("sent");
  } catch (error) {
    record("failed", error instanceof Error ? error.message : String(error));
    throw error;
  }
}

export function invitationEmail(input: {
  to: string;
  workspaceName: string;
  inviterName: string;
  acceptUrl: string;
}): Mail {
  const subject = `${input.inviterName} invited you to "${input.workspaceName}" on Simitless`;
  const text = `${input.inviterName} invited you to join the workspace "${input.workspaceName}".\n\nAccept the invitation: ${input.acceptUrl}\n\nIf you don't have an account yet, you can create one with this email address.`;
  const html = `<p>${input.inviterName} invited you to join the workspace <strong>${input.workspaceName}</strong>.</p><p><a href="${input.acceptUrl}">Accept the invitation</a></p><p>If you don't have an account yet, you can create one with this email address.</p>`;
  return { to: input.to, subject, text, html };
}
