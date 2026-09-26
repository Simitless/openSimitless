import { env } from "../config";
import { registry } from "../plugins";
import { currentCommerceState } from "./marketplaceHooks";
import {
  type ReadinessCheck,
  type ReadinessFacts,
  readinessChecks,
  readinessSummary,
} from "./readiness";

/**
 * The live half: what this deployment is actually configured with.
 *
 * Separate from `readiness.ts` so the checks stay a pure function of facts —
 * the meaning of each check is what deserves a unit test, and a module that
 * reached for `env` itself could only be tested by mutating the process.
 *
 * Email is asked of the *registry* rather than of `SMTP_URL`, because a
 * deployment running a third-party transport (SES, Postmark) is configured for
 * email and has no `SMTP_URL` at all.
 */
export function readinessNow(): ReadinessCheck[] {
  const facts: ReadinessFacts = {
    emailTransportConfigured: registry
      .listEmailTransports()
      .some((transport) => transport.isConfigured()),
    adminEmails: env.ADMIN_EMAILS,
    maxEntriesPerWorkspace: env.MAX_ENTRIES_PER_WORKSPACE,
    maxStorageMbPerWorkspace: env.MAX_STORAGE_MB_PER_WORKSPACE,
    backupKeepDaily: env.BACKUP_KEEP_DAILY,
    backupKeepWeekly: env.BACKUP_KEEP_WEEKLY,
    termsUrl: env.PLATFORM_TERMS_URL,
    privacyUrl: env.PLATFORM_PRIVACY_URL,
    signupRatePerHour: env.RATE_LIMIT_SIGNUP_PER_HOUR,
    workspaceRatePerHour: env.RATE_LIMIT_WORKSPACES_PER_HOUR,
    publicRatePerMinute: env.RATE_LIMIT_PUBLIC_PER_MINUTE,
    mapTileUrl: env.MAP_TILE_URL,
    geocoderUrl: env.GEOCODER_URL,
    commerceState: currentCommerceState(),
  };
  return readinessChecks(facts);
}

/**
 * Say it at boot, in the shape `logAiProvisioning` established: the things an
 * operator can be wrong about for months, said out loud once rather than left
 * to be discovered.
 *
 * One line when there is nothing to say. An operator reading a healthy boot
 * log should not have to skim eight green ticks to notice the day one turns.
 */
export function logReadiness(): void {
  const checks = readinessNow();
  const summary = readinessSummary(checks);
  if (summary.notReady === 0) {
    console.log(
      `[readiness] configured for people you do not know (${summary.decide} item(s) only you can answer — see /admin)`,
    );
    return;
  }
  console.warn(
    `[readiness] ${summary.notReady} setting(s) would fail silently: ${summary.blocking.join(", ")} — see /admin, or docs/LAUNCH.md §2`,
  );
  for (const check of checks.filter((candidate) => candidate.state === "notReady")) {
    console.warn(`[readiness]   ${check.title} — ${check.detail}`);
  }
}
