/**
 * M58 P2 — which content language a public-page visitor sees. Explicit
 * choice (switcher / ?lang= in the URL) wins, then the UI language when the
 * app declares it, else the app default (null → server serves defaults).
 * Only declared languages are ever honoured — the server enforces the same.
 */
export function effectiveContentLang(
  urlLang: string | null,
  chosen: string | null,
  uiLanguage: string,
  contentLangs: readonly string[] | undefined,
): string | null {
  const declared = contentLangs ?? [];
  if (declared.length === 0) return null;
  for (const candidate of [chosen, urlLang]) {
    if (candidate === "") return null; // explicit "default" choice
    if (candidate && declared.includes(candidate)) return candidate;
  }
  return declared.includes(uiLanguage) ? uiLanguage : null;
}
