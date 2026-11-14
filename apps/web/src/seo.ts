import { useEffect } from "react";
import { isLanguage, LANG_STORAGE_KEY, LOCALES, type Language } from "./i18n";

/**
 * B25 — client-side head management for the public pages (legacy
 * `startup/client/seo.js`) and the optional leading locale URL segment.
 *
 * URL schema (2026-07-26 decision): public routes accept `/fr/p/:token`
 * style URLs; locale-less URLs stay valid and auto-detect. Internally the
 * router only knows locale-less paths — a prefix on entry selects the
 * language and is then stripped. Canonical/hreflang tags always point at
 * the explicit-locale variants, locale-less as x-default.
 */

/**
 * Route prefixes that are public and accept a locale segment.
 *
 * Every public page belongs here, not only the ones that existed when the
 * prefix was introduced. The server's `sitemap.xml` lists `/fr/templates`,
 * `/fr/security` and the rest as the addresses for a search engine to index
 * (routes/seo.ts), and for as long as this list stopped at the first five,
 * each of those was an address the app itself answered with "Not Found".
 */
export const PUBLIC_PREFIXES = [
  "welcome",
  "p",
  "open",
  "create",
  "portal",
  "templates",
  "marketplace",
  "security",
  "your-data",
  "how-to-compare",
  "terms",
  "privacy",
] as const;

export function consumeLocalePrefix(pathname: string): {
  locale: Language | null;
  path: string;
} {
  const match = /^\/([^/]+)(\/.*)$/.exec(pathname);
  if (!match) return { locale: null, path: pathname };
  const [, head, rest] = match as unknown as [string, string, string];
  const firstOfRest = rest.split("/")[1] ?? "";
  if (isLanguage(head) && (PUBLIC_PREFIXES as readonly string[]).includes(firstOfRest))
    return { locale: head, path: rest };
  return { locale: null, path: pathname };
}

/**
 * Boot shim: if the URL carries a locale prefix on a public path, persist
 * that language choice and strip the prefix before the router looks at the
 * location. Call once, before the router is created.
 */
export function applyLocalePrefix(): void {
  if (typeof window === "undefined") return;
  const { locale, path } = consumeLocalePrefix(window.location.pathname);
  if (!locale) return;
  try {
    localStorage.setItem(LANG_STORAGE_KEY, locale);
  } catch {
    // Storage may be unavailable (private mode) — the page still renders.
  }
  window.history.replaceState(null, "", path + window.location.search + window.location.hash);
}

export function hreflangEntries(origin: string, path: string): { lang: string; href: string }[] {
  return [
    ...Object.keys(LOCALES).map((lang) => ({ lang, href: `${origin}/${lang}${path}` })),
    { lang: "x-default", href: `${origin}${path}` },
  ];
}

const TAG_ATTR = "data-simtag";

/** Replace the head tags this module owns (marked data-simtag, legacy-style). */
export function applyPublicMeta(input: {
  title: string;
  description?: string | null;
  /** Locale-less path of the page; defaults to the current one. */
  path?: string;
  locale: Language;
}): void {
  if (typeof document === "undefined") return;
  const path = input.path ?? window.location.pathname;
  const origin = window.location.origin;
  const canonical = `${origin}/${input.locale}${path}`;

  document.title = input.title;
  document.documentElement.lang = input.locale;
  for (const stale of document.head.querySelectorAll(`[${TAG_ATTR}]`)) stale.remove();

  const add = (tag: "meta" | "link", attrs: Record<string, string>) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    node.setAttribute(TAG_ATTR, "1");
    document.head.append(node);
  };

  if (input.description) add("meta", { name: "description", content: input.description });
  add("link", { rel: "canonical", href: canonical });
  for (const { lang, href } of hreflangEntries(origin, path))
    add("link", { rel: "alternate", hreflang: lang, href });
  add("meta", { property: "og:site_name", content: "Simitless" });
  add("meta", { property: "og:type", content: "website" });
  add("meta", { property: "og:title", content: input.title });
  if (input.description) add("meta", { property: "og:description", content: input.description });
  add("meta", { property: "og:url", content: canonical });
}

/** Hook form for public pages; re-applies when the inputs change. */
export function usePageMeta(
  title: string | null | undefined,
  description: string | null | undefined,
  locale: Language,
): void {
  useEffect(() => {
    if (!title) return;
    applyPublicMeta({ title, description, locale });
  }, [title, description, locale]);
}
