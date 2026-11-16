import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, count, desc, eq, gt, gte, inArray, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { controlSchema, dataSchema } from "@simitless/core";
import { adminStanding, parseAdminEmails } from "../auth/platformAdmin";
import { requireUser } from "../auth/session";
import { env } from "../config";
import { controlDb } from "../db/control";
import { forEachWorkspace, readAcrossWorkspaces } from "../db/routing";
import { activationFunnel, activationRow } from "../modules/activation";
import { readinessSummary } from "../modules/readiness";
import { readinessNow } from "../modules/readinessNow";
import { formatMicrocents } from "../modules/ai/pricing";
import { aiUsageByWorkspace } from "../modules/aiUsage";
import { countEntriesAcrossWorkspaces } from "../modules/entries/crossWorkspace";
import { flushEgress, monthStart } from "../modules/egress";
import { schemaCorpus, schemaCorpusSummary } from "../modules/ai/schemaTelemetry";
import { auditWorkspaceStorage, runStorageAudit } from "../modules/storageAudit";

const adminEmails = parseAdminEmails(env.ADMIN_EMAILS);

/**
 * Platform admins are configured by email (ADMIN_EMAILS), and the address has
 * to be verified — see `auth/platformAdmin.ts` for the race that listing alone
 * lost. The unverified refusal names the remedy, because the operator reading
 * it is the one person who can apply it and has no other way to learn it.
 */
async function requirePlatformAdmin(request: FastifyRequest, reply: FastifyReply) {
  const [user] = await controlDb
    .select({
      email: controlSchema.users.email,
      emailVerified: controlSchema.users.emailVerified,
    })
    .from(controlSchema.users)
    .where(eq(controlSchema.users.id, request.userId ?? ""))
    .limit(1);
  const standing = adminStanding(user, adminEmails);
  if (standing === "unverified") {
    return reply.code(403).send({
      error:
        "platform admin only — this address is in ADMIN_EMAILS but not verified yet. Follow the " +
        "verification link in your email, or on the server run `pnpm admin:verify <address>`.",
    });
  }
  if (standing !== "admin") {
    return reply.code(403).send({ error: "platform admin only" });
  }
}

/**
 * Most recent page timings a percentile report reads. Bounded because the table
 * grows with traffic rather than with the platform, and an unbounded read would
 * be fine right up until the day it wasn't.
 */
const SAMPLE_CAP = 50_000;

/** Platform administration (legacy admin panel): stats + activity feed. */
export default async function adminRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requirePlatformAdmin);

  app.get("/admin/stats", async () => {
    const [users] = await controlDb.select({ total: count() }).from(controlSchema.users);
    const [workspaces] = await controlDb.select({ total: count() }).from(controlSchema.workspaces);
    const [emails] = await controlDb.select({ total: count() }).from(controlSchema.emailLog);

    // Read across every workspace in a few statements, not a connection per
    // workspace: on five hundred of them the old loop was 29 seconds, on a
    // page that asks for this beside everything else it shows (B94).
    let entriesTotal = 0;
    for (const total of (await countEntriesAcrossWorkspaces()).values()) entriesTotal += total;
    let applicationsTotal = 0;
    for (const row of await readAcrossWorkspaces<{ total: number }>(
      "applications",
      (from) => `SELECT count(*)::int AS total FROM ${from}`,
    ))
      applicationsTotal += Number(row.total);

    // What the platform is storing, summed off the counter. Snapshotted into
    // platform_stats with everything else, so the trend is answerable later —
    // storage growth is the cost line that creeps rather than spikes, and it
    // is the one nobody has a graph of until they need one.
    const [stored] = await controlDb
      .select({
        bytes: sql<number>`COALESCE(SUM(${controlSchema.workspaceStorage.bytes}), 0)::bigint`,
        objects: sql<number>`COALESCE(SUM(${controlSchema.workspaceStorage.objects}), 0)::bigint`,
      })
      .from(controlSchema.workspaceStorage);

    // Egress this month, platform-wide. Storage is a level and creeps;
    // bandwidth is a flow and arrives — the month-to-date figure is the one
    // that moves when somebody's public app gets linked from somewhere large.
    const [served] = await controlDb
      .select({
        bytes: sql<number>`COALESCE(SUM(${controlSchema.workspaceBandwidth.bytes}), 0)::bigint`,
      })
      .from(controlSchema.workspaceBandwidth)
      .where(gte(controlSchema.workspaceBandwidth.day, monthStart()));

    const stats = {
      users: users?.total ?? 0,
      workspaces: workspaces?.total ?? 0,
      applications: applicationsTotal,
      entries: entriesTotal,
      emailsSent: emails?.total ?? 0,
      storageBytes: Number(stored?.bytes ?? 0),
      storageObjects: Number(stored?.objects ?? 0),
      /** Egress month-to-date, UTC. See OPERATIONS.md §Bandwidth. */
      bandwidthBytesThisMonth: Number(served?.bytes ?? 0),
      quota: env.MAX_ENTRIES_PER_WORKSPACE || null,
      storage: env.S3_BUCKET ? "s3" : "local",
      locks: env.REDIS_URL ? "redis" : "memory",
      monitoring: env.SENTRY_DSN ? "sentry" : "logs",
    };
    // Lazy daily snapshot (legacy computeStatsForDay/platformstats).
    const day = new Date().toISOString().slice(0, 10);
    void controlDb
      .insert(controlSchema.platformStats)
      .values({ day, stats })
      .onConflictDoNothing()
      .catch(() => {});
    return stats;
  });

  /**
   * The activation funnel — who got past which moment (LAUNCH.md §3).
   *
   * Every figure comes from the control plane, in four queries and no scan of
   * a data plane. That is not an optimisation: `user_actions` already records
   * `app.created`, `app.imported` and `entry.created` against the account that
   * did them, so a funnel over it can answer for the people who arrived before
   * anybody thought to measure. A new event stream could not.
   *
   * Bounded to a window because this is a *cohort* question. "How many of
   * everybody who ever signed up built an app" mixes last week's ten with a
   * year of abandoned trials and answers neither.
   */
  app.get("/admin/activation", async (request) => {
    const { days } = request.query as { days?: string };
    const window = Math.min(Math.max(Number(days) || 30, 1), 365);
    const since = new Date(Date.now() - window * 86_400_000);

    // How many accounts the window actually holds, before the cap below. A
    // report that silently returned the newest 500 of 900 would state a
    // percentage computed from a sample and read as a fact about the cohort —
    // and on the instance that needs the cap, it would be wrong by half.
    const [cohort] = await controlDb
      .select({ total: count() })
      .from(controlSchema.users)
      .where(
        and(
          gte(controlSchema.users.createdAt, since),
          or(eq(controlSchema.users.isAnonymous, false), isNull(controlSchema.users.isAnonymous)),
        ),
      );

    const people = await controlDb
      .select({
        userId: controlSchema.users.id,
        email: controlSchema.users.email,
        signedUpAt: controlSchema.users.createdAt,
      })
      .from(controlSchema.users)
      .where(
        and(
          gte(controlSchema.users.createdAt, since),
          // Guests are not a cohort: an anonymous account is minted by a
          // "try this template" click, so counting them would report a funnel
          // whose first step is a button nobody chose to press.
          or(eq(controlSchema.users.isAnonymous, false), isNull(controlSchema.users.isAnonymous)),
        ),
      )
      .orderBy(desc(controlSchema.users.createdAt))
      .limit(500);
    const total = cohort?.total ?? 0;
    if (people.length === 0)
      return { window, cohort: total, truncated: false, rows: [], funnel: activationFunnel([]) };

    const ids = people.map((person) => person.userId);
    const firstActions = await controlDb
      .select({
        userId: controlSchema.userActions.userId,
        kind: controlSchema.userActions.kind,
        at: sql<Date>`MIN(${controlSchema.userActions.at})`,
      })
      .from(controlSchema.userActions)
      .where(
        and(
          inArray(controlSchema.userActions.userId, ids),
          inArray(controlSchema.userActions.kind, ["app.created", "app.imported", "entry.created"]),
        ),
      )
      .groupBy(controlSchema.userActions.userId, controlSchema.userActions.kind);

    const firstInvites = await controlDb
      .select({
        userId: controlSchema.invitations.invitedBy,
        at: sql<Date>`MIN(${controlSchema.invitations.createdAt})`,
      })
      .from(controlSchema.invitations)
      .where(inArray(controlSchema.invitations.invitedBy, ids))
      .groupBy(controlSchema.invitations.invitedBy);

    // A row per sign-in, reduced to the days. Sessions are pruned when they
    // expire, so this under-reports for an account older than the session
    // lifetime — which is why the window above is a cohort window and not a
    // year.
    const signIns = await controlDb
      .select({
        userId: controlSchema.sessions.userId,
        day: sql<string>`TO_CHAR(${controlSchema.sessions.createdAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD')`,
      })
      .from(controlSchema.sessions)
      .where(inArray(controlSchema.sessions.userId, ids))
      .groupBy(
        controlSchema.sessions.userId,
        sql`TO_CHAR(${controlSchema.sessions.createdAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD')`,
      );

    const actionAt = (userId: string, kind: string): Date | null => {
      const found = firstActions.find((row) => row.userId === userId && row.kind === kind);
      return found?.at ? new Date(found.at) : null;
    };
    const rows = people.map((person) =>
      activationRow({
        userId: person.userId,
        email: person.email,
        signedUpAt: person.signedUpAt,
        firstAppAt: actionAt(person.userId, "app.created"),
        firstTemplateAppAt: actionAt(person.userId, "app.imported"),
        firstRecordAt: actionAt(person.userId, "entry.created"),
        firstInviteAt: (() => {
          const found = firstInvites.find((row) => row.userId === person.userId);
          return found?.at ? new Date(found.at) : null;
        })(),
        signInDays: signIns.filter((row) => row.userId === person.userId).map((row) => row.day),
      }),
    );
    return {
      window,
      cohort: total,
      truncated: total > rows.length,
      rows,
      funnel: activationFunnel(rows),
    };
  });

  /**
   * Is this deployment ready for people it does not know (LAUNCH.md §2)?
   *
   * On the admin screen rather than only in the boot log, because the boot log
   * is read once by whoever deployed and never again — and every setting here
   * can be changed later by somebody who was not there.
   */
  app.get("/admin/readiness", async () => {
    const checks = readinessNow();
    return { checks, summary: readinessSummary(checks) };
  });

  /** Daily stats history for trends (legacy platformstats). */
  app.get("/admin/stats/history", async () => {
    return controlDb
      .select()
      .from(controlSchema.platformStats)
      .orderBy(desc(controlSchema.platformStats.day))
      .limit(90);
  });

  // ---- B26 ops screens -----------------------------------------------------

  /** Latest unexpected server errors (legacy errors collection). */
  app.get("/admin/errors", async () => {
    return controlDb
      .select()
      .from(controlSchema.errorLog)
      .orderBy(desc(controlSchema.errorLog.at))
      .limit(200);
  });

  app.delete("/admin/errors", async () => {
    const gone = await controlDb
      .delete(controlSchema.errorLog)
      .returning({ id: controlSchema.errorLog.id });
    return { deleted: gone.length };
  });

  /** Latest webhook calls across every data plane (legacy webhook log screen). */
  app.get("/admin/webhook-logs", async () => {
    // Each workspace's latest hundred, unioned, and the latest hundred of
    // those — a workspace cannot contribute more than that to the answer.
    const rows = await readAcrossWorkspaces<{
      id: string;
      workspace_id: string;
      app_id: string;
      workflow_name: string;
      url: string;
      status: number | null;
      error: string | null;
      at: Date;
    }>(
      "webhooks_log",
      (from) =>
        `(SELECT id, workspace_id, app_id, workflow_name, url, status, error, at FROM ${from} ORDER BY at DESC LIMIT 100)`,
    );
    return rows
      .map((row) => ({
        id: row.id,
        workspaceId: row.workspace_id,
        appId: row.app_id,
        workflowName: row.workflow_name,
        url: row.url,
        status: row.status,
        error: row.error,
        at: new Date(row.at),
      }))
      .sort((a, b) => b.at.getTime() - a.at.getTime())
      .slice(0, 100);
  });

  /** Truncate webhook logs across every data plane (legacy deleteAllWebhookCalls). */
  app.delete("/admin/webhook-logs", async () => {
    let deleted = 0;
    await forEachWorkspace(async (_workspaceId, db) => {
      const gone = await db
        .delete(dataSchema.webhooksLog)
        .returning({ id: dataSchema.webhooksLog.id });
      deleted += gone.length;
    });
    return { deleted };
  });

  /**
   * AI spend per workspace over a window (default 30 days). The numbers an
   * operator needs before choosing a budget — and the first place to look
   * when a provider bill jumps.
   */
  app.get("/admin/ai-usage", async (request) => {
    const { days } = request.query as { days?: string };
    const window = Math.min(Math.max(Number(days) || 30, 1), 365);
    const since = new Date(Date.now() - window * 24 * 3600 * 1000);
    const rows = await aiUsageByWorkspace(since);
    const names = new Map(
      (
        await controlDb
          .select({ id: controlSchema.workspaces.id, name: controlSchema.workspaces.name })
          .from(controlSchema.workspaces)
      ).map((workspace) => [workspace.id, workspace.name]),
    );
    return {
      since: since.toISOString(),
      budgets: {
        callsPerHourPerUser: env.AI_CALLS_PER_HOUR_PER_USER || null,
        tokensPerDayPerWorkspace: env.AI_TOKENS_PER_DAY_PER_WORKSPACE || null,
        spendPerDayPerWorkspaceMicrocents: env.AI_MAX_SPEND_PER_DAY_PER_WORKSPACE || null,
      },
      /**
       * Whether the platform is paying. Without it the spend column below is
       * ambiguous: the same numbers mean "our bill" on a hosted deployment
       * and "our customers' own bills" on a BYO-key one.
       */
      platformProvider: env.AI_PROVIDER ? { provider: env.AI_PROVIDER, model: env.AI_MODEL } : null,
      // Sorted by money, not tokens: the expensive workspace and the chatty
      // one are different workspaces, and only one of them is a problem.
      workspaces: rows
        .map((row) => ({
          ...row,
          name: names.get(row.workspaceId) ?? "(deleted)",
          totalTokens: row.inputTokens + row.outputTokens,
          cost: formatMicrocents(row.costMicrocents),
        }))
        .sort((a, b) => b.costMicrocents - a.costMicrocents || b.totalTokens - a.totalTokens),
      totalCost: formatMicrocents(rows.reduce((sum, row) => sum + row.costMicrocents, 0)),
    };
  });

  // ---- B32 live-ops --------------------------------------------------------

  /**
   * What this machine is doing right now. Deliberately not cached: an operator
   * asking is an operator who wants the reading at the moment they asked.
   */
  app.get("/admin/server", async () => {
    const { collectServerStatus } = await import("../modules/serverStatus");
    return collectServerStatus();
  });

  /**
   * Who is here. Two populations, kept apart on purpose: `connections` are open
   * websockets (the app is on somebody's screen), `sessions` are unexpired rows
   * in the session table (somebody is signed in, tab open or not). Legacy had
   * one number because a DDP connection *was* the session; splitting them is
   * what makes "signed in but away" visible instead of counted as present.
   */
  app.get("/admin/sessions", async () => {
    const { bus } = await import("../realtime");
    const live = bus.liveConnections();

    const rows = await controlDb
      .select({
        id: controlSchema.sessions.id,
        userId: controlSchema.sessions.userId,
        name: controlSchema.users.name,
        email: controlSchema.users.email,
        ipAddress: controlSchema.sessions.ipAddress,
        userAgent: controlSchema.sessions.userAgent,
        createdAt: controlSchema.sessions.createdAt,
        updatedAt: controlSchema.sessions.updatedAt,
        expiresAt: controlSchema.sessions.expiresAt,
      })
      .from(controlSchema.sessions)
      .innerJoin(controlSchema.users, eq(controlSchema.users.id, controlSchema.sessions.userId))
      .where(gt(controlSchema.sessions.expiresAt, new Date()))
      .orderBy(desc(controlSchema.sessions.updatedAt))
      .limit(500);

    // Connections per user, so a row can say "2 tabs" rather than just "here".
    const connectionsByUser = new Map<string, number>();
    const oldestByUser = new Map<string, number>();
    for (const connection of live) {
      connectionsByUser.set(connection.userId, (connectionsByUser.get(connection.userId) ?? 0) + 1);
      const at = connection.connectedAt?.getTime() ?? Date.now();
      const known = oldestByUser.get(connection.userId);
      if (known === undefined || at < known) oldestByUser.set(connection.userId, at);
    }

    const connectedUserIds = new Set(connectionsByUser.keys());
    const multiDevice = [...connectionsByUser.values()].filter((count) => count > 1).length;

    return {
      counts: {
        connections: live.length,
        connectedUsers: connectedUserIds.size,
        /** Users holding more than one socket — legacy's `multi` flag. */
        multiDevice,
        signedIn: rows.length,
        /** Signed in with nothing open: the gap the two populations expose. */
        signedInAway: rows.filter((row) => !connectedUserIds.has(row.userId)).length,
      },
      sessions: rows.map((row) => ({
        ...row,
        connections: connectionsByUser.get(row.userId) ?? 0,
        connectedSince: oldestByUser.has(row.userId)
          ? new Date(oldestByUser.get(row.userId) as number).toISOString()
          : null,
      })),
    };
  });

  /**
   * The perf archive, read as percentiles per route (legacy showed the raw
   * rows). A mean hides the tail, and the tail is what people complain about,
   * so p50/p75/p95 — and the slowest route sorts first.
   */
  app.get("/admin/page-timings", async (request) => {
    const { days, metric } = request.query as { days?: string; metric?: string };
    const window = Math.min(Math.max(Number(days) || 7, 1), 90);
    const since = new Date(Date.now() - window * 24 * 3600 * 1000);
    const { TIMING_METRICS, reportByRoute } = await import("../modules/pageTimings");
    const rankBy = (TIMING_METRICS as readonly string[]).includes(metric ?? "")
      ? (metric as (typeof TIMING_METRICS)[number])
      : "loadCompleteMs";

    const rows = await controlDb
      .select({
        route: controlSchema.pageTimings.route,
        userId: controlSchema.pageTimings.userId,
        ttfbMs: controlSchema.pageTimings.ttfbMs,
        dnsMs: controlSchema.pageTimings.dnsMs,
        responseMs: controlSchema.pageTimings.responseMs,
        domCompleteMs: controlSchema.pageTimings.domCompleteMs,
        loadCompleteMs: controlSchema.pageTimings.loadCompleteMs,
      })
      .from(controlSchema.pageTimings)
      .where(gt(controlSchema.pageTimings.at, since))
      .orderBy(desc(controlSchema.pageTimings.at))
      // Percentiles over a bounded sample. Say so in the response rather than
      // letting a truncated read pass as the whole window.
      .limit(SAMPLE_CAP);

    return {
      since: since.toISOString(),
      days: window,
      rankBy,
      samples: rows.length,
      truncated: rows.length === SAMPLE_CAP,
      signedInShare: rows.length
        ? rows.filter((row) => row.userId !== null).length / rows.length
        : null,
      routes: reportByRoute(rows, rankBy),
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

  // ---- self-hosted management (M30): users, workspaces, quotas -------------

  /** Every account with its workspace count. */
  app.get("/admin/users", async () => {
    const rows = await controlDb
      .select({
        id: controlSchema.users.id,
        name: controlSchema.users.name,
        email: controlSchema.users.email,
        emailVerified: controlSchema.users.emailVerified,
        locale: controlSchema.users.locale,
        createdAt: controlSchema.users.createdAt,
        undeletable: controlSchema.users.undeletable,
        dormantNotifiedAt: controlSchema.users.dormantNotifiedAt,
        workspaceCount: count(controlSchema.workspaceMembers.workspaceId),
      })
      .from(controlSchema.users)
      .leftJoin(
        controlSchema.workspaceMembers,
        eq(controlSchema.workspaceMembers.userId, controlSchema.users.id),
      )
      .groupBy(controlSchema.users.id)
      .orderBy(desc(controlSchema.users.createdAt))
      .limit(500);
    return rows;
  });

  /** B23 P2: protect an account from the dormant sweep (legacy undeletable). */
  app.patch(
    "/admin/users/:userId/protect",
    { schema: { zodBody: protectSchema } },
    async (request, reply) => {
      const { userId } = request.params as { userId: string };
      const { undeletable } = protectSchema.parse(request.body);
      const updated = await controlDb
        .update(controlSchema.users)
        .set({ undeletable, ...(undeletable ? { dormantNotifiedAt: null } : {}) })
        .where(eq(controlSchema.users.id, userId))
        .returning({ id: controlSchema.users.id });
      if (updated.length === 0) return reply.code(404).send({ error: "user not found" });
      return { ok: true, undeletable };
    },
  );

  /** Force-delete an account (same ownership rules as self-deletion). */
  app.delete("/admin/users/:userId", async (request, reply) => {
    const { userId } = request.params as { userId: string };
    if (userId === request.userId)
      return reply.code(400).send({ error: "delete your own account from the account page" });
    const { deleteUserAccount } = await import("../modules/accounts");
    try {
      await deleteUserAccount(userId);
      return { ok: true };
    } catch (error) {
      return reply
        .code(400)
        .send({ error: error instanceof Error ? error.message : String(error) });
    }
  });

  /** Every workspace with members, entry usage and quota override. */
  app.get("/admin/workspaces", async () => {
    const rows = await controlDb
      .select({
        id: controlSchema.workspaces.id,
        name: controlSchema.workspaces.name,
        slug: controlSchema.workspaces.slug,
        settings: controlSchema.workspaces.settings,
        createdAt: controlSchema.workspaces.createdAt,
        memberCount: count(controlSchema.workspaceMembers.userId),
      })
      .from(controlSchema.workspaces)
      .leftJoin(
        controlSchema.workspaceMembers,
        eq(controlSchema.workspaceMembers.workspaceId, controlSchema.workspaces.id),
      )
      .groupBy(controlSchema.workspaces.id)
      .orderBy(desc(controlSchema.workspaces.createdAt))
      .limit(500);
    // Entry usage per workspace. Each workspace owns a schema now, so this
    // counts within one rather than grouping across a shared table.
    const usage = await countEntriesAcrossWorkspaces();
    // Last backup per workspace (newest row wins — ok or error, so a
    // workspace whose backups started failing is visible, not hidden).
    const lastBackups = new Map<string, { takenAt: Date; status: string }>();
    const backupRows = await controlDb
      .select({
        workspaceId: controlSchema.workspaceBackups.workspaceId,
        takenAt: controlSchema.workspaceBackups.takenAt,
        status: controlSchema.workspaceBackups.status,
      })
      .from(controlSchema.workspaceBackups)
      .orderBy(desc(controlSchema.workspaceBackups.takenAt));
    for (const row of backupRows)
      if (!lastBackups.has(row.workspaceId))
        lastBackups.set(row.workspaceId, { takenAt: row.takenAt, status: row.status });
    // Bandwidth month-to-date per workspace. Flushed first so the figures on
    // an admin screen are not up to a flush interval stale — this is the one
    // reader that would otherwise be confused by the buffering.
    await flushEgress();
    const servedThisMonth = new Map<string, number>();
    for (const row of await controlDb
      .select({
        workspaceId: controlSchema.workspaceBandwidth.workspaceId,
        bytes: sql<number>`COALESCE(SUM(${controlSchema.workspaceBandwidth.bytes}), 0)::bigint`,
      })
      .from(controlSchema.workspaceBandwidth)
      .where(gte(controlSchema.workspaceBandwidth.day, monthStart()))
      .groupBy(controlSchema.workspaceBandwidth.workspaceId))
      servedThisMonth.set(row.workspaceId, Number(row.bytes));

    // Storage per workspace, straight off the counter: one query for the whole
    // page rather than a listing per workspace, which is exactly why the
    // counter exists (see 0037_workspace_storage.sql).
    const storageUsed = new Map<string, { bytes: number; measuredAt: Date | null }>();
    for (const row of await controlDb
      .select({
        workspaceId: controlSchema.workspaceStorage.workspaceId,
        bytes: controlSchema.workspaceStorage.bytes,
        measuredAt: controlSchema.workspaceStorage.measuredAt,
      })
      .from(controlSchema.workspaceStorage))
      storageUsed.set(row.workspaceId, { bytes: row.bytes, measuredAt: row.measuredAt });
    return rows.map((row) => ({
      ...row,
      entryCount: usage.get(row.id) ?? 0,
      storageBytes: storageUsed.get(row.id)?.bytes ?? 0,
      // Null means the figure has never been checked against the store — an
      // accumulated total, not a measured one. Worth showing rather than
      // rounding away: it is the difference between "uses nothing" and "was
      // never looked at".
      storageMeasuredAt: storageUsed.get(row.id)?.measuredAt ?? null,
      bandwidthBytesThisMonth: servedThisMonth.get(row.id) ?? 0,
      lastBackupAt: lastBackups.get(row.id)?.takenAt ?? null,
      lastBackupStatus: lastBackups.get(row.id)?.status ?? null,
      quotaEntries:
        typeof (row.settings as { quotaEntries?: unknown })?.quotaEntries === "number"
          ? (row.settings as { quotaEntries: number }).quotaEntries
          : null,
      quotaStorageMb:
        typeof (row.settings as { quotaStorageMb?: unknown })?.quotaStorageMb === "number"
          ? (row.settings as { quotaStorageMb: number }).quotaStorageMb
          : null,
      settings: undefined,
    }));
  });

  /** Set or clear a per-workspace entry quota override. */
  app.patch(
    "/admin/workspaces/:workspaceId/quota",
    { schema: { zodBody: quotaSchema } },
    async (request, reply) => {
      const { workspaceId } = request.params as { workspaceId: string };
      const { quotaEntries, quotaStorageMb, plan } = quotaSchema.parse(request.body);
      const [workspace] = await controlDb
        .select({ settings: controlSchema.workspaces.settings })
        .from(controlSchema.workspaces)
        .where(eq(controlSchema.workspaces.id, workspaceId))
        .limit(1);
      if (!workspace) return reply.code(404).send({ error: "workspace not found" });
      const settings = { ...((workspace.settings ?? {}) as Record<string, unknown>) };
      if (quotaEntries === null) delete settings.quotaEntries;
      else settings.quotaEntries = quotaEntries;
      // `undefined` means the caller did not mention storage at all, which is
      // not the same as `null` (clear the override) — otherwise the existing
      // admin screen, which only sends `quotaEntries`, would wipe the storage
      // cap every time somebody edited the entry one.
      if (quotaStorageMb !== undefined) {
        if (quotaStorageMb === null) delete settings.quotaStorageMb;
        else settings.quotaStorageMb = quotaStorageMb;
      }
      // Same omitted-vs-null rule: a client that does not mention the plan
      // must not clear it, or editing a quota would silently downgrade
      // somebody's tier.
      if (plan !== undefined) {
        if (plan === null) delete settings.plan;
        else settings.plan = plan;
      }
      await controlDb
        .update(controlSchema.workspaces)
        .set({ settings })
        .where(eq(controlSchema.workspaces.id, workspaceId));
      // The plan lives in the same settings row as the overrides, so both
      // caches go — see `invalidateLimitCaches`.
      const { invalidateLimitCaches } = await import("../modules/quota");
      invalidateLimitCaches(workspaceId);
      return { ok: true, quotaEntries, quotaStorageMb, plan };
    },
  );

  /**
   * Reconcile the object store against the accounting, now rather than at
   * 04:22.
   *
   * The lever that makes the counter's one honest weakness bearable: a
   * workspace that predates the counter reads as zero bytes until an audit has
   * listed it, and an operator upgrading a deployment full of files should not
   * have to wait a night to find out what they are storing.
   */
  /**
   * M37 phase 0 — how much corpus exists, and of what.
   *
   * The phase-1 gate is "weeks of real usage", and this is how anybody knows
   * whether that has happened. The accept/shown ratio it exposes is also the
   * number that decides whether a student model is worth building at all.
   */
  app.get("/admin/telemetry/schema", async () => schemaCorpusSummary());

  /**
   * The corpus itself, as NDJSON — "an export that produces the corpus
   * without a database dump", which is what phase 0 was asked for.
   *
   * One JSON object per line rather than an array, because a corpus is read
   * by a training script that streams it and appends to it, and a bracketed
   * array has to be complete before it parses. No workspace identifiers of
   * any kind travel in it — see `schemaTelemetry.ts` on `corpus_key`.
   */
  app.get("/admin/telemetry/schema/export", async (request, reply) => {
    const { since, limit } = request.query as { since?: string; limit?: string };
    const from = since ? new Date(since) : new Date(0);
    if (Number.isNaN(from.getTime()))
      return reply.code(400).send({ error: "`since` is not a date" });
    const rows = await schemaCorpus(from, Number(limit) || 5_000);
    reply.header("Content-Type", "application/x-ndjson; charset=utf-8");
    return rows.map((row) => JSON.stringify(row)).join("\n");
  });

  app.post("/admin/storage/audit", async () => runStorageAudit());

  /**
   * The same for one workspace, which is what an operator actually reaches for
   * — "how much is this customer storing, right now" — and what a whole-platform
   * pass is too blunt for once there are more than a handful of workspaces.
   */
  app.post("/admin/workspaces/:workspaceId/storage/audit", async (request) => {
    const { workspaceId } = request.params as { workspaceId: string };
    return auditWorkspaceStorage(workspaceId);
  });

  /** Force-delete a workspace (full purge). */
  app.delete("/admin/workspaces/:workspaceId", async (request, reply) => {
    const { workspaceId } = request.params as { workspaceId: string };
    const [workspace] = await controlDb
      .select({ id: controlSchema.workspaces.id })
      .from(controlSchema.workspaces)
      .where(eq(controlSchema.workspaces.id, workspaceId))
      .limit(1);
    if (!workspace) return reply.code(404).send({ error: "workspace not found" });
    const { purgeWorkspace } = await import("../modules/purge");
    await purgeWorkspace(workspaceId);
    return { ok: true };
  });

  /** Broadcast to every user, honoring the "product" opt-out (legacy adminSendBulk). */
  app.post("/admin/broadcast", { schema: { zodBody: broadcastSchema } }, async (request) => {
    const { subject, body } = broadcastSchema.parse(request.body);
    const { sendTemplated } = await import("../modules/emailTemplates");
    const allUsers = await controlDb
      .select({
        id: controlSchema.users.id,
        email: controlSchema.users.email,
        name: controlSchema.users.name,
        locale: controlSchema.users.locale,
        emailPrefs: controlSchema.users.emailPrefs,
      })
      .from(controlSchema.users);
    let sent = 0;
    let skipped = 0;
    for (const user of allUsers) {
      const delivered = await sendTemplated(
        "broadcast",
        { ...user, emailPrefs: (user.emailPrefs ?? {}) as Record<string, unknown> },
        { subject, body },
      );
      if (delivered) sent++;
      else skipped++;
    }
    return { sent, skipped };
  });
}

const broadcastSchema = z.object({
  subject: z.string().min(1).max(300),
  /** HTML fragment; template layout wraps it. */
  body: z.string().min(1).max(50_000),
});

const protectSchema = z.object({ undeletable: z.boolean() });

const quotaSchema = z.object({
  /** Entries allowed in the workspace; null clears the override. */
  quotaEntries: z.number().int().min(0).nullable(),
  /**
   * Megabytes of storage allowed; null clears the override, 0 means
   * unlimited. Optional so an older client that only sends `quotaEntries`
   * keeps working and does not silently clear the storage cap by omission.
   */
  quotaStorageMb: z.number().int().min(0).nullable().optional(),
  /**
   * The workspace's plan name, compared against `AI_PAID_PLANS` to decide
   * which AI provider it gets. Free-form because this repo does not know what
   * a plan is — billing lives in the commercial build, and all the open
   * platform needs is a string it can look up in a list. Null clears it, which
   * puts the workspace back on the free tier.
   */
  plan: z.string().max(60).nullable().optional(),
});
