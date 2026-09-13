import type { ReactNode } from "react";
import { useEffect } from "react";

/**
 * M43 (legacy editDrawer): a right-hand slide-over that hosts every
 * configuration surface — schema designer, app settings, templates… —
 * so the data screen stays a data screen.
 */
export default function EditDrawer({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: backdrop click-to-close is a mouse-only convenience; Escape (above) and the Close button already close it for keyboard/AT users
    // biome-ignore lint/a11y/useKeyWithClickEvents: see above
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/30"
      data-testid="edit-drawer"
      onClick={onClose}
    >
      {/* B76 — the same dialog role as `EntryPopup`, for the same two reasons
          and found by the same pass: without it this is announced as more of
          the page underneath, and everything in it is page content outside
          every landmark. The heading is `h2` because the screen below now
          opens on an `h1`. */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: the click here only stops the
          backdrop's close-on-click; Escape and the close button are the keyboard
          route in. Its `noStaticElementInteractions` twin went when B76 gave this a
          dialog role — that rule is about a *static* element carrying a click. */}
      <div
        className={`h-full ${wide ? "w-full max-w-2xl" : "w-full max-w-lg"} overflow-y-auto border-l bg-white p-4 shadow-2xl dark:bg-gray-900`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-drawer-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 id="edit-drawer-title" className="font-semibold">
            {title}
          </h2>
          <button
            className="rounded px-2 py-1 text-gray-500 dark:text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-800"
            type="button"
            onClick={onClose}
          >
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
