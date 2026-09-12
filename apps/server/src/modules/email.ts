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
