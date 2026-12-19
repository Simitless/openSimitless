import { readFileSync } from "node:fs";

/**
 * The server's own version, read from its package.json once at boot.
 *
 * `process.env.npm_package_version` — what this used to read — is set by
 * npm/pnpm only when a *script* starts the process. `pnpm dev` does; the
 * Docker image runs `tsx src/index.ts` directly, so every production health
 * check, audit bundle and app lock said "dev". The file is in the image
 * either way (the whole workspace is), so reading it is the same answer
 * however the process was started.
 */
export function versionFrom(packageJson: string): string {
  try {
    const version = (JSON.parse(packageJson) as { version?: unknown }).version;
    return typeof version === "string" && version ? version : "dev";
  } catch {
    return "dev";
  }
}

function readOwnVersion(): string {
  try {
    return versionFrom(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));
  } catch {
    return "dev";
  }
}

export const SERVER_VERSION = readOwnVersion();

/**
 * When this process started: a deployment restarts the server, so with
 * nothing else to go on it is when the running version arrived. Legacy read
 * the same thing off a file's modification time (`lastDeployedDate`).
 */
export const STARTED_AT = new Date().toISOString();

export interface BuildInfo {
  /** apps/server/package.json — the same in every build of a release line. */
  version: string;
  /** What the deployment calls this build (`BUILD_VERSION`), if anything. */
  release: string | null;
  /** The commit (`GIT_SHA`), if the deployment stamped one. */
  sha: string | null;
  /** When it was built (`BUILD_DATE`), else when the server started. */
  builtAt: string;
}

/**
 * The deployment's stamp, as `/api/health` and the app's "Last update" line
 * give it (#525). Pure over its inputs, so the fallbacks can be pinned.
 *
 * An unparsable `BUILD_DATE` falls back to the start time rather than being
 * shown as typed: the app formats the date in the reader's language, and a
 * string it cannot read would print as "Invalid Date". Empty values count as
 * unset, which is what a compose file's `${GIT_SHA:-}` hands over.
 */
export function buildInfo(
  environment: Record<string, string | undefined>,
  version: string = SERVER_VERSION,
  startedAt: string = STARTED_AT,
): BuildInfo {
  const text = (value: string | undefined) => (value?.trim() ? value.trim() : null);
  const date = text(environment.BUILD_DATE);
  const parsed = date ? new Date(date) : null;
  return {
    version,
    release: text(environment.BUILD_VERSION),
    sha: text(environment.GIT_SHA),
    builtAt: parsed && !Number.isNaN(parsed.getTime()) ? parsed.toISOString() : startedAt,
  };
}
