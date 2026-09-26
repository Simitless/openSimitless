import { describe, expect, it } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import { type InvitationRow, invitationState, stillClaimable } from "./invitations";

const NOW = new Date("2026-08-14T12:00:00Z");
const live: InvitationRow = {
  workspaceName: "Acme",
  role: "member",
  acceptedAt: null,
  declinedAt: null,
  expiresAt: new Date("2026-08-21T12:00:00Z"),
};

describe("invitationState", () => {
  it("answers a live invitation with what the invitee needs to see", () => {
    expect(invitationState(live, NOW)).toEqual({
      ok: true,
      workspaceName: "Acme",
      role: "member",
    });
  });

  it("says nothing at all about a token that does not exist", () => {
    // 404 with a single reason: a guessed token must not learn whether it was
    // close to a real one, nor anything about the workspace it might name.
    expect(invitationState(null, NOW)).toEqual({
      ok: false,
      status: 404,
      reason: "not-found",
    });
  });

  it("keeps used, declined and expired apart — they need different advice", () => {
    expect(invitationState({ ...live, acceptedAt: NOW }, NOW)).toMatchObject({
      status: 410,
      reason: "accepted",
    });
    expect(invitationState({ ...live, declinedAt: NOW }, NOW)).toMatchObject({
      status: 410,
      reason: "declined",
    });
    expect(
      invitationState({ ...live, expiresAt: new Date("2026-08-14T11:59:59Z") }, NOW),
    ).toMatchObject({ status: 410, reason: "expired" });
  });

  it("treats an expiry of exactly now as run out", () => {
    expect(invitationState({ ...live, expiresAt: NOW }, NOW)).toMatchObject({ reason: "expired" });
  });

  it("reports an already-accepted invitation as accepted even after it expires", () => {
    // Order matters: "you have already joined, just sign in" is more useful
    // than "that link expired", and both are true of an old accepted row.
    expect(
      invitationState(
        { ...live, acceptedAt: NOW, expiresAt: new Date("2026-08-01T00:00:00Z") },
        NOW,
      ),
    ).toMatchObject({ reason: "accepted" });
  });
});

describe("L5 — accepting claims the invitation in the write itself", () => {
  it("makes the UPDATE conditional on the invitation still being open", () => {
    // Read-then-write let two holders of one token both join. The refusals
    // have to be in the WHERE, where the database decides them atomically.
    const { sql, params } = new PgDialect().sqlToQuery(stillClaimable("inv_1", NOW)!);
    expect(sql).toMatch(/"accepted_at" is null/);
    expect(sql).toMatch(/"declined_at" is null/);
    expect(sql).toMatch(/"expires_at" > \$\d/);
    expect(params).toContain("inv_1");
  });
});
