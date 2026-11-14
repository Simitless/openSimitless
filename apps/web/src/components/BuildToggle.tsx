import { useAppBuilding } from "../appBuilding";
import { useT } from "../i18n";

/**
 * "Edit app" / "Done editing" — the switch between using an app and building
 * it (buildMode.ts).
 *
 * A component because three screens carry it: the app, its dashboards and its
 * workflows. A builder looking at a dashboard who wants to add a chart should
 * not have to go back to the app's front page to say so.
 *
 * Not rendered at all for somebody who cannot build. A disabled "Edit app"
 * tells a person about a thing they will never have.
 */
export default function BuildToggle({
  workspaceId,
  appId,
  onDone,
}: {
  workspaceId: string;
  appId: string;
  /** Called on leaving build, before the mode changes — to close what only build shows. */
  onDone?: () => void;
}) {
  const t = useT();
  const { canBuild, building, setBuilding } = useAppBuilding(workspaceId, appId);
  if (!canBuild) return null;
  return (
    <button
      type="button"
      data-testid="build-toggle"
      aria-pressed={building}
      className={
        building
          ? "shrink-0 rounded-lg bg-amber-500 px-3 py-1.5 text-sm font-medium text-white hover:bg-amber-600"
          : "shrink-0 rounded-lg border px-3 py-1.5 text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
      }
      onClick={() => {
        if (building) onDone?.();
        setBuilding(!building);
      }}
    >
      {building ? `✓ ${t("build.done")}` : `✏️ ${t("build.edit")}`}
    </button>
  );
}
