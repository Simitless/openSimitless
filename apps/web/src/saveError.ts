import { OfflineError } from "./api";
import { useT } from "./i18n";

/**
 * What to show somebody whose save just failed.
 *
 * Every save surface in this app renders `error.message`, and for a refused
 * write that is right: the server answered, and its answer is the reason. For
 * a write that never arrived it was wrong in the least helpful way — the
 * person was shown their browser's internal wording ("Failed to fetch", "Load
 * failed") in English, whatever language they had chosen, with no indication
 * that the thing they typed is still only in the form in front of them.
 *
 * One helper rather than a component, because the surfaces already have their
 * own layout for an error and only the *text* was wrong.
 *
 * **Writes only.** `OfflineError` is thrown for reads too, and "your change was
 * not saved" is a false sentence when nothing was being saved — a failed list
 * needs "could not load", which is a different string and a different key. So
 * this is deliberately not applied to every `error.message` in the app, and a
 * read surface that wants the same treatment needs its own wording rather than
 * this one.
 *
 * **The surfaces that do not call this still improve**, which is the reason
 * `OfflineError` carries a real sentence rather than an empty message: every
 * remaining `error.message` in the app now reads "Your change was not saved —
 * the server could not be reached" instead of "Failed to fetch". Untranslated,
 * but true. The two surfaces where a person edits *data* — the record form and
 * an inline cell — get the translated one, because those are the places where
 * what was lost is something they typed.
 */
export function useSaveError(): (error: unknown) => string | null {
  const t = useT();
  return (error: unknown) => {
    if (!error) return null;
    if (error instanceof OfflineError) return t("save.offline");
    return error instanceof Error ? error.message : String(error);
  };
}
