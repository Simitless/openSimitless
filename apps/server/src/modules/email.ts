import { registry } from "../plugins";

/**
 * Transactional email (legacy emails/server). Delivery is an
 * `EmailTransportPlugin` (M44 Phase 2, `@simitless/email-smtp` by default);
 * this module owns only what every transport shares — the log-only fallback
 * when none is configured, and the `email_log` audit trail.
 * TODO: persist send history (legacy emailhistory/emailsent).
 */
export interface Mail {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export async function sendMail(mail: Mail): Promise<void> {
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
  const transport = registry.emailTransport();
  if (!transport?.isConfigured()) {
    console.log(`[email:log-only] to=${mail.to} subject="${mail.subject}"\n${mail.text}`);
    record("logged");
    return;
  }
  const outcome = await transport.send(mail);
  if (outcome.status === "failed") {
    record("failed", outcome.error);
    throw new Error(outcome.error);
  }
  record(outcome.status);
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
