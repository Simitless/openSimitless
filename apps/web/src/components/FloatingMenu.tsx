import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/**
 * A small menu that opens from a button and is not clipped by what it is in.
 *
 * `Dropdown` positions its panel `absolute` under its button, which is right
 * for a toolbar and wrong inside a table: the records table scrolls
 * horizontally in its own box, and that box cuts off anything that hangs
 * below its last row — exactly where a row's menu opens. This one is `fixed`
 * and portaled to the body, like the column header's menu, and like it is
 * moved back on screen if it would overhang the window's edge.
 *
 * Closes on a click anywhere, Escape, scroll or resize: a fixed panel does
 * not travel with the row it belongs to, and one left floating over a
 * different row would be offering to delete the wrong record.
 */
/** How long after opening a scroll is taken to be the tail of an earlier one. */
const SETTLE_MS = 250;

export default function FloatingMenu({
  label,
  ariaLabel,
  testId,
  className,
  children,
}: {
  /** The button's visible content. */
  label: ReactNode;
  /** What the button does, for when `label` is a glyph. */
  ariaLabel: string;
  testId?: string;
  className?: string;
  /** The items. A click on one closes the menu. */
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  const openAt = () => {
    const rect = button.current?.getBoundingClientRect();
    if (rect) setPosition({ top: rect.bottom + 4, left: rect.left });
    setOpen(true);
  };

  // Measured once it has rendered: its size is its contents', which this
  // component does not know.
  useLayoutEffect(() => {
    const panel = menu.current;
    if (!open || !panel) return;
    const rect = panel.getBoundingClientRect();
    const overRight = rect.right - (window.innerWidth - 8);
    const overBottom = rect.bottom - (window.innerHeight - 8);
    if (overRight > 0 || overBottom > 0) {
      setPosition(
        (current) =>
          current && {
            top: Math.max(8, current.top - Math.max(0, overBottom)),
            left: Math.max(8, current.left - Math.max(0, overRight)),
          },
      );
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!menu.current?.contains(target) && !button.current?.contains(target)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    const close = () => setOpen(false);
    // A scroll closes the menu — but not one that was already under way when
    // it opened. Scroll events are delivered a frame after the scrolling
    // itself, so the scroll that brought the button into view (a tap at the
    // end of a flick, a keyboard focus, a test's click) arrives just *after*
    // the click that opened the menu, and closed it before it had been seen.
    const openedAt = performance.now();
    const onScroll = () => {
      if (performance.now() - openedAt > SETTLE_MS) close();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  return (
    <>
      <button
        ref={button}
        type="button"
        className={className}
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        data-testid={testId}
        onClick={() => (open ? setOpen(false) : openAt())}
      >
        {label}
      </button>
      {open &&
        position &&
        createPortal(
          // biome-ignore lint/a11y/useKeyWithClickEvents: closes the menu on a click inside; its items are real buttons, reachable and activatable by keyboard, and their click bubbles here too
          <div
            ref={menu}
            role="menu"
            style={{ position: "fixed", top: position.top, left: position.left }}
            className="z-50 min-w-40 rounded-lg border bg-white p-1 text-sm shadow-lg dark:bg-gray-900"
            onClick={() => setOpen(false)}
          >
            {children}
          </div>,
          document.body,
        )}
    </>
  );
}
