import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * B120 — a setting in `.env` reaches the server in the shipped stack.
 *
 * `config.test.ts` holds `.env.example` to the schema in both directions, so
 * every setting the server reads is documented. Neither side of that says
 * whether a documented setting can be *set*: Compose reads `.env` to fill in
 * the `${…}` of the compose file and does not hand it to a container, and
 * for a long time the server received only the settings the file named — 25
 * of 106. The other 78 did nothing when set, silently.
 *
 * Two checks. The first reads the file and is always run. The second asks
 * Compose itself what the server would be given, and is skipped where there
 * is no `docker compose` to ask.
 */
const root = path.resolve(import.meta.dirname, "../../..");
const composeFile = path.join(root, "docker-compose.prod.yml");
const compose = readFileSync(composeFile, "utf8");

/** One service's block: from its name to the next line at the same depth. */
function service(name: string): string {
  const start = compose.indexOf(`\n  ${name}:\n`);
  expect(start, `service "${name}"`).toBeGreaterThan(-1);
  const rest = compose.slice(start + 1);
  const next = rest.slice(1).search(/\n {2}[a-z][a-z0-9-]*:\n|\n[a-z]/);
  return next === -1 ? rest : rest.slice(0, next + 1);
}

describe("the shipped compose file hands `.env` to the server", () => {
  it("gives the server and the migration step the whole of `.env`", () => {
    expect(compose).toMatch(
      /x-server-env-file: &server-env-file\n {2}- path: \.env\n {4}required: false\n/,
    );
    // Both: a migration run with other settings than the server it prepares
    // for is the one thing this file says it cannot allow.
    expect(service("server")).toContain("env_file: *server-env-file");
    expect(service("migrate")).toContain("env_file: *server-env-file");
  });

  it("still sets, itself, everything it works out from the deployment", () => {
    // `environment:` wins over `env_file:`. These are the ones that must: a
    // stray line in `.env` pointing any of them somewhere else would be a
    // server on the wrong database, or trusting the wrong origin.
    const derived = /x-server-env: &server-env\n([\s\S]*?)\n\n/.exec(compose)?.[1] ?? "";
    for (const key of [
      "NODE_ENV",
      "PORT",
      "CORS_ORIGIN",
      "CONTROL_DATABASE_URL",
      "DATA_DATABASE_URL",
      "BETTER_AUTH_URL",
      "WEB_URL",
      "UPLOADS_DIR",
      "BACKUPS_DIR",
    ]) {
      expect(derived, key).toMatch(new RegExp(`^ {2}${key}: `, "m"));
    }
  });
});

function composeAvailable(): boolean {
  try {
    execFileSync("docker", ["compose", "version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

describe.skipIf(!composeAvailable())(
  "what Compose would give the server",
  { timeout: 60_000 },
  () => {
    /** The server's environment, as `docker compose config` renders it. */
    function serverEnvironment(env: string): Record<string, string> {
      const directory = mkdtempSync(path.join(tmpdir(), "simitless-compose-"));
      try {
        writeFileSync(path.join(directory, ".env"), env);
        const rendered = execFileSync(
          "docker",
          [
            "compose",
            "--project-directory",
            directory,
            "-f",
            composeFile,
            "--env-file",
            path.join(directory, ".env"),
            "config",
            "--format",
            "json",
          ],
          { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
        );
        const parsed = JSON.parse(rendered) as {
          services: Record<string, { environment?: Record<string, string> }>;
        };
        return parsed.services.server?.environment ?? {};
      } finally {
        rmSync(directory, { recursive: true, force: true });
      }
    }

    const required = "POSTGRES_PASSWORD=pw\nBETTER_AUTH_SECRET=secret\nDOMAIN=apps.example.com\n";

    it("passes a setting the compose file does not name", () => {
      const environment = serverEnvironment(
        `${required}BACKUP_KEEP_DAILY=7\nCREDENTIALS_SECRET=another-secret\nPLAN_LIMITS={"team":{"limits":{"apps":20}}}\n`,
      );
      expect(environment.BACKUP_KEEP_DAILY).toBe("7");
      expect(environment.CREDENTIALS_SECRET).toBe("another-secret");
      // A value with braces and quotes in it arrives as written.
      expect(environment.PLAN_LIMITS).toBe('{"team":{"limits":{"apps":20}}}');
    });

    it("does not let `.env` override what the file derives", () => {
      // As a `.env` copied from `.env.example` with development values left in.
      const environment = serverEnvironment(
        `${required}CORS_ORIGIN=https://evil.example\nNODE_ENV=development\nDATA_DATABASE_URL=postgres://elsewhere/db\nWEB_URL=http://localhost:5173\n`,
      );
      expect(environment.CORS_ORIGIN).toBe("https://apps.example.com");
      expect(environment.NODE_ENV).toBe("production");
      expect(environment.DATA_DATABASE_URL).toBe(
        "postgres://simitless:pw@postgres:5432/simitless_data",
      );
      expect(environment.WEB_URL).toBe("https://apps.example.com");
    });

    it("leaves a setting nobody set to the server's own default", () => {
      expect(serverEnvironment(required).BACKUP_KEEP_DAILY).toBeUndefined();
    });
  },
);
