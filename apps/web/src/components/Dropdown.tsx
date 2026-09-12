import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";

/** Small toolbar dropdown (M43b): closes on outside click and Escape. */
export default function Dropdown({
  label,
  children,
  align = "left",
}: {
  label: ReactNode;
  children: ReactNode;
  align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="relative inline-block" ref={ref}>
      <button
        className={`inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg border px-2 text-sm text-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800 ${open ? "bg-gray-100 dark:bg-gray-800" : ""}`}
        type="button"
        onClick={() => setOpen((previous) => !previous)}
      >
        <span className="inline-flex items-center gap-1.5">{label}</span>
        <span className="text-xs text-gray-500 dark:text-gray-400">▾</span>
      </button>
      {open && (
        // biome-ignore lint/a11y/noStaticElementInteractions: closes the menu on any click inside; the menu's own items are real buttons already reachable/activatable by keyboard, which bubbles here too
        // biome-ignore lint/a11y/useKeyWithClickEvents: see above
        <div
          className={`absolute z-30 mt-1 min-w-44 rounded-lg border bg-white p-1 text-sm shadow-lg dark:bg-gray-900 ${align === "right" ? "right-0" : "left-0"}`}
          onClick={() => setOpen(false)}
        >
          {children}
        </div>
      )}
    </div>
  );
}

/** Menu item style helper shared by Dropdown consumers. */
export const dropdownItem =
  "flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-gray-100 disabled:opacity-50 dark:hover:bg-gray-800";
