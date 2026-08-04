import { type ReactNode, useEffect, useId, useRef, useState } from "react";

/**
 * B32 — contextual help everyone can actually reach.
 *
 * Legacy carried a ❔ popover in 62 templates; the port put that help text
 * into native `title` attributes, which lose it for most of the people it
 * was written for:
 *
 *  - **Touch has no hover**, so on a phone or tablet the text is simply
 *    unreachable — and that is where a first-time maker often is.
 *  - **Keyboard users** get nothing: a `title` only surfaces on pointer
 *    hover, never on focus.
 *  - **Screen readers** treat it inconsistently — some announce it, some
 *    don't, several only when no better accessible name exists.
 *  - Worst of all it is **undiscoverable**: nothing on screen says help
 *    exists, so nobody goes looking for it.
 *
 * This is the ❔ back: a real focusable button with a visible glyph, opened
 * by click, tap, Enter or Space, closed by Escape or clicking away, and
 * announced as a note when it opens. Hovering it still *previews* the help
 * for mouse users, so nobody loses the instant reveal a `title` gave them;
 * clicking pins it open, which is the only mode touch and keyboard have.
 *
 * The line is **teaching versus naming**. A checkbox called "read-only"
 * needs a sentence before anyone can use it, and that sentence gets a ❔.
 * A button called "Quick edit" does not, so its extra hint stays a `title`
 * — as does the label on an icon-only button, where the `title` *is* the
 * accessible name. A ❔ beside every control in a toolbar would be noise
 * exactly where a ❔ beside every setting is help.
 *
 * It lives in the SDK rather than in the app because a plugin's field-config
 * editor renders *inside* the schema panel, next to the app's own settings:
 * help that stopped at the package boundary would leave one half of a single
 * form explaining itself and the other half silent.
 */
export default function HelpTip({
  children,
  label,
  className = "",
}: {
  /** The help itself. Plain text, or rich content when it needs structure. */
  children: ReactNode;
  /**
   * What the ❔ button announces when the help is closed. Defaults to
   * "Help"; pass the setting's name ("Help about indexing") wherever
   * several sit in a row, so a screen-reader user hears which is which.
   */
  label?: string;
  className?: string;
}) {
  // Two ways in, one popover. Hovering the ❔ *previews* the help (the
  // immediacy a `title` gave a mouse user); clicking *pins* it open so it
  // survives the pointer leaving — which is also the only mode touch and
  // keyboard have.
  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState(false);
  const open = pinned || hovered;
  const id = useId();
  const root = useRef<HTMLSpanElement>(null);

  // Clicking away or pressing Escape closes it. Escape is bound on the
  // document rather than the popover so it works wherever focus went after
  // opening — including back into the form behind it.
  //
  // It is bound in the *capture* phase and stops the event there, because
  // help always sits on top of something else that also closes on Escape:
  // a schema drawer, an entry popup, a menu. Without this, one press
  // dismisses the help *and* the drawer holding the field you were
  // configuring — asking what a setting means would throw away the form
  // you were filling in. Capture runs before every one of those listeners
  // regardless of whether they sit on `window`, on `document`, or on a
  // React handler in between, so the innermost open thing wins.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (root.current?.contains(event.target as Node)) return;
      setPinned(false);
      setHovered(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setPinned(false);
      setHovered(false);
      // Escape returns focus to the ❔ it came from, so a keyboard user is
      // not dropped back at the top of the document.
      root.current?.querySelector("button")?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open]);

  return (
    <span className={`relative inline-flex align-middle ${className}`} ref={root}>
      <button
        type="button"
        data-testid="help-tip"
        aria-label={label ?? "Help"}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        className="flex size-4 items-center justify-center rounded-full border border-gray-300 text-[10px] font-semibold leading-none text-gray-400 hover:border-blue-400 hover:text-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 dark:border-gray-600 dark:text-gray-500"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onClick={() => setPinned((current) => !current)}
      >
        ?
      </button>
      {open && (
        <span
          id={id}
          role="note"
          className="absolute left-1/2 top-6 z-30 w-64 -translate-x-1/2 rounded-lg border bg-white p-2 text-xs font-normal leading-relaxed text-gray-600 shadow-lg dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"
        >
          {children}
        </span>
      )}
    </span>
  );
}
