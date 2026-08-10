import { randomBytes } from "node:crypto";
import { controlSchema } from "@simitless/core";
import { and, eq, isNull } from "drizzle-orm";
import { controlDb } from "../db/control";

const { guestClaims, users, workspaces, workspaceMembers } = controlSchema;

/**
 * Handing a guest account's work to a real one (B38).
 *
 * ## The problem
 *
 * An agent building an app for somebody with no account can create a guest
 * (`POST /api/auth/sign-in/anonymous`) and build in it — but the session lands
 * in the agent's process. The person's browser is a stranger to that account,
 * so the app it built sits somewhere they cannot open. Before this, the only
 * way round was to ask *them* to make the guest and paste back a token, which
 * is the manual step this removes.
 *
 * ## What a claim is, and what it deliberately is not
 *
 * Redeeming a claim **does not sign anybody into the guest account**. It moves
 * what the guest owns onto the account of whoever redeems it, after they have
 * signed in or signed up as themselves.
 *
 * That distinction is the entire security argument, and it is why this is not
 * the "one-time sign-in URL" it might have been. These links travel through
 * chat transcripts, screenshots and clipboard history. A leaked sign-in link
 * costs somebody their account; a leaked claim costs an app an agent built
 * moments ago, containing nothing but what the agent put in it. The blast
 * radius is the difference between a bad afternoon and a breach.
 *
 * The nearest thing already here is an invitation, and this follows it: a
 * unique token, an expiry, and a record of who redeemed it and when.
 *
 * ## Only a guest can be handed over
 *
 * Checked at **both** ends — minting and redeeming — because `is_anonymous` can
 * change in between (the guest may claim their own account in a browser while
 * the link sits unopened). A real account minting one of these would be an
 * account-takeover primitive with a convenience feature's name, so the check is
 * not a validation nicety; it is the feature's boundary.
 */

/**
 * How long a claim stands. Longer than a sign-in link would deserve — this is
 * an ownership transfer, not a session — but not open-ended: the guest it
 * points at is a throwaway, and a link that still works next month is a link
 * nobody remembers issuing.
 */
export const CLAIM_TTL_HOURS = 24;

/** Why a claim cannot be redeemed, or null when it can. */
export type ClaimRefusal = "unknown" | "expired" | "redeemed" | "not-a-guest" | "guest-receiver";

export interface ClaimRow {
  expiresAt: Date;
  redeemedAt: Date | null;
  /** Whether the account on offer is still a guest. */
  guest: boolean;
}

/**
 * The whole decision, as a pure function — the part worth testing exhaustively,
 * since every one of these answers is a door.
 *
 * Order matters: an expired claim on a converted account should read as
 * `not-a-guest` only if it would otherwise have been redeemable, so the
 * *state* of the offer is checked before the *state of the account*. A person
 * seeing "this link has expired" has a next step; "not a guest" is a sentence
 * about somebody else's account.
 */
export function claimRefusal(row: ClaimRow | null, now = new Date()): ClaimRefusal | null {
  if (!row) return "unknown";
  if (row.redeemedAt) return "redeemed";
  if (row.expiresAt.getTime() <= now.getTime()) return "expired";
  if (!row.guest) return "not-a-guest";
  return null;
}

/** What a refusal should say to whoever opened the link. */
export function claimRefusalMessage(refusal: ClaimRefusal): string {
  switch (refusal) {
    case "redeemed":
      return "this link has already been used";
    case "expired":
      return "this link has expired";
    case "not-a-guest":
      // The guest signed up on their own before the link was opened, which
      // means the work is already somebody's — not lost, just not on offer.
      return "this work already belongs to an account";
    case "guest-receiver":
      return "sign in or create an account first — this cannot move to another guest";
    default:
      return "this link is not valid";
  }
}

/**
 * Mint a claim for a guest account. Returns the token, or null when the
 * account is not a guest — the caller turns that into a refusal.
 *
 * Any earlier unredeemed claim for the same guest is expired on the spot. A
 * person who asks twice means the first link went astray, and two live links
 * to the same hand-over is one more than the situation needs.
 */
export async function mintGuestClaim(userId: string, now = new Date()): Promise<string | null> {
  const [user] = await controlDb
    .select({ isAnonymous: users.isAnonymous })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (user?.isAnonymous !== true) return null;

  await controlDb
    .update(guestClaims)
    .set({ expiresAt: now })
    .where(and(eq(guestClaims.userId, userId), isNull(guestClaims.redeemedAt)));

  const token = randomBytes(32).toString("base64url");
  await controlDb.insert(guestClaims).values({
    userId,
    token,
    expiresAt: new Date(now.getTime() + CLAIM_TTL_HOURS * 60 * 60 * 1000),
  });
  return token;
}

export interface ClaimOffer {
  workspaces: { id: string; name: string }[];
}

/** Read a claim and what it would hand over, or the reason it cannot. */
export async function readGuestClaim(
  token: string,
  now = new Date(),
): Promise<{ userId: string; offer: ClaimOffer } | { refusal: ClaimRefusal }> {
  const [row] = await controlDb
    .select({
      userId: guestClaims.userId,
      expiresAt: guestClaims.expiresAt,
      redeemedAt: guestClaims.redeemedAt,
      isAnonymous: users.isAnonymous,
    })
    .from(guestClaims)
    .innerJoin(users, eq(users.id, guestClaims.userId))
    .where(eq(guestClaims.token, token))
    .limit(1);

  const refusal = claimRefusal(
    row
      ? { expiresAt: row.expiresAt, redeemedAt: row.redeemedAt, guest: row.isAnonymous === true }
      : null,
    now,
  );
  if (refusal || !row) return { refusal: refusal ?? "unknown" };

  const owned = await controlDb
    .select({ id: workspaces.id, name: workspaces.name })
    .from(workspaces)
    .where(eq(workspaces.createdBy, row.userId));
  return { userId: row.userId, offer: { workspaces: owned } };
}

/**
 * Give the guest's workspaces to `userId`, and burn the claim.
 *
 * Only workspaces the guest **created** move. A guest could in principle have
 * been invited into somebody else's workspace; carrying that across would hand
 * a stranger a membership its owner granted to somebody else.
 *
 * The guest user itself is left alone rather than deleted. It owns nothing
 * afterwards, the dormancy sweep collects it in its own time, and a delete here
 * would race whatever session is still holding it — the agent's, most likely,
 * which may still be writing records into the app it just handed over.
 */
export async function redeemGuestClaim(
  token: string,
  userId: string,
  now = new Date(),
): Promise<{ workspaces: { id: string; name: string }[] } | { refusal: ClaimRefusal }> {
  const read = await readGuestClaim(token, now);
  if ("refusal" in read) return read;

  // The work has to land somewhere that survives. Moving it to a second guest
  // is legal and lateral — that guest could claim it in turn — but it leaves
  // the person one throwaway further from owning anything, which is the
  // opposite of what they clicked the link for.
  const [receiver] = await controlDb
    .select({ isAnonymous: users.isAnonymous })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (receiver?.isAnonymous === true) return { refusal: "guest-receiver" };

  if (read.userId === userId) {
    // Redeeming your own guest account changes nothing and marks the link
    // used, which would strand the work. Nothing to do, no harm done.
    return { workspaces: read.offer.workspaces };
  }

  for (const workspace of read.offer.workspaces) {
    await controlDb
      .update(workspaces)
      .set({ createdBy: userId })
      .where(eq(workspaces.id, workspace.id));
    await controlDb
      .insert(workspaceMembers)
      .values({ workspaceId: workspace.id, userId, role: "owner" })
      .onConflictDoNothing();
    // The guest's own membership goes, so the account left behind holds
    // nothing — that is what makes it safe to leave to the sweep.
    await controlDb
      .delete(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspace.id),
          eq(workspaceMembers.userId, read.userId),
        ),
      );
  }

  await controlDb
    .update(guestClaims)
    .set({ redeemedBy: userId, redeemedAt: now })
    .where(eq(guestClaims.token, token));

  return { workspaces: read.offer.workspaces };
}
