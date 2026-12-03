import { z } from "zod";
import { type HostSite, publicPathOn } from "./hostSite";
import type { PublicAddress } from "./publicAddress";

/**
 * B147 — letting a named person into a portal.
 *
 * A portal either accepts sign-ups or it does not. Where it does not — a
 * supplier list, a client area — there was no way to let one particular
 * person in: the maker could list who had access, revoke it, and put
 * somebody in an organisation, and could not add anybody. The only way was
 * to switch sign-ups on, ask the customer to sign up, and switch them off,
 * and for as long as that took anybody with the address could let
 * themselves in.
 *
 * So the maker names addresses, and an address that proves itself is let
 * in. An invitation is a row keyed by the address
 * (`portal_invitations`), with no token on it: an entry on an allow-list.
 * What lets somebody in is signing in with that address, verified — by an
 * emailed link, through the platform, with a social provider; all of them
 * arrive at the portal's one `claim` and are told apart by nothing. There
 * is nothing in an invitation to steal or to forward.
 *
 * This file is the rules, as pure functions; `routes/portal.ts` is what
 * needs a database.
 */

/**
 * How many addresses one request may name. A pasted list is the ordinary
 * way to fill a client area, and two hundred is a customer list; it is also
 * two hundred emails this deployment sends on a maker's word, which is why
 * it is not two thousand.
 */
export const MAX_ADDRESSES = 200;

const address = z.email().max(254);

/** An address as it is stored and compared: trimmed, lower-cased. */
export function normaliseAddress(raw: string): string {
  return raw.trim().toLowerCase();
}

export interface ParsedAddresses {
  /** Valid, normalised, each once, in the order first written. */
  addresses: string[];
  /** What was written that is not an address, as it was written. */
  invalid: string[];
}

/**
 * The addresses in what a maker typed or pasted.
 *
 * Pasted from wherever the list lives: one to a line, separated by commas
 * or semicolons, or as a mail program writes them, `Cass Jones
 * <cass@example.com>`. A name beside an address is dropped. Something with
 * no address in it at all is **reported, not skipped**: `cass.example.com`
 * is a typing mistake, and an invitation that silently was not made is a
 * customer who is told no next week.
 */
export function parseAddresses(input: string | readonly string[]): ParsedAddresses {
  const items = (typeof input === "string" ? [input] : input)
    // A quoted name before a bracketed address goes first, whole: `"Jones,
    // Cass" <cass@example.com>` has a comma in it that separates nothing.
    .map((piece) => piece.replace(/"[^"\r\n]*"\s*(?=<)/g, ""))
    .flatMap((piece) => piece.split(/[,;\r\n\t]+/))
    .map((item) => item.trim())
    .filter((item) => item !== "");
  const addresses: string[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const bracketed = /<([^<>]*)>/.exec(item)?.[1];
    const candidates =
      bracketed !== undefined
        ? [bracketed]
        : item.split(/\s+/).filter((token) => token.includes("@"));
    if (candidates.length === 0) {
      invalid.push(item);
      continue;
    }
    for (const candidate of candidates) {
      // Quotes and brackets a list was wrapped in; never part of an address.
      const cleaned = normaliseAddress(candidate.replace(/^["'(]+|["').]+$/g, ""));
      if (!address.safeParse(cleaned).success) {
        invalid.push(candidate);
        continue;
      }
      if (seen.has(cleaned)) continue;
      seen.add(cleaned);
      addresses.push(cleaned);
    }
  }
  return { addresses, invalid };
}

/**
 * The addresses an account has **proved** are its own: the one it signs in
 * with, once verified, and its verified secondary addresses.
 *
 * The rule a workspace invitation is listed by (`routes/members.ts`), and
 * for its reason: sign-up does not prove an address. If an unverified one
 * counted, registering `cass@acme.com` would be all it took to walk into
 * every portal Acme's suppliers had invited Cass to.
 */
export function provenAddresses(
  account: { email?: string | null; emailVerified?: boolean | null } | null | undefined,
  verifiedSecondaries: readonly string[],
): string[] {
  const proved = [account?.emailVerified === true ? account.email : null, ...verifiedSecondaries]
    .filter((email): email is string => typeof email === "string" && email.trim() !== "")
    .map(normaliseAddress);
  return [...new Set(proved)];
}

/**
 * The role an invitation gives, read as a grant's is (`endUserRoleOf`):
 * only the exact word is an organisation's admin, and anything else is a
 * member. The column is free text, and what is read out of it decides who
 * can see an organisation's people.
 */
export function invitedRole(role: unknown): "admin" | "member" {
  return role === "admin" ? "admin" : "member";
}

/** A verified custom domain of the workspace, and what it is a name for. */
export interface PortalDomain {
  domain: string;
  /** Null when it is the whole workspace's. */
  appId: string | null;
  verifiedAt: Date | null;
}

/**
 * The domain a portal's link is written on, if the workspace has one that
 * is a name for it: the app's own before the workspace's, and of several
 * the one proved first, which is the one its customers have known longest.
 * Null is "the platform's address".
 */
export function domainForPortal(
  domains: readonly PortalDomain[],
  appId: string,
): PortalDomain | null {
  const proved = domains
    .filter((each) => each.verifiedAt !== null && (each.appId === appId || each.appId === null))
    .sort((a, b) => {
      // The app's own first: `/portal` there, and nothing else to read.
      if ((a.appId === null) !== (b.appId === null)) return a.appId === null ? 1 : -1;
      return (a.verifiedAt?.getTime() ?? 0) - (b.verifiedAt?.getTime() ?? 0);
    });
  return proved[0] ?? null;
}

/**
 * Where a portal is, as its customers reach it.
 *
 * On its own domain where it has one (B133 sends its sign-in links there
 * too), and otherwise on the platform. `origin` is the domain's or the
 * platform's, scheme and port included; `address` is the app's public
 * name, which a portal's app has by having a portal.
 *
 * The path is the one the web app reads back (`publicPathOn`), so the two
 * cannot come to disagree about what a short address means.
 */
export function portalUrl(where: {
  origin: string;
  /** What the origin's host is a name for; null on the platform. */
  site: HostSite | null;
  address: PublicAddress;
}): string {
  return `${where.origin.replace(/\/+$/, "")}${publicPathOn(where.site, "portal", where.address)}`;
}

/** The name of the part of the link that says who was invited. */
export const INVITED_AS = "as";

/**
 * The link in the invitation's email: the portal, and who it is for.
 *
 * **Not a sign-in link.** One of those lasts five minutes here, and an
 * invitation is read the next morning; a longer-lived one would be a
 * credential sitting in an inbox, which is the thing an invitation with no
 * token on it was designed not to be. The link opens the portal's sign-in
 * card with the address filled in, and the card's one button sends the
 * five-minute link, to that address, when its owner is there to use it.
 *
 * After the `#`, so that the address is the browser's to read and is in no
 * server's log and no `Referer`.
 */
export function invitationLink(portal: string, email: string): string {
  return `${portal}#${INVITED_AS}=${encodeURIComponent(email)}`;
}

/** What became of each address a maker named. */
export interface InviteOutcome {
  /** Invited now. */
  invited: string[];
  /** Already invited; the organisation and role were brought up to date. */
  already: string[];
  /** Already in: this address is the sign-in address of somebody with access. */
  hasAccess: string[];
}

/**
 * Sort the addresses a maker named by what there is to do for each.
 *
 * Somebody who already has access is not invited again: the invitation
 * would sit there for good, since nobody without access will ever come to
 * spend it, and the maker's list of who is still to arrive would be wrong.
 */
export function sortInvites(
  addresses: readonly string[],
  known: { pending: ReadonlySet<string>; withAccess: ReadonlySet<string> },
): InviteOutcome {
  const outcome: InviteOutcome = { invited: [], already: [], hasAccess: [] };
  for (const each of addresses) {
    if (known.withAccess.has(each)) outcome.hasAccess.push(each);
    else if (known.pending.has(each)) outcome.already.push(each);
    else outcome.invited.push(each);
  }
  return outcome;
}
