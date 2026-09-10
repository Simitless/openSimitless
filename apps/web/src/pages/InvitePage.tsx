import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import { api } from "../api";
import AuthForm from "../AuthForm";
import { useSession } from "../auth-client";
import { useT } from "../i18n";

/**
 * An emailed invitation, opened by whoever was sent it.
 *
 * Most of them are not signed in — a new colleague's first contact with the
 * platform is usually this link — and until the 2026-08-14 visitor sweep that
 * was the one case this page never handled. `/invite/:token` sat behind the
 * shell's session guard, so a signed-out invitee was shown the ordinary
 * "Simitless · Sign in to your account" card with no mention of the
 * invitation, the workspace or the role. Signing up from there left them
 * somewhere else entirely, with the link spent from their point of view.
 *
 * So the invitation is read first, from a public endpoint (the token is the
 * grant — see `modules/invitations.ts`), and the auth card is rendered UNDER
 * it rather than instead of it. Accepting still needs an account; the moment
 * one exists `useSession` re-renders and the button appears in place of the
 * form, on the same page, with the invitation still on screen.
 *
 * The same shape B38's hand-over link already uses (`ClaimPage`): show what
 * is on offer, then ask for the account it needs. That page got it right
 * because its whole audience is people without one; this page has the same
 * audience and did not.
 */
export default function InvitePage() {
  const { token } = useParams({ from: "/invite/$token" });
  const navigate = useNavigate();
  const session = useSession();
  const t = useT();

  const info = useQuery({
    queryKey: ["invitations", token],
    queryFn: () => api.invitationInfo(token),
    retry: false,
  });

  const accept = useMutation({
    mutationFn: () => api.acceptInvitation(token),
    onSuccess: (result) =>
      void navigate({ to: "/w/$workspaceId", params: { workspaceId: result.workspaceId } }),
  });

  /**
   * The refusals, in the invitee's terms rather than the wire's.
   *
   * Each one wants different advice: an invitation already used means sign in
   * and you are already there; an expired one means ask for another. A token
   * that does not resolve says only that, deliberately — a guessed link must
   * learn nothing about whether it was close.
   */
  const reasons: Record<string, string> = {
    accepted: t("invite.spentAccepted"),
    declined: t("invite.spentDeclined"),
    expired: t("invite.spentExpired"),
  };
  const failure = info.error?.message ?? "";

  return (
    <div className="mx-auto mt-24 max-w-sm font-sans">
      <div className="rounded-xl border p-8 text-center" data-testid="invite-card">
        {info.isLoading && (
          <p className="text-gray-500 dark:text-gray-400">{t("invite.loading")}</p>
        )}
        {info.isError && (
          <p className="text-gray-600" data-testid="invite-problem">
            {reasons[failure] ?? t("invite.unknown")}
          </p>
        )}
        {info.data && (
          <>
            <h2 className="mb-2 text-xl font-bold">
              {t("invite.join", { workspace: info.data.workspaceName })}
            </h2>
            {/* One key with the role inside it, not a sentence assembled
              around a <strong>: half these languages put the role somewhere
              else in the sentence, and B48 learnt that the hard way. */}
            <p className="mb-6 text-sm text-gray-500">
              {t("invite.asRole", { role: info.data.role })}
            </p>
            {session.data ? (
              <>
                <button
                  className="rounded-lg bg-blue-600 px-6 py-2 text-white disabled:opacity-50"
                  disabled={accept.isPending}
                  type="button"
                  onClick={() => accept.mutate()}
                >
                  {t("invite.accept")}
                </button>
                {accept.isError && (
                  <p className="mt-3 text-sm text-red-600">{accept.error.message}</p>
                )}
              </>
            ) : (
              <p className="text-sm text-gray-500" data-testid="invite-needs-account">
                {t("invite.needsAccount")}
              </p>
            )}
          </>
        )}
      </div>
      {/* Sign-up first: this page exists for people being brought in, and most
        of them are new here. The same card the front door uses, so SSO and
        the terms checkbox come with it rather than being reimplemented. */}
      {!session.isPending && !session.data && <AuthForm initialMode="signup" />}
    </div>
  );
}
