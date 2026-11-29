/**
 * B141 — when the session "is pending", and when it only looks it.
 *
 * Pages ask one question of the session before they draw anything: has it
 * been read? Until it has, a signed-in person and a stranger look the same,
 * and drawing the sign-in form for the first would be a flash of the wrong
 * page. So while the session is pending the shell draws nothing but
 * "Loading…", and so do the portal, the invitation and the hand-over.
 *
 * The auth client's own `isPending` does not mean that. It is true on the
 * first read, and for somebody **signed out** it is true again on every
 * re-read after it (`isPending: data === null`, in its query atom) — and it
 * re-reads on its own:
 *
 * - when the tab becomes visible again;
 * - when the browser comes back online;
 * - when another tab signs in or out;
 * - after every step of a sign-in.
 *
 * Taken at its word, each of those blanked the page and built a new one. A
 * visitor who typed their address, went to another tab for their password
 * and came back found the form empty. An error they were reading was gone.
 * On the second-factor screen the challenge was drawn, torn down ten
 * milliseconds later by the re-read the sign-in itself had set off, and
 * drawn again: a code typed into the first went into a field that no longer
 * existed, and "Verify" did nothing and said nothing.
 *
 * So the question the pages mean is asked instead: **has the session been
 * answered once?** After that a re-read is the auth client's business. If
 * it comes back with a session the page becomes the app; if it comes back
 * with none, nothing has changed and nothing is redrawn.
 *
 * - _Rejected: turning the client's re-reads off._ They are what makes a
 *   sign-in in one tab show in another, and a session ended elsewhere stop
 *   here. The re-read was never the fault; blanking the page for it was.
 * - _Rejected: fixing it in each page._ Four pages ask, and a fifth would
 *   have to remember. They all read the session through one hook.
 *
 * Pure: `auth-client.ts` keeps the one bit of state and calls this.
 */

/** What the auth client says about the session, as far as this cares. */
export interface SessionState {
  isPending: boolean;
}

/**
 * The same state, pending only until the session has been answered once.
 *
 * `answered` is whether it had been before this look; the second value is
 * whether it has been now, to be kept for the next.
 */
export function pendingUntilAnswered<T extends SessionState>(
  state: T,
  answered: boolean,
): [state: T, answered: boolean] {
  if (!state.isPending) return [state, true];
  // Pending and never answered: the first read. Pending again afterwards: a
  // re-read, and what was known before it still stands until it says other.
  return answered ? [{ ...state, isPending: false }, true] : [state, false];
}
