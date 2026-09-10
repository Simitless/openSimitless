import { formatDate } from "@simitless/plugin-sdk/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { api, type PendingInvitation } from "../api";
import { type DisplayPrefs, dateFormatOf } from "../displayPrefs";

/**
 * B32 — one place to see, and answer, everything waiting on this account.
 *
 * An invitation used to be reachable only through the token link in the
 * notification announcing it: clear the notification and a perfectly valid
 * invitation became unreachable, with nowhere to look it up. This lists them
 * all, whichever of my verified addresses they were sent to.
 *
 * Declining is offered next to accepting because "ignore it" was previously
 * the only way to say no, which leaves the inviter watching a pending row
 * forever and no way to tell refusal from inattention.
 */
export default function InvitationsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // B34: expiry is a real date the reader chose a format for, not chrome.
  const prefs = useQuery({ queryKey: ["me", "prefs"], queryFn: api.mePrefs });
  const dateFormat = dateFormatOf((prefs.data?.displayPrefs ?? {}) as DisplayPrefs);

  const invitations = useQuery({
    queryKey: ["invitations", "mine"],
    queryFn: () => api.myInvitations(),
  });

  const accept = useMutation({
    mutationFn: (token: string) => api.acceptInvitation(token),
    onSuccess: (result) => {
      // The workspace list changes too — a membership just appeared.
      void queryClient.invalidateQueries({ queryKey: ["workspaces"] });
      void navigate({ to: "/w/$workspaceId", params: { workspaceId: result.workspaceId } });
    },
  });

  const decline = useMutation({
    mutationFn: (token: string) => api.declineInvitation(token),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["invitations", "mine"] }),
  });

  const busy = accept.isPending || decline.isPending;
  const rows: PendingInvitation[] = invitations.data ?? [];

  return (
    <div className="mx-auto mt-10 max-w-2xl px-4">
      <h1 className="mb-1 text-2xl font-bold">Invitations</h1>
      <p className="mb-6 text-sm text-gray-500">
        Workspaces you have been invited to join, sent to any address you have confirmed.
      </p>

      {invitations.isLoading && <p className="text-gray-500 dark:text-gray-400">Loading…</p>}
      {invitations.isError && <p className="text-red-600">{invitations.error.message}</p>}

      {invitations.isSuccess && rows.length === 0 && (
        <p className="rounded-lg border border-dashed p-8 text-center text-gray-500">
          No invitations waiting. When someone invites you, it will appear here.
        </p>
      )}

      <ul className="space-y-3">
        {rows.map((invitation) => (
          <li
            key={invitation.token}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4"
            data-testid="invitation-row"
          >
            <div className="min-w-0">
              <p className="font-semibold">{invitation.workspaceName}</p>
              <p className="text-sm text-gray-500">
                as <strong>{invitation.role}</strong>
                {invitation.invitedByName || invitation.invitedByEmail ? (
                  <> · invited by {invitation.invitedByName || invitation.invitedByEmail}</>
                ) : null}
              </p>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                to {invitation.email} · expires{" "}
                {formatDate(new Date(invitation.expiresAt), dateFormat)}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                className="rounded-lg border px-3 py-1.5 text-sm hover:bg-gray-50 disabled:opacity-50"
                disabled={busy}
                data-testid="decline-invitation"
                onClick={() => decline.mutate(invitation.token)}
              >
                Decline
              </button>
              <button
                type="button"
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm text-white disabled:opacity-50"
                disabled={busy}
                data-testid="accept-invitation"
                onClick={() => accept.mutate(invitation.token)}
              >
                Accept
              </button>
            </div>
          </li>
        ))}
      </ul>

      {accept.isError && <p className="mt-3 text-sm text-red-600">{accept.error.message}</p>}
      {decline.isError && <p className="mt-3 text-sm text-red-600">{decline.error.message}</p>}
    </div>
  );
}
