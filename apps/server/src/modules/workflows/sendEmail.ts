import { controlSchema, dataSchema } from "@simitless/core";
import { and, eq, sql } from "drizzle-orm";
import { controlDb } from "../../db/control";
import type { DataDb } from "../../db/routing";
import { registry } from "../../plugins";
import { asAppSmtp, sendViaAppSmtp } from "../appSmtp";
import { sendMail } from "../email";
import { fillTemplate } from "../entries/emailTemplate";
import type { FieldRow } from "../entries/validate";
import { recordEntryEmails } from "../entryEmails";
import { filesOf, readMailFiles } from "../mailAttachments";
import type { WorkflowContext } from "./engine";

/**
 * B167 — the email a workflow step sends.
 *
 * **Who it is from.** A workflow runs with nobody there, so with the app's own
 * mail server it goes out as the person who made the workflow, who is the one
 * a customer's reply should reach.
 *
 * **Who it may go to.** Without the app's own server the only one left is the
 * platform's, and a workflow can send a thousand messages a run on a schedule.
 * On a shared host that is everybody's sending reputation in the hands of any
 * workspace, so the platform's server carries a workflow's email only to the
 * workspace's own people. That covers "tell the team"; writing to customers
 * needs the mail server they already get mail from.
 */
export async function sendWorkflowEmail(
  db: DataDb,
  input: {
    context: WorkflowContext;
    workflowId: string;
    mail: { to: string; subject: string; body: string; fileFieldIds?: string[] };
    fields: FieldRow[];
    zone: string;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { context, mail, fields, zone } = input;
  const { workspaceId, appId, data } = context;
  // A trigger's own values ({{now}}) are not fields; put in first, as text.
  const fill = (template: string) =>
    fillTemplate(
      template.replaceAll(/\{\{\s*now\s*\}\}/g, () => String(data.now ?? "")),
      fields,
      data,
      registry,
      zone,
    );
  const to = fill(mail.to).trim();
  // One address. A comma would make one message to several, each seeing the
  // others, out of whatever somebody typed into a record.
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+$/.test(to))
    return { ok: false, error: to ? `"${to}" is not an email address` : "the address is empty" };
  const subject = fill(mail.subject);
  const text = fill(mail.body);
  const files = filesOf([data], mail.fileFieldIds ?? []);
  const read = () => readMailFiles(workspaceId, files);

  /**
   * B168: on the record's timeline, a refused one included. That is the only
   * place somebody looking at the record can see that a reminder never left.
   */
  const kept = async (
    result: { ok: true } | { ok: false; error: string },
    status: "sent" | "logged" = "sent",
  ) => {
    if (context.entryId)
      await recordEntryEmails(
        db,
        { workspaceId, appId, typeId: context.typeId, sentBy: input.workflowId },
        [
          {
            entryIds: [context.entryId],
            recipient: to,
            subject,
            body: text,
            files: files.map((file) => file.name),
            ...(result.ok ? { status } : { status: "failed" as const, error: result.error }),
          },
        ],
      );
    return result;
  };

  try {
    const [application] = await db
      .select({ smtp: dataSchema.applications.smtp })
      .from(dataSchema.applications)
      .where(
        and(
          eq(dataSchema.applications.workspaceId, workspaceId),
          eq(dataSchema.applications.id, appId),
        ),
      )
      .limit(1);
    const smtp = asAppSmtp(application?.smtp);
    if (smtp) {
      const [workflow] = await db
        .select({ createdBy: dataSchema.workflows.createdBy })
        .from(dataSchema.workflows)
        .where(eq(dataSchema.workflows.id, input.workflowId))
        .limit(1);
      const [author] = workflow?.createdBy
        ? await controlDb
            .select({ name: controlSchema.users.name, email: controlSchema.users.email })
            .from(controlSchema.users)
            .where(eq(controlSchema.users.id, workflow.createdBy))
            .limit(1)
        : [];
      const sender = author ?? (smtp.user.includes("@") ? { name: "", email: smtp.user } : null);
      if (!sender)
        return kept({ ok: false, error: "the workflow's author is gone — save it again" });
      const { errors } = await sendViaAppSmtp(smtp, sender, [
        { to, subject, text, ...(files.length > 0 ? { attachments: read } : {}) },
      ]);
      return kept(errors[0] ? { ok: false, error: errors[0].message } : { ok: true });
    }

    const [member] = await controlDb
      .select({ id: controlSchema.users.id })
      .from(controlSchema.workspaceMembers)
      .innerJoin(
        controlSchema.users,
        eq(controlSchema.users.id, controlSchema.workspaceMembers.userId),
      )
      .where(
        and(
          eq(controlSchema.workspaceMembers.workspaceId, workspaceId),
          sql`lower(${controlSchema.users.email}) = ${to.toLowerCase()}`,
        ),
      )
      .limit(1);
    if (!member)
      return kept({
        ok: false,
        error: `${to} is not in this workspace — writing to anybody else needs the app's own mail server (app settings)`,
      });
    const status = await sendMail({
      to,
      subject,
      text,
      ...(files.length > 0 ? { attachments: await read() } : {}),
    });
    return kept({ ok: true }, status);
  } catch (error) {
    return kept({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
}
