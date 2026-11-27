import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { type Application, api, type CustomDomain } from "../api";
import { useT } from "../i18n";

/**
 * Custom domains (M49, B109): claim a host name, prove it is yours, and it
 * opens what it was pointed at.
 *
 * One component for two places, because they are the same list seen from two
 * sides:
 *
 * - in **app settings** it is the domains of that app, and a new one opens
 *   that app (`application` given);
 * - in **workspace settings** it is every domain of the workspace, with what
 *   each opens, and a new one opens the whole workspace or the app chosen.
 *   This is where the choice is made, side by side.
 *
 * It was a section inside the app settings panel and could only ever attach a
 * name to the app it was in. A name for the workspace has no app to be under.
 */
export default function CustomDomains({
  workspaceId,
  application,
}: {
  workspaceId: string;
  /** App scope: only this app's domains, and a new one opens it. Absent: the workspace's. */
  application?: Application;
}) {
  const t = useT();
  const queryClient = useQueryClient();
  const [domain, setDomain] = useState("");
  // "" is the workspace itself: the value a <select> has for "none of these".
  const [target, setTarget] = useState("");
  const [detail, setDetail] = useState<string | null>(null);
  const scope = application?.id ?? "workspace";
  const queryKey = ["domains", workspaceId, scope];

  // Workspace scope only: the apps a domain can be pointed at, and the names
  // to show for the ones that already are. The same key the workspace page
  // uses, so this is usually already in the cache.
  const apps = useQuery({
    queryKey: ["applications", workspaceId],
    queryFn: () => api.applications(workspaceId),
    enabled: !application,
  });
  const applications = apps.data;
  const list = useQuery({
    queryKey,
    queryFn: () =>
      application ? api.domains(workspaceId, application.id) : api.workspaceDomains(workspaceId),
  });
  // Both lists, whichever screen changed one: a domain added in workspace
  // settings for an app is on that app's own list too.
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["domains", workspaceId] });

  const claim = useMutation({
    mutationFn: () =>
      application
        ? api.claimDomain(workspaceId, application.id, domain.trim())
        : api.claimWorkspaceDomain(workspaceId, domain.trim(), target || null),
    onSuccess: () => {
      setDomain("");
      void invalidate();
    },
  });
  const verify = useMutation({
    mutationFn: (domainId: string) => api.verifyWorkspaceDomain(workspaceId, domainId, scope),
    onSuccess: (result) => {
      setDetail(result.verified ? null : (result.detail ?? t("domains.failed")));
      void invalidate();
    },
    onError: (error) => setDetail(error.message),
  });
  const remove = useMutation({
    mutationFn: (domainId: string) => api.deleteWorkspaceDomain(workspaceId, domainId, scope),
    onSuccess: () => void invalidate(),
  });

  // B128 — a proved domain is in one of three states, and only the first is
  // finished: this site answers on it, it does not yet, or nobody has asked.
  // Meaningless on a row that is not verified, or whose proof is failing:
  // those have a louder thing to say.
  const proved = (entry: CustomDomain) => Boolean(entry.verifiedAt) && !entry.verificationFailedAt;
  const live = (entry: CustomDomain) =>
    proved(entry) && Boolean(entry.reachCheckedAt) && !entry.reachError;
  const notReaching = (entry: CustomDomain) => proved(entry) && Boolean(entry.reachError);

  const opens = (entry: CustomDomain): string => {
    if (!entry.appId) return t("domains.wholeWorkspace");
    return (
      applications?.find((candidate) => candidate.id === entry.appId)?.name ?? t("domains.appGone")
    );
  };

  return (
    <div className={application ? "rounded-lg border p-3" : ""} data-testid="custom-domains">
      {application && <p className="mb-1 font-medium">{t("domains.title")}</p>}
      <p className="mb-2 text-xs text-gray-500 dark:text-gray-400">{t("domains.intro")}</p>
      <ul className="mb-2 flex flex-col gap-2 text-sm">
        {(list.data ?? []).map((entry) => (
          <li key={entry.id} className="rounded-lg border px-2 py-1.5" data-testid="custom-domain">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{entry.domain}</span>
              {/* Only where the answer varies: in app settings every row
                  opens the app whose settings these are. */}
              {!application && (
                <span className="text-xs text-gray-500 dark:text-gray-400">
                  {t("domains.opens")} <span className="font-medium">{opens(entry)}</span>
                </span>
              )}
              {entry.verifiedAt && !entry.verificationFailedAt && (
                <span className="rounded bg-green-100 px-1.5 py-0.5 text-xs text-green-700">
                  ✓ {t("domains.verified")}
                </span>
              )}
              {/* B128 — "verified" is that the name is theirs. Whether it
                  opens anything is a second fact, and until it is shown a
                  maker has to type the name into a browser to find out. */}
              {live(entry) && (
                <span
                  className="rounded bg-green-100 px-1.5 py-0.5 text-xs text-green-700"
                  data-testid="domain-live"
                >
                  ● {t("domains.live")}
                </span>
              )}
              {notReaching(entry) && (
                <span
                  className="rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-700"
                  data-testid="domain-not-reaching"
                >
                  {t("domains.notReaching")}
                </span>
              )}
              {/* Verified but the daily re-check is failing: still live, on a
                  countdown. This is the state worth shouting about — silence
                  here means the app goes dark without warning. */}
              {entry.verifiedAt && entry.verificationFailedAt && (
                <span className="rounded bg-red-100 px-1.5 py-0.5 text-xs text-red-700">
                  ⚠{" "}
                  {typeof entry.expiresInDays === "number"
                    ? t("domains.failingUntil", { days: String(entry.expiresInDays) })
                    : t("domains.failing")}
                </span>
              )}
              {!entry.verifiedAt && (
                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-700">
                  {entry.verificationFailedAt ? t("domains.expired") : t("domains.pending")}
                </span>
              )}
              {/* Offered until the job is finished: proved *and* answering.
                  A proved domain that is not known to be live gets the button
                  too — it is how its owner finds out, after adding the
                  record, without waiting for the nightly check. */}
              {!live(entry) && (
                <button
                  className="rounded border px-2 py-0.5 text-xs text-blue-600 hover:bg-blue-50 disabled:opacity-50"
                  type="button"
                  disabled={verify.isPending}
                  onClick={() => verify.mutate(entry.id)}
                >
                  {entry.verifiedAt ? t("domains.recheck") : t("domains.verify")}
                </button>
              )}
              <button
                className="text-xs text-red-600 hover:underline dark:text-red-400"
                type="button"
                onClick={() => remove.mutate(entry.id)}
              >
                {t("domains.remove")}
              </button>
            </div>
            {(!entry.verifiedAt || entry.verificationFailedAt) && (
              <div className="mt-1 text-xs text-gray-500">
                <div>
                  {t("domains.dnsRecord")} <code>_simitless-challenge.{entry.domain}</code> ={" "}
                  <code className="break-all">{entry.verificationToken}</code>
                </div>
                {/* B119 — the two proofs are not equals. Once the domain
                    points here the file's path is the platform's and stops
                    answering; the record goes on proving it every day. */}
                <div>{t("domains.keepDns")}</div>
                <div>
                  {t("domains.orHttp")} <code>/.well-known/simitless-domain-challenge</code>.{" "}
                  {t("domains.httpUntil")}
                </div>
                {entry.lastCheckError && (
                  <div className="mt-0.5 text-red-600">
                    {t("domains.lastCheck", { error: entry.lastCheckError })}
                  </div>
                )}
              </div>
            )}
            {notReaching(entry) && (
              <div className="mt-1 text-xs text-amber-700" data-testid="domain-reach">
                <div>{t("domains.reachHint")}</div>
                <div>{t("domains.lastCheck", { error: entry.reachError ?? "" })}</div>
              </div>
            )}
            {/* B119 — what to point the domain at, after what proves it: the
                order the job is done in. On every row, proved or not: it is
                the half of the job the screen never named, and the half
                somebody comes back to when a site stops answering. */}
            {entry.pointAt && (
              <div className="mt-1 text-xs text-gray-500" data-testid="domain-point-at">
                <div>
                  {t("domains.pointHere")} <code>CNAME</code> <code>{entry.domain}</code> →{" "}
                  <code>{entry.pointAt}</code>
                </div>
                <div>{t("domains.pointApex", { target: entry.pointAt })}</div>
                {entry.verifiedAt && !entry.verificationFailedAt && (
                  <div>
                    {t("domains.verifiedKeep")} <code>_simitless-challenge.{entry.domain}</code>
                  </div>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {detail && <p className="mb-2 text-xs text-red-600">{detail}</p>}
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (domain.trim()) claim.mutate();
        }}
      >
        <input
          className="min-w-56 flex-1 rounded-lg border px-3 py-1.5 text-sm"
          aria-label={t("domains.name")}
          placeholder="apps.yourdomain.com"
          value={domain}
          onChange={(event) => setDomain(event.target.value)}
        />
        {!application && (
          <label className="flex items-center gap-1 text-sm">
            <span className="text-gray-500 dark:text-gray-400">{t("domains.opens")}</span>
            <select
              className="rounded-lg border px-2 py-1.5 text-sm"
              data-testid="domain-target"
              value={target}
              onChange={(event) => setTarget(event.target.value)}
            >
              <option value="">{t("domains.wholeWorkspace")}</option>
              {(applications ?? []).map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <button
          className="rounded-lg border px-3 py-1.5 text-sm disabled:opacity-50"
          type="submit"
          disabled={claim.isPending}
        >
          {t("domains.add")}
        </button>
      </form>
      {claim.isError && <p className="mt-1 text-xs text-red-600">{claim.error.message}</p>}
    </div>
  );
}
