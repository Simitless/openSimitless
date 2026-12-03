/**
 * B138 — what a portal's page shows, from what it knows.
 *
 * The page used to ask one question, "is there a session, and did reading
 * my access work?", and draw the sign-in card on any no. That folded three
 * different people into one:
 *
 * - somebody **not signed in**, who the card is for;
 * - somebody signed in whose access is **still being worked out** — a portal
 *   that accepts sign-ups grants it on arrival (an emailed link, the door
 *   through the platform, a social sign-in all land here holding a session
 *   and no grant), and for as long as that took they were shown a form
 *   asking them to sign in;
 * - somebody signed in who **has no access and will not get any** — the
 *   portal is by invitation and this address was not invited — for whom the
 *   card simply stayed. On a custom domain it was a loop: the card offers
 *   the door through the platform (B134), which hands them straight back to
 *   the card.
 *
 * So the answers are told apart, and the card is drawn for the first person
 * only.
 *
 * Pure, so that every combination can be tried without a browser: the page
 * (`pages/PortalPage.tsx`) gathers the facts and draws what this names.
 */

/** Where the one attempt to be granted access has got to. */
export type Claim =
  /** Not asked yet. */
  | "idle"
  /** Asked, or granted and reading the access that came of it. */
  | "asking"
  /** Granted, and the access has been read again. */
  | "granted"
  /** Refused: this portal does not grant access for the asking. */
  | "refused";

export type PortalView =
  /** Something is still being read. Nothing is decided, so nothing is drawn. */
  | "loading"
  /** There is no portal here, for anybody. */
  | "unavailable"
  /** Nobody is signed in: the sign-in card. */
  | "sign-in"
  /** Somebody is signed in, and this portal has not let them in. */
  | "no-access"
  /** The page could not find out. Not the same as being told no. */
  | "failed"
  /** The portal. */
  | "portal";

export interface PortalFacts {
  /** The session is still being read. */
  sessionPending: boolean;
  signedIn: boolean;
  /** The public description of this portal is still being read. */
  metaLoading: boolean;
  /** Whether there is a portal here at all; undefined if that could not be read. */
  portalExists: boolean | undefined;
  /** My access has been read. */
  accessLoaded: boolean;
  /** The status the server refused it with, 0 for no answer at all, or null. */
  accessRefusedWith: number | null;
  claim: Claim;
}

export function portalView(facts: PortalFacts): PortalView {
  if (facts.sessionPending || facts.metaLoading) return "loading";
  // Nothing published here, or no such app: say so, to anybody. The wording
  // is the same either way on purpose — a portal that has been taken down
  // and an app id that was never real are the same fact to somebody holding
  // the link.
  if (facts.portalExists === false) return "unavailable";
  if (!facts.signedIn) return "sign-in";
  if (facts.accessLoaded) return "portal";
  if (facts.accessRefusedWith === null) return "loading";
  // The session the browser believed in is not one the server knows any
  // more: that person is not signed in, whatever the page thought.
  if (facts.accessRefusedWith === 401) return "sign-in";
  // Told no. Whether that is the last word depends on the one thing that can
  // change it, which is asked exactly once.
  if (facts.accessRefusedWith === 403) {
    return facts.claim === "idle" || facts.claim === "asking" ? "loading" : "no-access";
  }
  // No answer, or the server's own failure: not a statement about access,
  // and not to be reported as one.
  return "failed";
}

/** Whether to ask to be granted access now: signed in, told no, never asked. */
export function shouldClaim(facts: Pick<PortalFacts, "signedIn" | "accessRefusedWith" | "claim">) {
  return facts.signedIn && facts.accessRefusedWith === 403 && facts.claim === "idle";
}

/**
 * B147 — who a visit is for, when it came from an invitation's email.
 *
 * The email's link is the portal's address with the invited address after
 * the `#` (`invitationLink`, `apps/server/src/modules/portalInvitations.ts`),
 * so the sign-in card can open with it filled in: the one thing an invited
 * person has to get right is which of their addresses to use, and typing a
 * different one gets them a page saying they have no access.
 *
 * It is only ever **shown and filled in**. Nothing is sent because a link
 * was opened — mail scanners open links, and one that asked for a sign-in
 * link on arrival would have every invitation answered by a robot.
 *
 * Anybody can write anything after a `#`, so it is believed only as far as
 * looking like an address; what it then does is what typing it would do.
 */
export function invitedAddress(hash: string): string | null {
  const value = new URLSearchParams(hash.replace(/^#/, "")).get("as")?.trim() ?? "";
  if (value.length > 254 || !/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(value)) return null;
  return value;
}

export type CardMode = "signup" | "login" | "magic";

/**
 * Which way in the sign-in card opens on, before anybody has chosen.
 *
 * Somebody invited is offered the emailed link where there is one: it needs
 * no account and no password, and following it is what proves the address,
 * which is the one thing their invitation is waiting for. A password would
 * get somebody with an unconfirmed account a page saying no.
 *
 * Otherwise as it was: creating an account where the portal accepts that,
 * and logging in where it does not — the tab that cannot work must not be
 * the one a visitor lands on.
 */
export function openingMode(facts: {
  invited: boolean;
  canMail: boolean;
  canSignUp: boolean;
}): CardMode {
  if (facts.invited && facts.canMail) return "magic";
  return facts.canSignUp ? "signup" : "login";
}
