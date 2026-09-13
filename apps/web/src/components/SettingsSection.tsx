import { type ReactNode, useState } from "react";

/**
 * One collapsible section of a settings screen.
 *
 * The pre-launch sweep found workspace settings to be a wall: eleven panels,
 * every one expanded, so the page opened on a screenful of capability grids
 * and token tables regardless of why somebody came. A settings screen is
 * consulted for one thing at a time — the shape that fits is a list of
 * headings you can read in a glance, with the one you want opened.
 *
 * `defaultOpen` is for the sections that are the answer more often than not
 * (who is in here, what this workspace is called) and for the ones that are
 * only rendered when they have something to say — a pending join request is
 * not something to make an admin go looking for.
 *
 * Children are mounted only while open, so the collapsed page really is
 * small rather than merely looking it. Each panel still runs its own queries
 * from its own top level, which is above this boundary — collapsing does not
 * make the page fetch less, and pretending otherwise by moving one panel's
 * hooks inside would leave the other ten as they are.
 */
export default function SettingsSection({
  title,
  defaultOpen = false,
  danger = false,
  testId,
  children,
}: {
  title: ReactNode;
  defaultOpen?: boolean;
  /** The delete-everything section, which is bordered to be noticed. */
  danger?: boolean;
  testId?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section
      className={`mt-6 rounded-lg border p-4 ${danger ? "border-red-200" : ""}`}
      data-testid={testId}
    >
      <button
        className="flex w-full items-center gap-2 text-left"
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((previous) => !previous)}
      >
        <span className={`text-xs ${danger ? "text-red-400" : "text-gray-500 dark:text-gray-400"}`}>
          {open ? "▾" : "▸"}
        </span>
        {/* B76 — `h2`, because the screens that hold these now open on an
            `h1` of their own and a jump to `h3` is a level a screen reader
            reports as missing. Every one of these sections is a top-level
            section of its page; none nest. */}
        <h2
          className={`text-sm font-semibold uppercase tracking-wide ${
            danger ? "text-red-600 dark:text-red-400" : "text-gray-500"
          }`}
        >
          {title}
        </h2>
      </button>
      {open && <div className="mt-3">{children}</div>}
    </section>
  );
}
