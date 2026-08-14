import { useEffect, useRef, useState } from "react";
import { useT } from "../i18n";

/**
 * M43 item 7 — the global drawer, built when the header row finally got
 * crowded enough to need it.
 *
 * The item was written conditionally ("if the header row gets crowded"), and
 * B53's phone walk is what settled it: search, theme, language, feedback,
 * invitations, the bell, the account name and sign-out wrap into three rows
 * on a 390px screen, so roughly a hundred pixels of every phone screen was
 * chrome before anything of the app appeared.
 *
 * Below `sm` the header keeps three things and puts the rest in here. The
 * NOTIFICATION BELL deliberately stays outside: its whole job is to carry a
 * badge, and a badge nobody sees until they open a drawer is not a badge.
 * At `sm` and above nothing changes at all — the drawer button is not
 * rendered and the controls sit in the header exactly as before.
 *
 * Closing: Escape, the backdrop, or picking anything inside (the drawer is
 * navigation, and navigation that leaves itself open hides where it took
 * you). Focus returns to the button that opened it, because the alternative
 * is a keyboard user landing back at the top of the document.
 */
export default function NavDrawer({ children }: { children: React.ReactNode }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Capture-phase and stopped here: a drawer sits on top of screens that
      // also close on Escape, and dismissing the menu must not also throw
      // away the form behind it. Same rule `HelpTip` follows.
      event.stopPropagation();
      setOpen(false);
      opener.current?.focus();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [open]);

  // Move focus into the panel on open, so the next Tab is inside the drawer
  // rather than back in the page behind it.
  useEffect(() => {
    if (!open) return;
    const first = panel.current?.querySelector<HTMLElement>("button, a, select, input");
    first?.focus();
  }, [open]);

  return (
    <>
      <button
        ref={opener}
        type="button"
        className="rounded-lg border px-2 py-1 text-sm sm:hidden"
        aria-expanded={open}
        aria-label={t("shell.menu")}
        data-testid="nav-drawer-button"
        onClick={() => setOpen((previous) => !previous)}
      >
        ☰
      </button>
      {open && (
        <>
          {/* biome-ignore lint/a11y/noStaticElementInteractions: a backdrop is not a control — Escape and every item inside close the drawer too, so this adds a convenience rather than the only way out */}
          {/* biome-ignore lint/a11y/useKeyWithClickEvents: see above */}
          <div
            className="fixed inset-0 z-40 bg-black/20 sm:hidden"
            onClick={() => {
              setOpen(false);
              opener.current?.focus();
            }}
          />
          {/* biome-ignore lint/a11y/noStaticElementInteractions: closing on any pick inside is the drawer's behaviour, not an interactive role of its own */}
          {/* biome-ignore lint/a11y/useKeyWithClickEvents: keyboard users close with Escape, handled above */}
          <div
            ref={panel}
            className="fixed inset-y-0 left-0 z-50 flex w-64 max-w-[80vw] flex-col gap-4 overflow-y-auto border-r bg-white p-4 text-sm shadow-lg sm:hidden dark:bg-gray-900"
            data-testid="nav-drawer"
            onClick={() => setOpen(false)}
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold">{t("shell.menu")}</span>
              <button
                type="button"
                className="rounded px-2 py-0.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
                aria-label={t("shell.closeMenu")}
                onClick={() => {
                  setOpen(false);
                  opener.current?.focus();
                }}
              >
                ✕
              </button>
            </div>
            {children}
          </div>
        </>
      )}
    </>
  );
}
