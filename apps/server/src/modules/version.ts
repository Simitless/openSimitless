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
