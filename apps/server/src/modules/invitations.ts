import { controlSchema } from "@simitless/core";
import { and, eq, gt, isNull, type SQL } from "drizzle-orm";
import { controlDb } from "../db/control";

const { invitations, workspaces } = controlSchema;

/**
 * Reading an invitation by its token, and saying why it cannot be used.
 *
 * The token IS the grant — it arrived in an email addressed to the invitee —
 * so this is readable without a session, which is what lets the invite page
 * say "join Acme as an editor" to somebody who does not have an account yet.
 * Until 2026-08-14 the only reader was behind `requireUser`, so the most
 * common invitation journey there is (a new colleague, emailed a link) met the
 * platform's ordinary sign-in card with no mention of the invitation at all.
 *
 * The four refusals are kept apart because they mean different things to the
 * person holding the link: "already used" tells them to just sign in, while
 * "expired" tells them to ask for another. Only "not found" is silent about
 * detail, and it has to be — a guessed token must learn nothing.
 */
export type InvitationRow = {
  workspaceName: string;
  role: string;
  acceptedAt: Date | null;
  declinedAt: Date | null;
  expiresAt: Date;
};

export type InvitationState =
  | { ok: true; workspaceName: string; role: string }
  | { ok: false; status: 404; reason: "not-found" }
  | { ok: false; status: 410; reason: "accepted" | "declined" | "expired" };

/** The pure half: a row (or its absence) and a clock become an answer. */
export function invitationState(row: InvitationRow | null | undefined, now: Date): InvitationState {
  if (!row) return { ok: false, status: 404, reason: "not-found" };
  if (row.acceptedAt) return { ok: false, status: 410, reason: "accepted" };
  if (row.declinedAt) return { ok: false, status: 410, reason: "declined" };
  // `<=` rather than `<`: an invitation whose expiry is exactly now has run
  // out. The boundary is arbitrary either way, but a TTL that lets the last
  // millisecond through is the kind of thing that only ever shows up as a
  // flaky test.
  if (row.expiresAt.getTime() <= now.getTime())
    return { ok: false, status: 410, reason: "expired" };
  return { ok: true, workspaceName: row.workspaceName, role: row.role };
}

/**
 * L5 — the condition an accept's UPDATE claims the invitation under.
 *
 * The same three refusals as {@link invitationState}, stated as SQL so the
 * database decides them at the moment of the write. Checked in JavaScript
 * first and then written unconditionally, two holders of one token could both
 * pass the check and both join; as the UPDATE's own WHERE, exactly one row
 * comes back, to exactly one of them.
 */
export function stillClaimable(invitationId: string, now: Date): SQL | undefined {
  return and(
    eq(invitations.id, invitationId),
    isNull(invitations.acceptedAt),
    isNull(invitations.declinedAt),
    gt(invitations.expiresAt, now),
  );
}

/** The thin caller: the same answer, from the control plane. */
export async function readInvitation(token: string, now = new Date()): Promise<InvitationState> {
  const [row] = await controlDb
    .select({
      workspaceName: workspaces.name,
      role: invitations.role,
      acceptedAt: invitations.acceptedAt,
      declinedAt: invitations.declinedAt,
      expiresAt: invitations.expiresAt,
    })
    .from(invitations)
    .innerJoin(workspaces, eq(workspaces.id, invitations.workspaceId))
    .where(eq(invitations.token, token))
    .limit(1);
  return invitationState(row, now);
}
