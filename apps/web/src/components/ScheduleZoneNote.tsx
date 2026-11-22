import { isValidZone } from "@simitless/plugin-sdk";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { useT } from "../i18n";

/**
 * The zone a cron schedule is read in, said beside the box it is typed into.
 *
 * `0 9 * * *` is nine o'clock somewhere, and the box gives no hint where. Since
 * #390 it is the workspace's nine (B112): this says so, and names UTC when the
 * workspace has no zone, which is the case a maker most needs to see, because
 * that nine is probably not theirs.
 *
 * Read from the workspaces list the app already holds rather than a query of
 * its own, so opening the editor costs no request.
 */
export default function ScheduleZoneNote({ workspaceId }: { workspaceId: string }) {
  const t = useT();
  const workspaces = useQuery({ queryKey: ["workspaces"], queryFn: api.workspaces });
  if (!workspaces.data) return null;
  const zone = workspaces.data.find((workspace) => workspace.id === workspaceId)?.settings
    ?.defaultZone;
  return (
    <span className="text-xs text-gray-500 dark:text-gray-400" data-testid="schedule-zone">
      {typeof zone === "string" && isValidZone(zone)
        ? t("schedule.zone", { zone })
        : t("schedule.zoneUnset")}
    </span>
  );
}
