import type { FastifyInstance } from "fastify";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { controlSchema, createApplicationSchema, dataSchema } from "@simitless/core";
import {
  currentUserId,
  requireRole,
  requireUser,
  requireWorkspaceMember,
} from "../auth/session";
import { controlDb } from "../db/control";
import { dataDbForWorkspace } from "../db/routing";
import { logAction } from "../modules/audit";
import { asAppSmtp, sendViaAppSmtp, verifyAppSmtp } from "../modules/appSmtp";
import { bus } from "../realtime";

const { applications } = dataSchema;

const smtpSchema = z.object({
  host: z.string().max(300),
  port: z.coerce.number().int().min(1).max(65535).default(587),
  user: z.string().max(300).default(""),
  /** Blank keeps the stored password (so the UI never has to echo it). */
  pass: z.string().max(300).default(""),
});

export default async function applicationRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);

  app.get("/workspaces/:workspaceId/applications", async (request) => {
    const { workspaceId } = request.params as { workspaceId: string };
    const { db } = await dataDbForWorkspace(workspaceId);
    return db
      .select()
      .from(applications)
      .where(eq(applications.workspaceId, workspaceId))
      .orderBy(desc(applications.createdAt));
  });

  app.post("/workspaces/:workspaceId/applications", async (request, reply) => {
    const { workspaceId } = request.params as { workspaceId: string };
    const body = createApplicationSchema.parse(request.body);
    const { db } = await dataDbForWorkspace(workspaceId);

    const [application] = await db
      .insert(applications)
      .values({ workspaceId, name: body.name, slug: body.slug })
      .returning();
    if (!application) throw new Error("insert returned no row");

    bus.publish({ scope: "applications", action: "created", workspaceId, id: application.id });
    return reply.code(201).send(application);
  });

  // ---- per-app SMTP (legacy app.smtp): CRM-style emailing as the user ------

  /** Settings without the password (admin+). */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/smtp",
    { preHandler: requireRole("admin") },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const { db } = await dataDbForWorkspace(workspaceId);
      const [application] = await db
        .select({ smtp: applications.smtp })
        .from(applications)
        .where(and(eq(applications.workspaceId, workspaceId), eq(applications.id, appId)))
        .limit(1);
      if (!application) return reply.code(404).send({ error: "application not found" });
      const smtp = asAppSmtp(application.smtp);
      return smtp
        ? { configured: true, host: smtp.host, port: smtp.port, user: smtp.user, hasPassword: smtp.pass !== "" }
        : { configured: false };
    },
  );

  /** Save or clear (empty host) the app's SMTP settings (admin+). */
  app.put(
    "/workspaces/:workspaceId/applications/:appId/smtp",
    { preHandler: requireRole("admin") },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const body = smtpSchema.parse(request.body);
      const { db } = await dataDbForWorkspace(workspaceId);
      const [existing] = await db
        .select({ smtp: applications.smtp })
        .from(applications)
        .where(and(eq(applications.workspaceId, workspaceId), eq(applications.id, appId)))
        .limit(1);
      if (!existing) return reply.code(404).send({ error: "application not found" });

      const next =
        body.host.trim() === ""
          ? null
          : {
              host: body.host.trim(),
              port: body.port,
              user: body.user,
              // Blank password keeps the one already stored.
              pass: body.pass !== "" ? body.pass : (asAppSmtp(existing.smtp)?.pass ?? ""),
            };
      await db
        .update(applications)
        .set({ smtp: next, updatedAt: new Date() })
        .where(and(eq(applications.workspaceId, workspaceId), eq(applications.id, appId)));
      logAction({
        userId: currentUserId(request),
        workspaceId,
        kind: next ? "app.smtp-configured" : "app.smtp-cleared",
        detail: { appId, ...(next ? { host: next.host } : {}) },
      });
      return { configured: next !== null };
    },
  );

  /** Verify the stored settings and send a test email to the current user (admin+). */
  app.post(
    "/workspaces/:workspaceId/applications/:appId/smtp/test",
    { preHandler: requireRole("admin") },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const { db } = await dataDbForWorkspace(workspaceId);
      const [application] = await db
        .select({ name: applications.name, smtp: applications.smtp })
        .from(applications)
        .where(and(eq(applications.workspaceId, workspaceId), eq(applications.id, appId)))
        .limit(1);
      const smtp = application && asAppSmtp(application.smtp);
      if (!smtp) return reply.code(400).send({ error: "no SMTP configured for this app" });

      const [user] = await controlDb
        .select({ name: controlSchema.users.name, email: controlSchema.users.email })
        .from(controlSchema.users)
        .where(eq(controlSchema.users.id, currentUserId(request)))
        .limit(1);
      if (!user) return reply.code(400).send({ error: "user not found" });

      try {
        await verifyAppSmtp(smtp);
        const { sent, errors } = await sendViaAppSmtp(smtp, user, [
          {
            to: user.email,
            subject: `SMTP test — ${application.name}`,
            text: `This test email confirms that "${application.name}" can send emails through ${smtp.host} on your behalf.`,
          },
        ]);
        if (errors.length > 0) return reply.code(502).send({ error: errors[0]?.message });
        return { ok: true, sent };
      } catch (error) {
        return reply
          .code(502)
          .send({ error: error instanceof Error ? error.message : String(error) });
      }
    },
  );
}
