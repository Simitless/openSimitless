import { useState } from "react";
import { useT } from "../i18n";

const STORAGE_KEY = "simitless.tour.app";

/**
 * First-visit onboarding card (legacy modelWelcomeIntro): a dismissible
 * walkthrough of the app page. Dismissal persists in localStorage.
 */
export default function QuickTour() {
  const t = useT();
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(STORAGE_KEY) === "done");
  if (dismissed) return null;

  return (
    <div className="mb-4 rounded-xl border border-blue-200 bg-blue-50/40 p-4">
      <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500">
        {t("tour.title")}
      </h3>
      <ol className="mb-3 list-decimal space-y-1 pl-5 text-sm text-gray-600">
        <li>{t("tour.step1")}</li>
        <li>{t("tour.step2")}</li>
        <li>{t("tour.step3")}</li>
        <li>{t("tour.step4")}</li>
      </ol>
      <button
        className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm text-white"
        type="button"
        onClick={() => {
          localStorage.setItem(STORAGE_KEY, "done");
          setDismissed(true);
        }}
      >
        {t("tour.done")}
      </button>
    </div>
  );
}
