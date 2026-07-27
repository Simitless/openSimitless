import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { api } from "../api";
import { LicenceBadge } from "../components/LicenceControls";
import { useI18n } from "../i18n";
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

  if (legal.isPending) return <p className="p-8 text-gray-400">…</p>;
  if (legal.isError)
    return (
      <main className="mx-auto max-w-2xl p-8">
        <p className="text-gray-500">
          This page is only available for public apps.{" "}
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
      <h1 className="mb-1 text-xl font-semibold">Terms of use &amp; data licence</h1>
      <p className="mb-6 text-sm text-gray-500">
        Automatically composed from what{" "}
        <Link
          className="text-blue-600 hover:underline"
          to="/open/$workspaceId/$appId"
          params={{ workspaceId, appId }}
        >
          {data.appName}
        </Link>{" "}
        declares.
      </p>

      <dl className="space-y-4 text-sm">
        <div>
          <dt className="font-semibold uppercase tracking-wide text-xs text-gray-500">
            The application
          </dt>
          <dd className="mt-1">
            {data.appName}
            {data.description ? ` — ${data.description}` : ""}
            {!data.description && (
              <span className="text-gray-400"> (no description set yet)</span>
            )}
          </dd>
        </div>

        <div>
          <dt className="font-semibold uppercase tracking-wide text-xs text-gray-500">Operator</dt>
          <dd className="mt-1">
            {data.workspaceName ?? "A Simitless workspace"}
            {data.operatorName ? `, administered by ${data.operatorName}` : ""}. Contact the
            operator through the application itself.
          </dd>
        </div>

        <div>
          <dt className="font-semibold uppercase tracking-wide text-xs text-gray-500">Access</dt>
          <dd className="mt-1">
            This application is publicly readable.{" "}
            {data.openSubmit
              ? "Visitors may also submit new records; submissions go through the operator's data structure and may be moderated or removed."
              : "Only workspace members can add or change records."}
          </dd>
        </div>

        <div>
          <dt className="font-semibold uppercase tracking-wide text-xs text-gray-500">
            Data licence
          </dt>
          <dd className="mt-1">
            {licence ? (
              <>
                The data published here is provided under <LicenceBadge id={licence.id} />.
                {licence.permissions.attribution && " Attribution is required."}
                {!licence.permissions.commercial && " Commercial use is not permitted."}
                {!licence.permissions.modifications && " Modified redistribution is not permitted."}
                {licence.permissions.shareAlike && " Derived data must keep the same licence."}
              </>
            ) : (
              <span className="text-gray-500">
                No explicit data licence is set — all rights reserved by the operator unless
                stated otherwise.
              </span>
            )}
          </dd>
        </div>

        {data.termsUrl && (
          <div>
            <dt className="font-semibold uppercase tracking-wide text-xs text-gray-500">
              Operator terms
            </dt>
            <dd className="mt-1">
              The operator publishes additional terms:{" "}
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
          <dt className="font-semibold uppercase tracking-wide text-xs text-gray-500">Platform</dt>
          <dd className="mt-1 text-gray-500">
            Hosted on Simitless. The platform stores the data on behalf of the operator and does
            not claim rights over it.
          </dd>
        </div>
      </dl>
    </main>
  );
}
