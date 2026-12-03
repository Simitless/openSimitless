/**
 * B149 — telling "the session this was about has ended" from every other
 * way a write can fail.
 *
 * A step-up proof points at its session (`step_up_verifications`, foreign
 * key to `sessions.token`), so writing one for a session that has just been
 * deleted is refused by the database. That happens: the proof is checked
 * first — a password hash takes a while — and the same person can sign out
 * in another tab while it is. It is an ordinary 401, not a fault, and it
 * must not reach the error log as one.
 *
 * Postgres says which constraint refused. Reading that, and not just "some
 * foreign key failed", is what keeps this from swallowing a refusal about
 * the account (`user_id`), which would mean something else entirely.
 *
 * The database driver's error arrives wrapped — the query builder puts its
 * own error around it, with the original as `cause` — so this walks down.
 */
const FOREIGN_KEY_VIOLATION = "23503";
export const STEP_UP_SESSION_CONSTRAINT = "step_up_verifications_session_token_fkey";

export function sessionIsGone(error: unknown): boolean {
  // A chain of causes is short; the bound is against one that loops.
  let current: unknown = error;
  for (let depth = 0; depth < 5 && typeof current === "object" && current !== null; depth += 1) {
    const { code, constraint_name: constraint } = current as {
      code?: unknown;
      constraint_name?: unknown;
    };
    if (code === FOREIGN_KEY_VIOLATION && constraint === STEP_UP_SESSION_CONSTRAINT) return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}
