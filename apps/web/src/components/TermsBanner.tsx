import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import { useI18n } from "../i18n";

/**
 * B33 — re-acceptance banner: shown to a signed-in user whose recorded
 * consent does not cover the current TERMS_VERSION (accounts that predate
 * consent tracking, or an operator bumping the version). One click records
 * the acceptance; anonymous guests are never prompted (required=false).
 */
export default function TermsBanner() {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const terms = useQuery({ queryKey: ["me", "terms"], queryFn: api.myTerms });
  const accept = useMutation({
    mutationFn: () => api.acceptTerms(terms.data?.currentVersion ?? "1"),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["me", "terms"] }),
  });
  if (!terms.data || !terms.data.required || terms.data.accepted) return null;
  return (
    <div
      className="border-b bg-amber-50 px-4 py-2 text-center text-sm text-amber-900"
      data-testid="terms-banner"
    >
      {t("terms.updated")}{" "}
      <a
        className="mx-1 underline"
        href={terms.data.termsUrl ?? "/terms"}
        target="_blank"
        rel="noreferrer"
      >
        {t("terms.review")}
      </a>
      <button
        className="mx-1 font-semibold underline disabled:opacity-50"
        type="button"
        disabled={accept.isPending}
        onClick={() => accept.mutate()}
      >
        {t("terms.accept")}
      </button>
    </div>
  );
}
