import type { ReactNode } from "react";

/**
 * The strip of tabs above a record's fields — the same one whether the record
 * is being read or filled in (B106).
 *
 * One component rather than the markup twice, because the two must not drift:
 * a record that has one row of tabs to read and a differently shaped one to
 * edit is two screens to learn, which is what `fieldLayout.ts` exists to
 * prevent for widths and sections.
 *
 * `idPrefix` comes from the caller's `useId`, not a fixed word: a record can
 * be open in a popup over another record's page, and two strips that both
 * called their first tab `form-tab-0` pointed `aria-controls` at whichever
 * panel came first in the document.
 */
export default function TabStrip({
  titles,
  open,
  onOpen,
  idPrefix,
  className = "",
  mark,
}: {
  titles: readonly string[];
  open: number;
  onOpen: (index: number) => void;
  idPrefix: string;
  className?: string;
  /** Something to draw after a tab's title: the form's "this tab has an error". */
  mark?: (index: number) => ReactNode;
}) {
  return (
    <div role="tablist" className={`flex flex-wrap gap-1 border-b ${className}`}>
      {titles.map((title, index) => (
        <button
          // Two tabs can be given the same title; their place cannot repeat.
          key={index}
          type="button"
          role="tab"
          id={tabId(idPrefix, index)}
          aria-selected={index === open}
          aria-controls={panelId(idPrefix, index)}
          className={`-mb-px rounded-t-lg border px-3 py-1.5 text-sm ${
            index === open
              ? "border-b-white bg-white font-medium dark:border-b-gray-900 dark:bg-gray-900"
              : "border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-200"
          }`}
          onClick={() => onOpen(index)}
        >
          {title}
          {mark?.(index)}
        </button>
      ))}
    </div>
  );
}

export function tabId(idPrefix: string, index: number): string {
  return `${idPrefix}-tab-${index}`;
}

export function panelId(idPrefix: string, index: number): string {
  return `${idPrefix}-tabpanel-${index}`;
}
