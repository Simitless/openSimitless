/**
 * What somebody is asked before an app is deleted.
 *
 * The app's custom domains are deleted with it (B111), and of everything
 * that goes they are the one thing other people hold: an address on a card,
 * a link on a site, a customer's bookmark. The question used to ask about
 * "ALL of its data" and leave the maker to learn about the address from
 * whoever next tried it. So the domains are named, because "its custom
 * domains" is easy to agree to and `crm.acme.com` is not.
 *
 * `domains` is undefined when the list could not be read. Then the question
 * says what is true whatever the list holds, and does not read as "there
 * are none": silence about a domain is the fault this is here to mend.
 */
export function deleteAppQuestion(
  name: string,
  domains: readonly string[] | undefined,
  listing: { title: string } | null | undefined,
): string {
  const really = `Really delete "${name}" and ALL of its data?`;
  // The marketplace sentence goes last before the final one, in every form
  // of the question, so that it is never the middle of a list of domains.
  const market = marketplaceSentence(listing);
  const final = market ? `${market} This cannot be undone.` : "This cannot be undone.";
  if (domains === undefined)
    return `${really} Any custom domain that opens it is removed with it and will stop working. ${final}`;
  if (domains.length === 0) return `${really} ${final}`;
  if (domains.length === 1)
    return `${really} Its custom domain ${domains[0]} is removed with it and will stop working. ${final}`;
  // One to a line: a browser's own dialog keeps line breaks, and ten names
  // in a sentence are not read.
  return `${really} Its custom domains are removed with it and will stop working:\n\n${domains.join("\n")}\n\n${final}`;
}

/**
 * B150 — what deleting the app does to its listing in the marketplace.
 *
 * Deleting an app takes its listing down. That is said here, before the
 * maker agrees, under the title other people see it by, which need not be
 * the app's name. The second half is there because the first reads as
 * though it reaches the people who installed it, and it does not: their
 * apps are copies.
 *
 * As with the domains: null is "not published" and says nothing; undefined
 * is "could not be read" and says what is true either way.
 */
function marketplaceSentence(listing: { title: string } | null | undefined): string {
  if (listing === null) return "";
  if (listing === undefined)
    return "If it is published in the marketplace, it is taken down from there too.";
  return `It is published in the marketplace as "${listing.title}" and is taken down from there; apps already installed from it are kept.`;
}

/**
 * Where the browser goes once the app is gone, when it cannot stay on the
 * hostname it is on. Null is "it can": carry on as the page would have.
 *
 * A custom domain that opens the app is deleted with it (B111). A maker who
 * pressed the button on that very domain used to be sent to the workspace's
 * page there, on a name that had stopped being this site's a moment before:
 * drawn from what the page already held, refused at the first thing that
 * changed anything, and behind a proxy that serves only the names it knows,
 * not served again. The platform's own address is the one place the
 * workspace is certain still to be.
 *
 * `here` is what the server said this hostname opens: null on the
 * platform's own host. A domain for the whole workspace, or for another
 * app, outlives this one and is stayed on.
 *
 * With no platform address to go to the answer is null, and the page does
 * what it did. That is the old fault, and better than a link to nowhere.
 */
export function addressAfterDelete(
  here: { appId: string | null } | null | undefined,
  appId: string,
  platformUrl: string | null | undefined,
  workspaceId: string,
): string | null {
  if (!here || here.appId !== appId) return null;
  if (!platformUrl) return null;
  return `${platformUrl.replace(/\/+$/, "")}/w/${workspaceId}`;
}
