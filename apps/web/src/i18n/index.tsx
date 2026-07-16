import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { en, type TranslationKey } from "./en";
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

const STORAGE_KEY = "simitless.lang";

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

interface I18n {
  language: Language;
  setLanguage: (language: Language) => void;
  t: (key: TranslationKey, params?: Record<string, string>) => string;
}

const I18nContext = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>(detectLanguage);

  const setLanguage = useCallback((next: Language) => {
    localStorage.setItem(STORAGE_KEY, next);
    setLanguageState(next);
    // Mirror the choice server-side so emails use the same language
    // (no-op with a 401 when signed out).
    void fetch("/api/me/prefs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locale: next }),
    }).catch(() => {});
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

  const value = useMemo(() => ({ language, setLanguage, t }), [language, setLanguage, t]);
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
