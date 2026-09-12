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
