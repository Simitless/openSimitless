import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { count, desc, eq } from "drizzle-orm";
import { controlSchema, dataSchema } from "@simitless/core";
import { requireUser } from "../auth/session";
import { env } from "../config";
import { controlDb } from "../db/control";
import { allDataDatabaseUrls, dataConnectionFor } from "../db/routing";

const adminEmails = new Set(
  env.ADMIN_EMAILS.split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean),
);

/** Platform admins are configured by email (ADMIN_EMAILS). */
async function requirePlatformAdmin(request: FastifyRequest, reply: FastifyReply) {
  const [user] = await controlDb
    .select({ email: controlSchema.users.email })
    .from(controlSchema.users)
    .where(eq(controlSchema.users.id, request.userId ?? ""))
    .limit(1);
  if (!user || !adminEmails.has(user.email.toLowerCase())) {
    return reply.code(403).send({ error: "platform admin only" });
  }
}

/** Platform administration (legacy admin panel): stats + activity feed. */
export default async function adminRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requirePlatformAdmin);

  app.get("/admin/stats", async () => {
    const [users] = await controlDb.select({ total: count() }).from(controlSchema.users);
    const [workspaces] = await controlDb
      .select({ total: count() })
      .from(controlSchema.workspaces);
    const [emails] = await controlDb.select({ total: count() }).from(controlSchema.emailLog);

    let entriesTotal = 0;
    let applicationsTotal = 0;
    for (const url of await allDataDatabaseUrls()) {
      const { db } = dataConnectionFor(url);
      const [entryCount] = await db.select({ total: count() }).from(dataSchema.entries);
      const [appCount] = await db.select({ total: count() }).from(dataSchema.applications);
      entriesTotal += entryCount?.total ?? 0;
      applicationsTotal += appCount?.total ?? 0;
    }

    return {
      users: users?.total ?? 0,
      workspaces: workspaces?.total ?? 0,
      applications: applicationsTotal,
      entries: entriesTotal,
      emailsSent: emails?.total ?? 0,
      quota: env.MAX_ENTRIES_PER_WORKSPACE || null,
      storage: env.S3_BUCKET ? "s3" : "local",
      locks: env.REDIS_URL ? "redis" : "memory",
      monitoring: env.SENTRY_DSN ? "sentry" : "logs",
    };
  });

  app.get("/admin/activity", async () => {
    const actions = await controlDb
      .select()
      .from(controlSchema.userActions)
      .orderBy(desc(controlSchema.userActions.at))
      .limit(100);
    return actions;
  });

  app.get("/admin/emails", async () => {
    return controlDb
      .select()
      .from(controlSchema.emailLog)
      .orderBy(desc(controlSchema.emailLog.at))
      .limit(100);
  });
}
