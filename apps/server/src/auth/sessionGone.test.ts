import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { STEP_UP_SESSION_CONSTRAINT, sessionIsGone } from "./sessionGone";

const here = dirname(fileURLToPath(import.meta.url));

/** As the driver reports a refused foreign key. */
const refusal = (constraint: string) =>
  Object.assign(new Error("insert or update violates foreign key constraint"), {
    code: "23503",
    constraint_name: constraint,
  });

describe("B149 — a proof for a session that has just ended", () => {
  it("is recognised through the query builder's wrapping", () => {
    const fromDriver = refusal(STEP_UP_SESSION_CONSTRAINT);
    expect(sessionIsGone(fromDriver)).toBe(true);
    expect(sessionIsGone(new Error("Failed query", { cause: fromDriver }))).toBe(true);
    expect(
      sessionIsGone(
        new Error("outer", { cause: new Error("Failed query", { cause: fromDriver }) }),
      ),
    ).toBe(true);
  });

  it("is not any other refusal", () => {
    // The account's foreign key on the same table: a different fact.
    expect(sessionIsGone(refusal("step_up_verifications_user_id_fkey"))).toBe(false);
    // The right constraint's name on a different kind of failure.
    expect(
      sessionIsGone(
        Object.assign(new Error("duplicate"), {
          code: "23505",
          constraint_name: STEP_UP_SESSION_CONSTRAINT,
        }),
      ),
    ).toBe(false);
    expect(sessionIsGone(new Error("connection refused"))).toBe(false);
    for (const nothing of [null, undefined, "23503", 23503, {}]) {
      expect(sessionIsGone(nothing)).toBe(false);
    }
  });

  it("does not follow a chain of causes round for ever", () => {
    const loop: { cause?: unknown } = {};
    loop.cause = loop;
    expect(sessionIsGone(loop)).toBe(false);
  });

  it("names the constraint the migration creates", () => {
    // The name is the whole of how the two are tied; renaming one alone
    // would turn every such 401 back into a 500.
    const migration = readFileSync(
      join(here, "../db/migrations/control/0061_step_up_session.sql"),
      "utf8",
    );
    expect(migration).toContain(`ADD CONSTRAINT ${STEP_UP_SESSION_CONSTRAINT}`);
    expect(migration).toMatch(
      /FOREIGN KEY \(session_token\) REFERENCES sessions\(token\) ON DELETE CASCADE/,
    );
    // Orphans go before the constraint is added, or it could not be.
    expect(migration.indexOf("DELETE FROM step_up_verifications")).toBeGreaterThan(-1);
    expect(migration.indexOf("DELETE FROM step_up_verifications")).toBeLessThan(
      migration.indexOf("ADD CONSTRAINT"),
    );
  });
});
