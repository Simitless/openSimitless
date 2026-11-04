/**
 * Prove, from a shell on the server, that the account at an `ADMIN_EMAILS`
 * address is the operator's — the path to `/admin` on a deployment that cannot
 * send the verification email.
 *
 *   pnpm --filter @simitless/server admin:verify you@example.com
 *   docker compose -f docker-compose.prod.yml exec server pnpm admin:verify you@example.com
 *
 * `requirePlatformAdmin` wants the address verified as well as listed (see
 * `auth/platformAdmin.ts` for why listing alone let the first stranger to sign
 * up win the role). With SMTP the ordinary link does that. Without it there is
 * no link, and a shell on the box is the one channel a visitor to a fresh
 * deployment cannot reach, which is what makes it an acceptable substitute.
 *
 * It asks for the account's password rather than taking the address on trust,
 * because the account at a listed address may belong to whoever registered it
 * first. And it discards every session, linked identity, API token, passkey
 * and TOTP enrolment the account holds, for the reason `auth/unprovenAccess.ts`
 * gives: whatever was enrolled before the address was proved may not have been
 * enrolled by its owner. Sign in again afterwards.
 *
 * The password is read from stdin, so it can be piped (`printf %s "$PW" |`)
 * by a provisioning script, and is never an argument that lands in shell
 * history or `ps`.
 */
import { createInterface } from "node:readline";
import { and, eq, sql } from "drizzle-orm";
import { controlSchema } from "@simitless/core";
import { auth } from "../src/auth/auth";
import { adminVerifyDecision, parseAdminEmails } from "../src/auth/platformAdmin";
import { claimUnprovenAccount } from "../src/auth/unprovenAccess";
import { env } from "../src/config";
import { controlDb, controlSql } from "../src/db/control";

async function readPassword(): Promise<string> {
  if (process.stdin.isTTY) process.stdout.write("Password for that account: ");
  const lines = createInterface({ input: process.stdin, terminal: false });
  for await (const line of lines) {
    lines.close();
    return line;
  }
  return "";
}

async function main(): Promise<number> {
  const email = (process.argv[2] ?? "").trim().toLowerCase();
  if (!email) {
    console.error("usage: admin:verify <address in ADMIN_EMAILS>");
    return 2;
  }
  const { accounts, users } = controlSchema;
  const [user] = await controlDb
    .select({ id: users.id, emailVerified: users.emailVerified })
    .from(users)
    .where(sql`lower(${users.email}) = ${email}`)
    .limit(1);
  const [credential] = user
    ? await controlDb
        .select({ password: accounts.password })
        .from(accounts)
        .where(and(eq(accounts.userId, user.id), eq(accounts.providerId, "credential")))
        .limit(1)
    : [];

  const listed = parseAdminEmails(env.ADMIN_EMAILS).has(email);
  // Only ask when there is something to check it against: prompting for a
  // password and then saying the address is not listed wastes the answer.
  const needsPassword =
    listed && Boolean(user) && !user?.emailVerified && Boolean(credential?.password);
  const password = needsPassword ? await readPassword() : "";
  const passwordMatches =
    needsPassword &&
    (await (await auth.$context).password.verify({ password, hash: credential!.password! }));

  const decision = adminVerifyDecision({
    email,
    listed,
    exists: Boolean(user),
    emailVerified: Boolean(user?.emailVerified),
    hasPassword: Boolean(credential?.password),
    passwordMatches,
  });
  if (!decision.ok) {
    console.error(`admin:verify: ${decision.reason}`);
    return 1;
  }
  if (decision.alreadyVerified) {
    console.log(`admin:verify: ${email} is already verified — it can open /admin.`);
    return 0;
  }
  await claimUnprovenAccount(user!.id, { keepPassword: true });
  console.log(
    `admin:verify: ${email} is verified and can open /admin. Its sessions, API tokens, ` +
      "passkeys and two-factor enrolment were discarded — sign in again.",
  );
  return 0;
}

main()
  .then(async (code) => {
    await controlSql.end();
    process.exit(code);
  })
  .catch(async (error) => {
    console.error("admin:verify failed:", error);
    await controlSql.end().catch(() => {});
    process.exit(1);
  });
