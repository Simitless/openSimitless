import type { PortalInviteResult } from "./api";
import type { TranslationKey } from "./i18n";

type Translate = (key: TranslationKey, params?: Record<string, string>) => string;

/**
 * B147 — what to tell a maker about the list they just invited.
 *
 * Every address is answered for by name, apart from the ones that simply
 * worked: "184 invited" about a list of 190 leaves the maker to find the
 * six, and the six are the customers who will ring next week to say they
 * cannot get in.
 *
 * A count beside a label rather than a sentence about people ("Invited: 3"),
 * so that no dictionary has to agree a noun with a number: the twelve
 * languages have five plural systems between them and this app's
 * translations have none.
 */
export function inviteSummary(result: PortalInviteResult, t: Translate): string[] {
  const lines: string[] = [];
  if (result.invited.length > 0) {
    lines.push(
      t(result.mailed ? "portalInvite.resultMailed" : "portalInvite.resultNotMailed", {
        count: String(result.invited.length),
      }),
    );
  }
  const named: [TranslationKey, string[]][] = [
    ["portalInvite.resultAlready", result.already],
    ["portalInvite.resultHasAccess", result.hasAccess],
    ["portalInvite.resultInvalid", result.invalid],
  ];
  for (const [key, addresses] of named) {
    if (addresses.length > 0) lines.push(t(key, { list: addresses.join(", ") }));
  }
  return lines;
}

/**
 * What is left in the box once a list has been sent: the pieces that were
 * not addresses, to be corrected where they were typed. Everything that
 * was understood is gone, so sending again does not invite anybody twice.
 */
export function leftToCorrect(result: Pick<PortalInviteResult, "invalid">): string {
  return result.invalid.join("\n");
}
