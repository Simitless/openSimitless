import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { hostOf } from "../confinement";
import { useT } from "../i18n";

/**
 * B130 — what the account's pages show on a custom domain.
 *
 * A session made on a customer's domain opens that customer's workspace and
 * nothing else, so the password, the second factor, the tokens, the
 * notifications and the list of other workspaces are not here: the server
 * refuses them. A form that can only be refused is worse than no form. This
 * says why, once, and gives the one link that leads somewhere.
 *
 * A plain link and a new tab: the platform's host has its own sign-in, and
 * what is open here should still be here afterwards.
 */
export default function AccountElsewhere({ domain }: { domain: string }) {
  const t = useT();
  const meta = useQuery({ queryKey: ["auth-meta"], queryFn: api.authMeta });
  const platformUrl = meta.data?.platformUrl ?? "";
  const platform = hostOf(platformUrl);
  return (
    <div className="mx-auto max-w-xl py-16" data-testid="account-elsewhere">
      <h1 className="mb-3 text-xl font-semibold">{t("confined.title", { platform })}</h1>
      <p className="mb-6 text-sm text-gray-600 dark:text-gray-300">
        {t("confined.body", { domain, platform })}
      </p>
      {platformUrl && (
        <a
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          href={`${platformUrl.replace(/\/$/, "")}/account`}
          target="_blank"
          rel="noreferrer"
        >
          {t("confined.open", { platform })}
        </a>
      )}
    </div>
  );
}
