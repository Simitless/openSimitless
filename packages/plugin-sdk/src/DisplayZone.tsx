import { createContext, type ReactNode, useContext } from "react";
import type { FieldConfig } from "./index.js";
import { isValidZone, localZone, sameClock, zoneAbbrev } from "./zone.js";

/**
 * B35 — which zone a view is currently reading its datetimes in.
 *
 * The zone is a property of the *view*, not of each cell: a table showing
 * twenty datetimes must show all twenty in the same zone or the column is
 * nonsense. So it travels by React context rather than as a prop threaded
 * through table cells, kanban cards, calendar days and the detail panel
 * separately — every one of those renders a field `Cell`, and every one of
 * them would otherwise have to remember to pass it.
 *
 * Ephemeral by design, exactly as legacy had it: switching the zone is a way
 * to *check* something ("what time is that for the Tokyo office?"), not a
 * preference. It resets when you leave. A zone that should stick for everyone
 * is a different thing — that is the field's pinned `zone`, below.
 */
const DisplayZoneContext = createContext<string | null>(null);
/** The workspace's zone; see {@link useWorkspaceZone}. */
const WorkspaceZoneContext = createContext<string | null>(null);

/**
 * `workspaceZone` is the workspace's own zone, for {@link useWorkspaceZone}.
 * It rides on this provider because every view that has a display zone sits
 * under it already; it is a context of its own all the same (below).
 */
export function DisplayZoneProvider({
  zone,
  workspaceZone,
  children,
}: {
  zone: string;
  workspaceZone?: string | null | undefined;
  children: ReactNode;
}) {
  return (
    <DisplayZoneContext.Provider value={zone}>
      <WorkspaceZoneContext.Provider value={workspaceZone ?? null}>
        {children}
      </WorkspaceZoneContext.Provider>
    </DisplayZoneContext.Provider>
  );
}

/** The view's chosen zone, or the viewer's own when nothing has overridden it. */
export function useDisplayZone(): string {
  const chosen = useContext(DisplayZoneContext);
  return chosen && isValidZone(chosen) ? chosen : localZone();
}

/**
 * The zone one field renders in, resolving the whole precedence in one place:
 *
 * 1. the field's **pinned zone** — "this column is always Europe/Paris", set
 *    by whoever designed the table and true for everybody who reads it;
 * 2. the **view's** zone, if the reader has switched it;
 * 3. the **reader's own** zone.
 *
 * A pinned field ignores the switcher on purpose. If a column means "opening
 * time in Paris", showing it in the reader's zone is not a courtesy — it is a
 * different fact.
 */
export function useFieldZone(config: FieldConfig): string {
  const viewZone = useDisplayZone();
  const pinned = config.zone;
  return typeof pinned === "string" && isValidZone(pinned) ? pinned : viewZone;
}

/**
 * #394 — the workspace's own zone, for what belongs to the workspace rather
 * than to whoever is reading: a recurring event whose rule names no zone
 * repeats on it (`recurrenceZone`).
 *
 * A context of its own rather than the display zone's fallback. The display
 * zone is the reader's, and may be switched to Tokyo to check something;
 * an event's schedule must not move when somebody does that. Absent, it is
 * UTC, as on the server.
 */
export function useWorkspaceZone(): string {
  const zone = useContext(WorkspaceZoneContext);
  return zone && isValidZone(zone) ? zone : "UTC";
}

const ZONES: string[] = (() => {
  try {
    return Intl.supportedValuesOf("timeZone");
  } catch {
    return ["UTC", "Europe/Paris", "America/New_York", "Asia/Tokyo"];
  }
})();

/**
 * The zone control for a view (legacy's globe button).
 *
 * A plain labelled `<select>` rather than legacy's click-to-open popover: it
 * is the same one interaction, it is reachable by keyboard and screen reader
 * without any work, and it has the property the popover lacked — the zone you
 * are reading in is *visible* rather than hidden behind a button. That
 * mattered: legacy's picker could leave you looking at Tokyo times with
 * nothing on screen saying so except a warning you had to notice.
 */
export function ZoneSwitcher({
  zone,
  onChange,
  onRemember,
  remembered,
  className,
}: {
  zone: string;
  onChange: (zone: string) => void;
  /**
   * B35 P2 — persist this zone as the reader's own preference. Optional: a
   * host without a place to store one simply does not pass it, and the
   * switcher stays entirely ephemeral.
   */
  onRemember?: (zone: string | null) => void;
  /** The zone currently persisted, if any, so the control can say so. */
  remembered?: string | null;
  className?: string;
}) {
  const viewer = localZone();
  const foreign = !sameClock(zone, viewer);
  const isRemembered = remembered != null && sameClock(remembered, zone);
  return (
    <span className={`flex items-center gap-1 text-sm ${className ?? ""}`}>
      <label className="flex items-center gap-1">
        <span aria-hidden="true">🌐</span>
        <span className="sr-only">Time zone for displayed dates</span>
        <select
          className="rounded border px-2 py-1 text-sm"
          value={zone}
          onChange={(event) => onChange(event.target.value)}
        >
          {ZONES.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {foreign && (
        <>
          {/* Legacy's amber warning: you are reading someone else's clock. */}
          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800">
            {zoneAbbrev(new Date(), zone)} — not your time zone
          </span>
          <button
            type="button"
            className="rounded border px-1.5 py-0.5 text-xs text-gray-600 hover:bg-gray-50"
            onClick={() => onChange(viewer)}
          >
            Back to {viewer}
          </button>
        </>
      )}
      {/* B35 P2 — persisting is an explicit act, never a side effect of
          looking. Someone checking what time a deadline is in Tokyo has not
          moved to Tokyo, and silently remembering it would leave every date in
          the app on the wrong clock until they noticed why. */}
      {onRemember &&
        (isRemembered ? (
          <button
            type="button"
            className="rounded border px-1.5 py-0.5 text-xs text-gray-600 hover:bg-gray-50"
            title="Go back to following this device's time zone"
            onClick={() => onRemember(null)}
          >
            ★ remembered
          </button>
        ) : (
          <button
            type="button"
            className="rounded border px-1.5 py-0.5 text-xs text-gray-500 hover:bg-gray-50"
            title="Read dates in this time zone from now on, on every device"
            onClick={() => onRemember(zone)}
          >
            ☆ remember
          </button>
        ))}
    </span>
  );
}

/** The zone list, for a field's pinned-zone picker. */
export { ZONES as TIME_ZONES };
