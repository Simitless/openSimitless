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
export function deleteAppQuestion(name: string, domains: readonly string[] | undefined): string {
  const really = `Really delete "${name}" and ALL of its data?`;
  const final = "This cannot be undone.";
  if (domains === undefined)
    return `${really} Any custom domain that opens it is removed with it and will stop working. ${final}`;
  if (domains.length === 0) return `${really} ${final}`;
  if (domains.length === 1)
    return `${really} Its custom domain ${domains[0]} is removed with it and will stop working. ${final}`;
  // One to a line: a browser's own dialog keeps line breaks, and ten names
  // in a sentence are not read.
  return `${really} Its custom domains are removed with it and will stop working:\n\n${domains.join("\n")}\n\n${final}`;
}
