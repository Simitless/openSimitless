import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { en, type TranslationKey } from "./en";
// Re-exported because a caller building a table of columns at module scope has
// to name a key before it can call `t` — a hook it cannot reach from there.
export type { TranslationKey };
import { fr } from "./fr";
import { de } from "./de";
import { es } from "./es";
import { pt } from "./pt";
import { sco } from "./sco";
import { gd } from "./gd";
import { cy } from "./cy";
import { hu } from "./hu";
import { sv } from "./sv";
import { nb } from "./nb";
import { fi } from "./fi";

/**
 * UI locales. English is the complete base; every other dictionary may be
 * partial — missing keys fall back to English. English variants (US/UK/AU/
 * IE/international) share the `en` dictionary: no current string differs in
 * spelling, and dates/numbers already format through the browser locale.
 */
export const LOCALES = {
  en: "English",
  fr: "Français",
  de: "Deutsch",
  es: "Español",
  pt: "Português",
  sco: "Scots",
  gd: "Gàidhlig",
  cy: "Cymraeg",
  hu: "Magyar",
  sv: "Svenska",
  nb: "Norsk",
  fi: "Suomi",
} as const;

export type Language = keyof typeof LOCALES;

const DICTIONARIES: Record<Language, Partial<Record<TranslationKey, string>>> = {
  en,
  fr,
  de,
  es,
  pt,
  sco,
  gd,
  cy,
  hu,
  sv,
  nb,
  fi,
};

export const LANG_STORAGE_KEY = "simitless.lang";
const STORAGE_KEY = LANG_STORAGE_KEY;
/** Remembers which suggested language the user declined (once per language). */
const DISMISS_KEY = "simitless.langSuggestDismissed";

export function isLanguage(value: unknown): value is Language {
  return typeof value === "string" && value in LOCALES;
}

function detectLanguage(): Language {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (isLanguage(stored)) return stored;
  for (const candidate of navigator.languages ?? [navigator.language]) {
    const lower = candidate.toLowerCase();
    if (isLanguage(lower)) return lower;
    const base = lower.split("-")[0]!;
    if (isLanguage(base)) return base;
    if (base === "no" || base === "nn") return "nb"; // Norwegian variants
    if (base === "ga") return "gd"; // nearest available Gaelic
  }
  return "en";
}

/**
 * What to do with the account's saved locale on this device (pure, tested):
 * - no explicit device choice → adopt the account preference silently;
 * - explicit choice that conflicts → suggest switching (never force),
 *   unless that exact suggestion was already declined on this device;
 * - otherwise nothing.
 */
export function accountLocaleAction(
  accountLocale: string | null,
  storedChoice: string | null,
  dismissed: string | null,
): { adopt: Language } | { suggest: Language } | null {
  if (!isLanguage(accountLocale)) return null; // never chose, or unknown code
  if (!isLanguage(storedChoice)) return { adopt: accountLocale };
  if (storedChoice !== accountLocale && dismissed !== accountLocale)
    return { suggest: accountLocale };
  return null;
}

/** Translate in a specific language, ignoring the current UI language — the
 * suggestion banner speaks the *suggested* language, or it defeats itself. */
export function translateIn(
  language: Language,
  key: TranslationKey,
  params?: Record<string, string>,
): string {
  let text: string = DICTIONARIES[language][key] ?? en[key] ?? key;
  if (params)
    for (const [name, value] of Object.entries(params)) text = text.replaceAll(`{${name}}`, value);
  return text;
}

interface I18n {
  language: Language;
  setLanguage: (language: Language) => void;
  t: (key: TranslationKey, params?: Record<string, string>) => string;
  /**
   * Reconcile with the account's saved locale after sign-in (legacy profile
   * lang): with no explicit choice on this device, adopt it silently; with a
   * conflicting explicit choice, offer to switch (never force).
   */
  syncAccountLocale: (locale: string | null) => void;
  /** Language the account prefers but the UI isn't showing, if any. */
  suggestion: Language | null;
  acceptSuggestion: () => void;
  dismissSuggestion: () => void;
}

const I18nContext = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>(detectLanguage);
  const [suggestion, setSuggestion] = useState<Language | null>(null);

  const setLanguage = useCallback((next: Language) => {
    localStorage.setItem(STORAGE_KEY, next);
    setLanguageState(next);
    setSuggestion(null);
    // Mirror the choice server-side so emails use the same language
    // (no-op with a 401 when signed out).
    void fetch("/api/me/prefs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locale: next }),
    }).catch(() => {});
  }, []);

  const syncAccountLocale = useCallback((locale: string | null) => {
    const action = accountLocaleAction(
      locale,
      localStorage.getItem(STORAGE_KEY),
      localStorage.getItem(DISMISS_KEY),
    );
    if (action && "adopt" in action) {
      // Not persisted to localStorage — the account stays the source of
      // truth across devices; an explicit pick here would freeze it.
      setLanguageState((current) => (current === action.adopt ? current : action.adopt));
    } else if (action) {
      setSuggestion(action.suggest);
    }
  }, []);

  const acceptSuggestion = useCallback(() => {
    setSuggestion((current) => {
      if (current) setLanguage(current);
      return null;
    });
  }, [setLanguage]);

  const dismissSuggestion = useCallback(() => {
    setSuggestion((current) => {
      if (current) localStorage.setItem(DISMISS_KEY, current);
      return null;
    });
  }, []);

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string>) => {
      let text: string = DICTIONARIES[language][key] ?? en[key] ?? key;
      if (params)
        for (const [name, value] of Object.entries(params))
          text = text.replaceAll(`{${name}}`, value);
      return text;
    },
    [language],
  );

  const value = useMemo(
    () => ({
      language,
      setLanguage,
      t,
      syncAccountLocale,
      suggestion,
      acceptSuggestion,
      dismissSuggestion,
    }),
    [language, setLanguage, t, syncAccountLocale, suggestion, acceptSuggestion, dismissSuggestion],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const context = useContext(I18nContext);
  if (!context) throw new Error("useI18n must be used inside <I18nProvider>");
  return context;
}

/** Shorthand for components that only need the translate function. */
export function useT() {
  return useI18n().t;
}

export { DICTIONARIES };
