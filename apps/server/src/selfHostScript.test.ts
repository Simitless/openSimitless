import { execFileSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * `scripts/self-host.sh` — the first five minutes, guarded.
 *
 * It lives beside `config.test.ts` because the two check the repo's env-file
 * story from opposite ends: that one asserts every key the server reads is
 * documented in `.env.example`, this one asserts the handful an operator must
 * *not* have to invent actually get written, and written once.
 *
 * Once is the property worth a test rather than a careful read.
 * `POSTGRES_PASSWORD` is baked into the database volume at first boot, so a
 * second run that regenerated it would produce a stack that cannot
 * authenticate against its own data — with the data still there, which is the
 * worst shape a failure can take. Nobody would notice that in review; a
 * regression here would surface as a support thread months later.
 *
 * Docker is faked rather than required: what is being tested is the file the
 * script writes, and `--no-start` stops before anything is built. The fake
 * exists only because the script checks for Docker (and for its daemon)
 * before it does anything at all, which is itself deliberate.
 */

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..", "..", "..");
const script = join(repo, "scripts", "self-host.sh");

/**
 * A throwaway repo-shaped directory with a fake `docker` on PATH.
 *
 * The script is *copied* rather than run in place, and that is not tidiness:
 * it `cd`s to its own repo root before doing anything, because the compose
 * file it starts lives beside it. Running the real path would write this
 * repository's own `.env` — which is exactly what the first draft of this
 * test did.
 */
function sandbox() {
  const root = mkdtempSync(join(tmpdir(), "selfhost-"));
  const bin = join(root, "bin");
  mkdirSync(bin);
  mkdirSync(join(root, "scripts"));
  copyFileSync(script, join(root, "scripts", "self-host.sh"));
  writeFileSync(
    join(bin, "docker"),
    ["#!/bin/sh", '[ "$1" = compose ] && [ "$2" = version ] && exit 0', "exit 0", ""].join("\n"),
  );
  chmodSync(join(bin, "docker"), 0o755);

  const run = (...args: string[]) =>
    execFileSync("sh", [join(root, "scripts", "self-host.sh"), "--no-start", ...args], {
      cwd: root,
      env: { ...process.env, PATH: `${bin}:${process.env.PATH ?? ""}` },
      encoding: "utf8",
    });

  const envFile = join(root, ".env");
  const settings = (): Record<string, string> =>
    Object.fromEntries(
      readFileSync(envFile, "utf8")
        .split("\n")
        .filter((line) => line.includes("="))
        .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]),
    );
  const write = (contents: string) => writeFileSync(envFile, contents);
  return { run, settings, write };
}

describe("the self-host bootstrap", () => {
  it("writes the three settings the compose file refuses to start without", () => {
    const { run, settings } = sandbox();
    run("--domain", "apps.example.com", "--admin", "ops@example.com");
    const written = settings();
    expect(Object.keys(written).sort()).toEqual([
      "ADMIN_EMAILS",
      "BETTER_AUTH_SECRET",
      "DOMAIN",
      "POSTGRES_PASSWORD",
    ]);
    expect(written.DOMAIN).toBe("apps.example.com");
    expect(written.ADMIN_EMAILS).toBe("ops@example.com");
  });

  it("generates secrets long enough for Better Auth to accept, and different each time", () => {
    const first = sandbox();
    first.run();
    const second = sandbox();
    second.run();
    for (const written of [first.settings(), second.settings()]) {
      // Better Auth warns below 32 characters; 48 leaves no room to argue.
      expect(written.POSTGRES_PASSWORD!.length).toBeGreaterThanOrEqual(48);
      expect(written.BETTER_AUTH_SECRET!.length).toBeGreaterThanOrEqual(48);
    }
    expect(first.settings().BETTER_AUTH_SECRET).not.toBe(second.settings().BETTER_AUTH_SECRET);
  });

  it("leaves an existing secret alone on a second run", () => {
    const { run, settings } = sandbox();
    run();
    const before = settings();
    run();
    const after = settings();
    expect(after.POSTGRES_PASSWORD, "the volume's password must survive a re-run").toBe(
      before.POSTGRES_PASSWORD,
    );
    expect(after.BETTER_AUTH_SECRET, "rotating this signs everybody out").toBe(
      before.BETTER_AUTH_SECRET,
    );
  });

  it("fills in a key left empty by a half-finished edit", () => {
    const { run, settings, write } = sandbox();
    // `KEY=` is a question nobody answered, not an answer — and an operator
    // who copied `.env.example` and stopped has a file full of them.
    write("DOMAIN=already.example.com\nPOSTGRES_PASSWORD=\n");
    run();
    const written = settings();
    expect(written.DOMAIN, "an answered key is still left alone").toBe("already.example.com");
    expect(written.POSTGRES_PASSWORD!.length).toBeGreaterThanOrEqual(48);
    // ...and exactly once, rather than a second line shadowing the blank one.
    expect(Object.keys(written).filter((key) => key === "POSTGRES_PASSWORD")).toHaveLength(1);
  });

  /**
   * B74 — the notice a self-hoster reads at the one moment they are certainly
   * paying attention.
   *
   * Two assertions, and the second is the one that keeps it true: a notice
   * that names a setting which no longer exists is worse than no notice, and
   * a rename somewhere in `config.ts` is exactly how that happens quietly.
   */
  it("says what leaves the machine, naming settings that actually exist", () => {
    const { run } = sandbox();
    const output = run("--domain", "apps.example.com", "--admin", "ops@example.com");

    // The two that are on by default are the point of the notice; the claim
    // that nothing reports back to us is the one a reader will most want to
    // be able to check.
    expect(output).toMatch(/MAP_TILE_URL/);
    expect(output).toMatch(/GEOCODER_URL/);
    expect(output).toMatch(/no usage telemetry, no analytics and no licence check/i);
    // B151 — the one request that would go to us is named, and named as off.
    expect(output).toMatch(/update check \(UPDATE_CHECK\), and\s+it is off/);

    // Checked against `.env.example` rather than `config.ts`, because that is
    // the file that covers ALL of them — `POSTGRES_PASSWORD` belongs to the
    // compose stack rather than to the server's schema — and `config.test.ts`
    // already guarantees it is complete.
    const documented = readFileSync(join(repo, ".env.example"), "utf8");
    const notice = output.slice(output.indexOf("what leaves this machine"));
    const named = [...notice.matchAll(/\b([A-Z][A-Z0-9_]{4,})(?!\.md)\b/g)].map(
      (match) => match[1]!,
    );
    const unknown = [...new Set(named)].filter(
      (key) =>
        // Prose, and a family named with a wildcard rather than one key.
        !["YOUR", "OPERATIONS"].includes(key) &&
        !new RegExp(`\\b${key.replace("*", "")}[A-Z0-9_]*=`, "m").test(documented),
    );
    expect(unknown, "settings named in the notice but not in .env.example").toEqual([]);
  });

  /**
   * Who can open `/admin`, said accurately.
   *
   * This sentence used to be unconditional: *put its address in ADMIN_EMAILS
   * and restart*, printed even to an operator who had just answered the
   * prompt and whose address was already in the file. Being told to go and do
   * the thing you just did is how somebody concludes the prompt did nothing —
   * and POSITION.md was still listing first-run admin as an open gap on the
   * strength of it, long after B63 had closed most of it.
   *
   * The third case below is the one that had been wrong, and it is wrong in
   * the direction a test catches and a reading does not: the notice has to
   * read the *file*, not the flag, because the common second run passes no
   * flag at all.
   */
  it("names the administrator when there is one, and the remedy when there is not", () => {
    const withAdmin = sandbox();
    const named = withAdmin.run("--admin", "ops@example.com");
    expect(named).toMatch(/ops@example\.com can open \/admin/);
    // Listed is not enough since P-S5: the notice has to say how to prove the
    // address on a box that has no SMTP to send the link with.
    expect(named).toMatch(/pnpm admin:verify ops@example\.com/);
    expect(named, "an operator who has already answered must not be told to answer").not.toMatch(
      /Add ADMIN_EMAILS/,
    );

    // No flag, and no terminal to prompt on — which is every scripted install.
    const without = sandbox();
    const silent = without.run();
    expect(silent).toMatch(/nobody can open \/admin yet/);
    expect(silent).toMatch(/--admin you@example\.com/);

    // The second run, passing nothing: the address is in the file and the
    // notice has to find it there.
    const again = withAdmin.run();
    expect(again).toMatch(/ops@example\.com can open \/admin/);
  });

  it("moves the domain when asked, because that is not a secret", () => {
    const { run, settings } = sandbox();
    run();
    expect(settings().DOMAIN).toBe("localhost");
    run("--domain", "moved.example.com");
    // A flag that quietly did nothing on the second run would be diagnosed as
    // a TLS fault rather than as a no-op.
    expect(settings().DOMAIN).toBe("moved.example.com");
  });
});
