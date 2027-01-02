import { Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import type { TypeNode } from "../api";
import { useT } from "../i18n";
import EntryDetail from "./EntryDetail";

const WIDTH_CLASS: Record<string, string> = {
  xsmall: "max-w-sm",
  small: "max-w-xl",
  // "medium" is never actually stored (legacy quirk this mirrors: picking
  // "medium" clears the field) — falls through to the default below, same
  // as large/xlarge being the two above it.
  large: "max-w-5xl",
  xlarge: "max-w-7xl",
};

/**
 * B15 — the legacy popup record editor (`dataModalLoader`/`data` templates).
 * Opening a record no longer means leaving the filtered/sorted/scrolled list
 * behind: this renders `EntryDetail` in an overlay, so `EntriesTable` stays
 * mounted underneath the whole time. `openScreen="full"` bypasses this
 * entirely (a real navigation, wired in `EntriesTable`); this component only
 * ever renders for the "popup" and "extensible" (default) cases.
 */
export default function EntryPopup({
  workspaceId,
  appId,
  table,
  entryId,
  mode,
  onClose,
  onNavigate,
}: {
  workspaceId: string;
  appId: string;
  table: TypeNode;
  entryId: string;
  /** legacy popMode split button: which mode the popup opens in. */
  mode: "view" | "edit";
  onClose: () => void;
  /** Create-new / duplicate from inside the popup switches entryId in place. */
  onNavigate: (newEntryId: string) => void;
}) {
  const t = useT();
  // legacy openScreen: undefined ("extensible") offers the full-screen
  // escape hatch below; "popup" doesn't. "full" never reaches this component
  // at all — EntriesTable routes straight to the full page for it.
  const openScreen = table.config?.openScreen as string | undefined;
  const popupWidth = table.config?.popupWidth as string | undefined;
  // A page with columns is given the room to have them (B178).
  const widthClass =
    WIDTH_CLASS[popupWidth ?? ""] ?? (table.config?.recordLayout ? "max-w-7xl" : "max-w-3xl");
  const popMode = table.config?.popMode as string | undefined;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    // biome-ignore lint/a11y/noStaticElementInteractions: backdrop click-to-close; the dialog itself is a real dialog with a real close button
    // biome-ignore lint/a11y/useKeyWithClickEvents: see above, Escape is handled globally
    <div
      className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:p-8"
      onClick={onClose}
    >
      {/* B76 — a real dialog now, which the ignore below had been asserting
          since B15 without the markup ever saying it. Two things follow from
          the role rather than being cosmetic: a screen reader announces this
          as a dialog instead of reading it as more of the page underneath,
          and the record's content stops being page content outside every
          landmark, which is what axe's `region` rule reported the moment B76
          stopped baselining it. Named by the table name already in the
          header — the one thing on screen that says what has been opened. */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: the click here only stops the
          backdrop's close-on-click; Escape and the close button are the keyboard
          route in. Its `noStaticElementInteractions` twin went when B76 gave this a
          dialog role — that rule is about a *static* element carrying a click. */}
      <div
        className={`w-full ${widthClass} rounded-lg bg-white shadow-xl dark:bg-gray-900`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="entry-popup-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b px-4 py-2">
          <span id="entry-popup-title" className="text-sm font-medium text-gray-500">
            {table.name}
          </span>
          <span className="flex items-center gap-3 text-sm">
            {openScreen !== "popup" && (
              <Link
                className="text-blue-600 hover:underline"
                to="/w/$workspaceId/a/$appId/t/$typeId/e/$entryId"
                params={{ workspaceId, appId, typeId: table.id, entryId }}
                title="legacy openScreen: extensible popup's full-screen escape hatch"
              >
                ⛶ {t("entry.fullScreen")}
              </Link>
            )}
            <button
              className="text-lg leading-none text-gray-500 dark:text-gray-400 hover:text-gray-700"
              type="button"
              onClick={onClose}
              title={t("entry.close")}
            >
              ✕
            </button>
          </span>
        </div>
        <div className="max-h-[80vh] overflow-y-auto p-4">
          <EntryDetail
            key={entryId}
            workspaceId={workspaceId}
            appId={appId}
            typeId={table.id}
            entryId={entryId}
            embedded
            onClose={onClose}
            forceEdit={popMode === "edit"}
            initialEditing={mode === "edit"}
            onNavigate={onNavigate}
          />
        </div>
      </div>
    </div>,
    document.body,
  );
}
