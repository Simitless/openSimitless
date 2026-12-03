import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, type PortalInviteResult } from "../api";
import { useT } from "../i18n";
import { inviteSummary, leftToCorrect } from "../portalInvites";

/**
 * B147 — let named people into this app's portal.
 *
 * The other half of "this portal is by invitation": until this there was a
 * list of who had access and no way to add to it, short of opening sign-up
 * to everybody for as long as it took one customer to register.
 *
 * A box to paste a list into rather than a row per person, because the list
 * already exists somewhere — a spreadsheet column, the To line of an email —
 * and a client area is filled twenty at a time, not one.
 *
 * The portal's address is on screen whether or not this deployment sends
 * mail. Where it does not, the maker is the one who tells their customers,
 * and the address is the whole of the message: an invitation carries no
 * token, so there is nothing else to send.
 */
export default function PortalInvitations({
  workspaceId,
  appId,
}: {
  workspaceId: string;
  appId: string;
}) {
  const t = useT();
  const queryClient = useQueryClient();
  const key = ["portal-invitations", workspaceId, appId];
  const invitations = useQuery({
    queryKey: key,
    queryFn: () => api.portalInvitations(workspaceId, appId),
  });
  const orgs = useQuery({
    queryKey: ["portal-orgs", workspaceId, appId],
    queryFn: () => api.portalOrgs(workspaceId, appId),
  });
  const [addresses, setAddresses] = useState("");
  const [orgId, setOrgId] = useState("");
  const [role, setRole] = useState<"member" | "admin">("member");
  const [result, setResult] = useState<PortalInviteResult | null>(null);
  const [copied, setCopied] = useState(false);
  const refresh = () => void queryClient.invalidateQueries({ queryKey: key });
  const invite = useMutation({
    mutationFn: () =>
      api.invitePortalUsers(workspaceId, appId, {
        addresses,
        // A role is a role *in an organisation*; with none chosen there is
        // nothing to say, and saying nothing leaves a pending invitation's
        // place as it was.
        ...(orgId ? { orgId, role } : {}),
      }),
    onSuccess: (outcome) => {
      setResult(outcome);
      setAddresses(leftToCorrect(outcome));
      refresh();
      // The mail goes out after the answer (two hundred messages are not
      // waited for), so "emailed" appears on a second reading.
      if (outcome.mailed && outcome.invited.length > 0) window.setTimeout(refresh, 4000);
    },
  });
  const revoke = useMutation({
    mutationFn: (invitationId: string) =>
      api.revokePortalInvitation(workspaceId, appId, invitationId),
    onSuccess: refresh,
  });
  const resend = useMutation({
    mutationFn: (invitationId: string) =>
      api.resendPortalInvitation(workspaceId, appId, invitationId),
    onSuccess: refresh,
  });

  const data = invitations.data;
  if (!data) return null;
  if (!data.portal) {
    return (
      <p className="mt-3 text-xs text-gray-500 dark:text-gray-400" data-testid="portal-invite-none">
        {t("portalInvite.noPortal")}
      </p>
    );
  }
  const orgName = new Map((orgs.data ?? []).map((org) => [org.id, org.name]));
  const pending = data.invitations;
  return (
    <div className="mt-3" data-testid="portal-invite">
      <p className="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
        {t("portalInvite.title")}
      </p>
      <form
        className="flex flex-col gap-2 text-xs"
        onSubmit={(event) => {
          event.preventDefault();
          if (addresses.trim()) invite.mutate();
        }}
      >
        <textarea
          className="h-16 w-full rounded-lg border p-2"
          aria-label={t("portalInvite.addressesLabel")}
          placeholder={t("portalInvite.addressesPlaceholder", { max: String(data.max) })}
          value={addresses}
          onChange={(event) => setAddresses(event.target.value)}
          data-testid="portal-invite-addresses"
        />
        <span className="flex flex-wrap items-center gap-2">
          {(orgs.data ?? []).length > 0 && (
            <select
              className="rounded border px-1.5 py-0.5"
              aria-label={t("portalInvite.orgLabel")}
              value={orgId}
              onChange={(event) => setOrgId(event.target.value)}
              data-testid="portal-invite-org"
            >
              <option value="">{t("portalInvite.noOrg")}</option>
              {(orgs.data ?? []).map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name}
                </option>
              ))}
            </select>
          )}
          {orgId && (
            <select
              className="rounded border px-1.5 py-0.5"
              aria-label={t("portalInvite.roleLabel")}
              value={role}
              onChange={(event) => setRole(event.target.value as "member" | "admin")}
              data-testid="portal-invite-role"
            >
              <option value="member">{t("members.role.member")}</option>
              <option value="admin">{t("portalInvite.roleAdmin")}</option>
            </select>
          )}
          <button
            type="submit"
            className="rounded border px-2 py-1 hover:bg-gray-50 disabled:opacity-50 dark:hover:bg-gray-800"
            disabled={invite.isPending || !addresses.trim()}
            data-testid="portal-invite-submit"
          >
            {t("members.invite")}
          </button>
        </span>
        {invite.isError && <p className="text-red-600">{invite.error.message}</p>}
      </form>
      {result && inviteSummary(result, t).length > 0 && (
        <ul
          className="mt-2 rounded border border-blue-200 bg-blue-50 p-2 text-xs text-blue-900 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-200"
          data-testid="portal-invite-result"
        >
          {inviteSummary(result, t).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
      {data.address && (
        <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
          {t(data.mail ? "portalInvite.addressMail" : "portalInvite.addressNoMail")}{" "}
          <a
            className="text-blue-600 hover:underline"
            href={data.address}
            target="_blank"
            rel="noreferrer"
            data-testid="portal-address"
          >
            {data.address}
          </a>{" "}
          <button
            type="button"
            className="hover:underline"
            onClick={() => {
              void navigator.clipboard?.writeText(data.address ?? "");
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? t("portalInvite.copied") : t("data.copy")}
          </button>
        </p>
      )}
      {pending.length > 0 && (
        <>
          <p className="mt-3 mb-1 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
            {t("portalInvite.pendingTitle", { count: String(pending.length) })}
          </p>
          <ul className="divide-y rounded-lg border text-xs" data-testid="portal-invitations">
            {pending.map((invitation) => (
              <li
                key={invitation.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5"
              >
                <span>
                  {invitation.email}
                  {invitation.orgId && orgName.get(invitation.orgId) && (
                    <span className="ml-2 text-gray-500 dark:text-gray-400">
                      {orgName.get(invitation.orgId)}
                      {invitation.role === "admin" ? ` · ${t("portalInvite.roleAdmin")}` : ""}
                    </span>
                  )}
                </span>
                <span className="flex items-center gap-2">
                  <span className="text-gray-500 dark:text-gray-400">
                    {invitation.lastSentAt
                      ? t("portalInvite.emailedOn", {
                          date: new Date(invitation.lastSentAt).toLocaleDateString(undefined, {
                            day: "numeric",
                            month: "short",
                          }),
                        })
                      : t("portalInvite.notEmailed")}
                  </span>
                  {data.mail && (
                    <button
                      type="button"
                      className="text-blue-600 hover:underline disabled:opacity-50"
                      disabled={resend.isPending}
                      onClick={() => resend.mutate(invitation.id)}
                    >
                      {t(invitation.lastSentAt ? "portalInvite.sendAgain" : "portalInvite.send")}
                    </button>
                  )}
                  <button
                    type="button"
                    className="text-red-600 hover:underline dark:text-red-400"
                    onClick={() => {
                      if (
                        window.confirm(t("portalInvite.revokeConfirm", { email: invitation.email }))
                      )
                        revoke.mutate(invitation.id);
                    }}
                  >
                    {t("members.revoke")}
                  </button>
                </span>
              </li>
            ))}
            {revoke.isError && <li className="px-3 py-1.5 text-red-600">{revoke.error.message}</li>}
            {resend.isError && <li className="px-3 py-1.5 text-red-600">{resend.error.message}</li>}
          </ul>
        </>
      )}
    </div>
  );
}
