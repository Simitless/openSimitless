import type { useT } from "../i18n";

/** Who an unattended change was by, in the reader's language (B153, B154). */
export function authorOf(
  event: { changedByKind: string; changedByLabel: string },
  t: ReturnType<typeof useT>,
): string {
  const name = event.changedByLabel;
  switch (event.changedByKind) {
    case "person":
    case "system":
      return name;
    case "automation":
      return name ? t("history.byAutomation", { name }) : t("history.byDeletedAutomation");
    case "connector":
      return name ? t("history.byConnector", { name }) : t("history.byDeletedConnector");
    case "webhook":
      return t("history.byWebhook");
    default:
      return t("history.byForm");
  }
}
