import type { EmailAttachment } from "@simitless/plugin-sdk";
import { registry } from "../plugins";

/**
 * Transactional email (legacy emails/server). Delivery is an
 * `EmailTransportPlugin` (M44 Phase 2, `@simitless/email-smtp` by default);
 * this module owns only what every transport shares — the log-only fallback
 * when none is configured, and the `email_log` audit trail.
 * TODO: persist send history (legacy emailhistory/emailsent).
 */
/**
 * Send without making the caller wait for the mail server (B159).
 *
 * For mail sent from inside somebody's request whose answer does not depend
 * on it: the verification link after a sign-up, a reset link, a sign-in
 * link, the warning about a new device. The person gets their answer at
 * once; the mail goes when the server takes it. A failure is already in
 * `email_log` by the time it reaches here (`sendMail` records before it
 * throws), so this only has to keep it out of the request and say so in the
 * server's log.
 *
 * Not for mail whose failure the caller reports back, such as the admin's
 * test send or an invitation the inviter is told was delivered. Those stay
 * awaited, and the transport's own time limits (email-smtp) bound them.
 */
export function sendInBackground(what: string, send: () => Promise<unknown>): void {
  void send().catch((error: unknown) =>
    console.error(
      `[email] ${what} not sent:`,
      error instanceof Error ? error.message : String(error),
    ),
  );
}

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html?: string;
  attachments?: EmailAttachment[];
}

/** Answers `"logged"` when no mail server is set up, so nothing left. */
export async function sendMail(mail: Mail): Promise<"sent" | "logged"> {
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
    if (mail.attachments?.length)
      console.log(`  attached: ${mail.attachments.map((file) => file.filename).join(", ")}`);
    record("logged");
    return "logged";
  }
  const outcome = await transport.send(mail);
  if (outcome.status === "failed") {
    record("failed", outcome.error);
    throw new Error(outcome.error);
  }
  record(outcome.status);
  return outcome.status;
}
