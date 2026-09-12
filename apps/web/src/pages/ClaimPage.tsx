import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import AuthForm from "../AuthForm";
import { api } from "../api";
import { useSession } from "../auth-client";
import { useT } from "../i18n";

/**
 * B38 — the landing page of a hand-over link.
 *
 * An assistant built an app in a guest account and handed over this URL. The
 * page shows what is on offer *before* asking for anything, because a person
 * who has to sign up to find out what they are signing up for will not.
 *
 * Deliberately not a sign-in: whoever opens this signs in or signs up as
 * themselves, through the ordinary form, and the work moves onto their account
 * afterwards. A guest cannot receive it either — the server refuses that,
 * because it would leave the person one throwaway further from owning anything.
 */
export default function ClaimPage() {
  const { token } = useParams({ from: "/claim/$token" });
  const navigate = useNavigate();
  const session = useSession();
  const t = useT();

  const offer = useQuery({
    queryKey: ["claim", token],
    queryFn: () => api.claimOffer(token),
    retry: false,
  });

  const redeem = useMutation({
    mutationFn: () => api.redeemClaim(token),
    onSuccess: (result) => {
      const first = result.workspaces[0];
      void navigate(
        first ? { to: "/w/$workspaceId", params: { workspaceId: first.id } } : { to: "/" },
      );
    },
  });

  const user = session.data?.user as { isAnonymous?: boolean | null } | undefined;
  // A guest visitor is treated as signed out here: they still need a real
  // account, and the server would refuse them anyway.
  const ready = Boolean(user) && user?.isAnonymous !== true;

  return (
    <div className="mx-auto mt-24 max-w-sm">
      <div className="rounded-xl border p-8 text-center">
        {offer.isLoading && (
          <p className="text-gray-500 dark:text-gray-400">{t("shell.loading")}</p>
        )}
        {offer.isError && <p className="text-red-600">{offer.error.message}</p>}
        {offer.data && (
          <>
            <h2 className="mb-2 text-xl font-bold">{t("claim.title")}</h2>
            <ul className="mb-4 text-sm text-gray-600">
              {offer.data.workspaces.map((workspace) => (
                <li key={workspace.id}>{workspace.name}</li>
              ))}
            </ul>
            <p className="mb-6 text-xs text-gray-500 dark:text-gray-400">{t("claim.explainer")}</p>
            {ready ? (
              <button
                className="rounded-lg bg-blue-600 px-6 py-2 text-white disabled:opacity-50"
                data-testid="claim-accept"
                disabled={redeem.isPending}
                type="button"
                onClick={() => redeem.mutate()}
              >
                {t("claim.accept")}
              </button>
            ) : (
              <p className="text-sm text-gray-500">{t("claim.signInFirst")}</p>
            )}
            {redeem.isError && <p className="mt-3 text-sm text-red-600">{redeem.error.message}</p>}
          </>
        )}
      </div>
      {/* The ordinary sign-up form, so this page adds no second way to make an
          account — one flow, one set of consent checkboxes, one place to fix. */}
      {offer.data && !ready && <AuthForm initialMode="signup" />}
    </div>
  );
}
