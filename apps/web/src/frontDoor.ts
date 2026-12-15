/**
 * B152 — what a signed-out visitor meets at `/`.
 *
 * The open build's `/` is the sign-in form: a self-hosted deployment is its
 * owner's internal tool, and nearly everybody who opens it has an account.
 * A build with a branded landing (M47's `CommercialLanding`) is a product
 * with a public front, and its `/` is where search results and typed
 * addresses arrive: somebody who has never heard of it met a login box
 * before learning what it was. There, a visitor goes to the landing.
 *
 * Asking for the form is one parameter: `?signin=1` (the landing's "Sign in",
 * the public pages' header, the reset-password page) or `?signup=1` (the
 * landing's "Start free", which already existed). Both work in the open
 * build too, where they change nothing.
 */

/** Where every "Sign in" link in the platform points. */
export const SIGN_IN_HREF = "/?signin=1";

export interface Visitor {
  /** The path being opened. Only `/` itself is a front door here. */
  pathname: string;
  /** The search string of the address, `?` included or not. */
  search: string;
  /** The build has a branded landing at `/welcome`. */
  hasLanding: boolean;
  /**
   * What this host points at (B109). A custom domain names its own front
   * door, which the router has already decided; this is about the
   * platform's own host, where the answer is none.
   */
  hostTarget: unknown;
}

const asksForTheForm = (search: string): boolean => {
  const params = new URLSearchParams(search);
  return params.get("signin") === "1" || params.get("signup") === "1";
};

/** `true` when a signed-out visitor should be sent to the landing. */
export function sendsVisitorToLanding(visitor: Visitor): boolean {
  return (
    visitor.hasLanding &&
    visitor.pathname === "/" &&
    !visitor.hostTarget &&
    !asksForTheForm(visitor.search)
  );
}
