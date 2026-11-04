/**
 * The HTML the server writes itself.
 *
 * Almost everything a visitor sees is React, which escapes by construction.
 * A handful of responses are not, and cannot be: the SEO pages a crawler
 * reads without running JavaScript, a printable document, the landing an
 * emailed link opens. Those are template literals, where escaping is
 * something a person has to remember at every `${}` — and the audit that
 * added this module found three places nobody had.
 *
 * One implementation rather than one per file. There were two, differing in
 * whether they escaped an apostrophe, and the difference was not a decision
 * anybody made.
 */

/** Text, for anywhere in an HTML document that is not a `<script>`. */
export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * A URL that is safe to put in an `href` or `src` the server writes, or null.
 *
 * Escaping keeps a value inside its attribute; it says nothing about the
 * scheme, and `javascript:` survives it intact. So only two shapes pass:
 * `http(s):` URLs, and same-origin paths — which is where our own storage
 * drivers put files (`/files/…`, `/api/workspaces/…/files/…`). A leading `//`
 * or `/\` is refused with the rest: browsers read both as another host.
 *
 * Parsed with the WHATWG parser rather than matched with a regex, because the
 * browser parses it that way too — it strips the tab in `java\tscript:`, and a
 * regex written against the raw string would not.
 */
export function safeUrl(value: string): string | null {
  // Tabs and newlines first: the browser drops them anywhere in a URL, so
  // `/\t/evil.example` is a protocol-relative link by the time it is followed.
  const url = value.replaceAll(/[\t\n\r]/g, "").trim();
  if (/^\/(?![/\\])/.test(url)) return url;
  try {
    const { protocol } = new URL(url);
    return protocol === "http:" || protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

/**
 * JSON for the body of a `<script>` element.
 *
 * `JSON.stringify` is not HTML-safe: it leaves `</script>` exactly as it
 * found it, and the HTML parser ends the element at that string whatever the
 * JSON meant — everything after it is markup. That is how an application's
 * own name became script on a page anonymous visitors read.
 *
 * Escaping `<` is the whole of the fix and not a subset of it: `</script`
 * and `<!--`, the only two sequences that can end or reshape a script
 * element, both start with it. `<` is a JSON string escape, so the
 * value a parser reads back is byte-identical to what it was.
 */
export function scriptJson(value: unknown): string {
  return JSON.stringify(value).replaceAll("<", "\\u003c");
}

/**
 * The policy for a document a *tenant* wrote: a doc template rendered for
 * printing.
 *
 * Escaping and sanitising are what keep script out of it; this is what keeps
 * script from running if one of them is ever wrong. `sandbox` without
 * `allow-scripts` means no script executes whatever the markup says — not an
 * inline one, not a `javascript:` link, not an event handler — and
 * `default-src 'none'` stops it loading any either. What a print layout needs
 * is let back in by name: inline styles and `<style>` (the sanitiser allows
 * both, for page breaks and `@media print`), and images from here or the web.
 *
 * The sandbox keeps `allow-same-origin` on purpose. Without it the document
 * gets an opaque origin, the browser stops sending the session cookie with its
 * image requests, and every attached image — served from `/files/`, behind
 * that cookie — goes blank. Same-origin is only dangerous alongside
 * `allow-scripts`, which is never granted. Popups may escape the sandbox so
 * that a link in an invoice opens as an ordinary page, and modals are allowed
 * so the browser's print dialog is not refused.
 */
export const TENANT_DOCUMENT_CSP = [
  "sandbox allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-modals",
  "default-src 'none'",
  "img-src 'self' data: https: http:",
  "style-src 'unsafe-inline'",
  "font-src 'self' data: https:",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'self'",
].join("; ");

/**
 * The policy for the platform's own small pages — the email-verification
 * landing, the unsubscribe confirmation, a crawler's meta page. Inline styles
 * and nothing else: none of them has a script, a form or a reason to be framed,
 * so none is allowed one. (The JSON-LD block on a meta page is data, not
 * script, and CSP does not govern it.)
 */
export const PLATFORM_PAGE_CSP = [
  "default-src 'none'",
  "style-src 'unsafe-inline'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ");

/**
 * Mark a reply as an HTML page with its policy.
 *
 * One call rather than three headers at each site, because the failure this
 * guards against is a page that sets its content type and forgets the rest —
 * which is what every one of these did.
 */
export function htmlPage(reply: { header(name: string, value: string): unknown }, csp: string) {
  reply.header("Content-Type", "text/html; charset=utf-8");
  reply.header("X-Content-Type-Options", "nosniff");
  reply.header("Content-Security-Policy", csp);
}
