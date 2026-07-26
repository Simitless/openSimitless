/**
 * B25 — SEO for the public surfaces (legacy `tools/seoBuilder.js` +
 * `db/server/sitemap`). The SPA has no SSR, so link-preview scrapers and
 * crawlers that skip JavaScript get their HTML from the server: Caddy routes
 * `/robots.txt`, `/sitemap.xml` and (for known bot user agents) the public
 * page paths here, while humans keep getting the SPA from nginx.
 *
 * URL language schema (2026-07-26 decision): public routes reserve an
 * optional leading locale segment (`/fr/p/:token`); locale-less URLs stay
 * valid and auto-detect. Canonical and hreflang only ever point at the
 * explicit-locale variants, with the locale-less URL as `x-default`.
 */

/** Web UI locales — keep in sync with `apps/web/src/i18n` LOCALES. */
export const SITE_LOCALES = [
  "en",
  "fr",
  "de",
  "es",
  "pt",
  "sco",
  "gd",
  "cy",
  "hu",
  "sv",
  "nb",
  "fi",
] as const;

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export interface MetaPageInput {
  /** Public site origin, no trailing slash (e.g. https://simitless.com). */
  origin: string;
  /** Locale-less path of the page (e.g. /open/ws/app). */
  path: string;
  /** Explicit locale from the URL segment, if any. */
  locale?: string | null;
  title: string;
  description?: string | null;
  /** Absolute image URL for the og:image card, if any. */
  image?: string | null;
  /** Languages this page exists in; defaults to the UI locales. */
  locales?: readonly string[];
}

/**
 * Head-complete HTML for one public page: title/description, canonical to
 * the explicit-locale variant, hreflang alternates (+ locale-less
 * x-default), OpenGraph/Twitter cards, JSON-LD WebPage, and a minimal
 * readable body linking into the app.
 */
export function metaPage(input: MetaPageInput): string {
  const locales = input.locales?.length ? input.locales : SITE_LOCALES;
  const locale = input.locale && locales.includes(input.locale) ? input.locale : locales[0]!;
  const canonical = `${input.origin}/${locale}${input.path}`;
  const title = escapeHtml(input.title);
  const description = input.description ? escapeHtml(input.description) : null;

  const head: string[] = [
    `<meta charset="utf-8">`,
    `<meta name="viewport" content="width=device-width, initial-scale=1">`,
    `<title>${title}</title>`,
    ...(description ? [`<meta name="description" content="${description}">`] : []),
    `<link rel="canonical" href="${escapeHtml(canonical)}">`,
    ...locales.map(
      (lang) =>
        `<link rel="alternate" hreflang="${lang}" href="${escapeHtml(`${input.origin}/${lang}${input.path}`)}">`,
    ),
    `<link rel="alternate" hreflang="x-default" href="${escapeHtml(`${input.origin}${input.path}`)}">`,
    `<meta property="og:site_name" content="Simitless">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:title" content="${title}">`,
    ...(description ? [`<meta property="og:description" content="${description}">`] : []),
    `<meta property="og:url" content="${escapeHtml(canonical)}">`,
    `<meta property="og:locale" content="${escapeHtml(locale)}">`,
    ...(input.image ? [`<meta property="og:image" content="${escapeHtml(input.image)}">`] : []),
    `<meta name="twitter:card" content="${input.image ? "summary_large_image" : "summary"}">`,
    `<meta name="twitter:title" content="${title}">`,
    ...(description ? [`<meta name="twitter:description" content="${description}">`] : []),
    `<script type="application/ld+json">${JSON.stringify({
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: input.title,
      ...(input.description ? { description: input.description } : {}),
      url: canonical,
      inLanguage: locale,
    })}</script>`,
  ];

  return `<!doctype html><html lang="${escapeHtml(locale)}"><head>${head.join("")}</head><body><main style="font-family:system-ui,sans-serif;max-width:36rem;margin:4rem auto;padding:0 1rem"><h1>${title}</h1>${description ? `<p>${description}</p>` : ""}<p><a href="${escapeHtml(canonical)}">Open in Simitless</a></p></main></body></html>`;
}

export interface SitemapUrl {
  /** Locale-less absolute URL. */
  loc: string;
  lastmod?: Date | null;
  /** Languages the page exists in; hreflang alternates are emitted per language. */
  locales?: readonly string[];
}

/** One <url> per language variant, each carrying the full alternate set. */
export function sitemapXml(origin: string, urls: SitemapUrl[]): string {
  const items = urls.flatMap((url) => {
    const locales = url.locales?.length ? url.locales : SITE_LOCALES;
    const path = url.loc.startsWith(origin) ? url.loc.slice(origin.length) : url.loc;
    const alternates = [
      ...locales.map(
        (lang) =>
          `<xhtml:link rel="alternate" hreflang="${lang}" href="${escapeHtml(`${origin}/${lang}${path}`)}"/>`,
      ),
      `<xhtml:link rel="alternate" hreflang="x-default" href="${escapeHtml(`${origin}${path}`)}"/>`,
    ].join("");
    return locales.map(
      (lang) =>
        `<url><loc>${escapeHtml(`${origin}/${lang}${path}`)}</loc>${
          url.lastmod ? `<lastmod>${url.lastmod.toISOString()}</lastmod>` : ""
        }${alternates}</url>`,
    );
  });
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${items.join("")}</urlset>`;
}
