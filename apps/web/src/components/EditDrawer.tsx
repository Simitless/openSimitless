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
      {/* biome-ignore lint/a11y/noStaticElementInteractions: only stops the backdrop's click-to-close from firing when clicking inside the drawer; not a control of its own */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: see above */}
      <div
        className={`h-full ${wide ? "w-full max-w-2xl" : "w-full max-w-lg"} overflow-y-auto border-l bg-white p-4 shadow-2xl dark:bg-gray-900`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-semibold">{title}</h3>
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
