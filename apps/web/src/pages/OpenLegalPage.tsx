import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { api } from "../api";
import { LicenceBadge } from "../components/LicenceControls";
import { useI18n, useT } from "../i18n";
import { getLicence } from "../licences";
import { usePageMeta } from "../seo";

/**
 * B25 — auto-generated terms & conditions for an open app (legacy
 * app/legal): composed live from what the app declares — operator, access
 * modality, data licence, external terms — instead of a hand-written page.
 */
export default function OpenLegalPage() {
  const { workspaceId, appId } = useParams({ from: "/open/$workspaceId/$appId/legal" });
  const { language } = useI18n();
  const t = useT();
  const legal = useQuery({
    queryKey: ["open", workspaceId, appId, "legal"],
    queryFn: () => api.openLegal(workspaceId, appId),
    retry: false,
  });
  usePageMeta(
    legal.data ? `Terms — ${legal.data.appName} — Simitless` : null,
    legal.data?.description ?? null,
    language,
  );

  if (legal.isPending) return <p className="p-8 text-gray-500 dark:text-gray-400">…</p>;
  if (legal.isError)
    return (
      <main className="mx-auto max-w-2xl p-8">
        <p className="text-gray-500">
          {t("legal.publicOnly")}{" "}
          <Link className="text-blue-600 hover:underline" to="/welcome">
            Simitless
          </Link>
        </p>
      </main>
    );

  const data = legal.data;
  const licence = getLicence(data.licence);

  return (
    <main className="mx-auto max-w-2xl p-8">
      <h1 className="mb-1 text-xl font-semibold">{t("legal.title")}</h1>
      {/* The app's name is a LINK inside the sentence, so this one stays in
        two halves — the alternative is a link that is not the app's name. */}
      <p className="mb-6 text-sm text-gray-500">
        {t("legal.composedA")}{" "}
        <Link
          className="text-blue-600 hover:underline"
          to="/open/$workspaceId/$appId"
          params={{ workspaceId, appId }}
        >
          {data.appName}
        </Link>
        {t("legal.composedB")}
      </p>

      <dl className="space-y-4 text-sm">
        <div>
          <dt className="font-semibold uppercase tracking-wide text-xs text-gray-500">
            {t("legal.theApp")}
          </dt>
          <dd className="mt-1">
            {data.appName}
            {data.description ? ` — ${data.description}` : ""}
            {!data.description && (
              <span className="text-gray-500 dark:text-gray-400"> {t("legal.noDescription")}</span>
            )}
          </dd>
        </div>

        <div>
          <dt className="font-semibold uppercase tracking-wide text-xs text-gray-500">
            {t("legal.operator")}
          </dt>
          <dd className="mt-1">
            {data.workspaceName ?? t("legal.aWorkspace")}
            {data.operatorName ? t("legal.administeredBy", { name: data.operatorName }) : ""}
            {t("legal.contactOperator")}
          </dd>
        </div>

        <div>
          <dt className="font-semibold uppercase tracking-wide text-xs text-gray-500">
            {t("legal.access")}
          </dt>
          <dd className="mt-1">
            {t("legal.publiclyReadable")}{" "}
            {data.openSubmit ? t("legal.visitorsMaySubmit") : t("legal.membersOnlyWrite")}
          </dd>
        </div>

        <div>
          <dt className="font-semibold uppercase tracking-wide text-xs text-gray-500">
            {t("legal.dataLicence")}
          </dt>
          <dd className="mt-1">
            {licence ? (
              <>
                {t("legal.providedUnder")} <LicenceBadge id={licence.id} />.
                {licence.permissions.attribution && ` ${t("legal.attribution")}`}
                {!licence.permissions.commercial && ` ${t("legal.noCommercial")}`}
                {!licence.permissions.modifications && ` ${t("legal.noModified")}`}
                {licence.permissions.shareAlike && ` ${t("legal.shareAlike")}`}
              </>
            ) : (
              <span className="text-gray-500">{t("legal.noLicence")}</span>
            )}
          </dd>
        </div>

        {data.termsUrl && (
          <div>
            <dt className="font-semibold uppercase tracking-wide text-xs text-gray-500">
              {t("legal.operatorTerms")}
            </dt>
            <dd className="mt-1">
              {t("legal.additionalTerms")}{" "}
              <a
                className="text-blue-600 hover:underline"
                href={data.termsUrl}
                target="_blank"
                rel="noreferrer"
              >
                {data.termsUrl}
              </a>
            </dd>
          </div>
        )}

        <div>
          <dt className="font-semibold uppercase tracking-wide text-xs text-gray-500">
            {t("legal.platform")}
          </dt>
          <dd className="mt-1 text-gray-500">{t("legal.hosted")}</dd>
        </div>
      </dl>
    </main>
  );
}
