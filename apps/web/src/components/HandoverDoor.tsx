import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { hostOf } from "../confinement";
import { beginHref } from "../handover";
import { useHostTarget } from "../hostTarget";
import { useT } from "../i18n";

/**
 * Whether this page is being read on somebody's own domain.
 *
 * Asked of the server (and remembered for a few minutes, `hostTarget.ts`),
 * not worked out from the address: a deployment reached by a second name of
 * its own — an IP address, an old hostname — is not on a custom domain, and
 * a door offered there would lead straight back to the page it is on.
 */
export function useOnCustomDomain(): boolean {
  return Boolean(useHostTarget(true).data);
}

/**
 * The same question, for a page that must not guess while it waits.
 *
 * B135 — a sign-in form is drawn differently on a custom domain: no password
 * is asked for there. Until the answer is in, `useOnCustomDomain` says "no",
 * and a page that believed it would show a password field for a moment on
 * exactly the hostname that must never show one. `undefined` is "not known
 * yet"; the page waits.
 *
 * The answer is kept for a few minutes and never fails (offline, it is the
 * last one — `hostTarget.ts`), so the wait is one request on a first visit
 * and nothing after.
 */
export function useHostKind(): "custom" | "platform" | undefined {
  const target = useHostTarget(true);
  if (target.isPending) return undefined;
  return target.data ? "custom" : "platform";
}

/**
 * B134 — the way in, on a custom domain, for everything that is not a
 * password typed here: a passkey, the organisation's sign-in, a social
 * provider, or simply being signed in on the platform already.
 *
 * None of those can finish on a customer's domain (a passkey is bound to
 * the platform's name; a provider's redirect lands on the platform, P-S9),
 * so on a custom domain their buttons are not drawn and this is: one link
 * to the domain's own `begin` route, which takes the browser to the
 * platform and brings it back signed in (`handover.ts`).
 *
 * A link and not a button with a handler, for the reason the SAML one is:
 * the browser has to leave with a GET.
 *
 * Nothing at all on the platform's own host.
 */
export default function HandoverDoor({
  only = false,
}: {
  /**
   * B135 — the door is the whole sign-in page, not one way in among others:
   * drawn as the page's one action, and saying that an account is made
   * there too, since nothing else on the page does.
   */
  only?: boolean;
} = {}) {
  const t = useT();
  const onCustomDomain = useOnCustomDomain();
  const meta = useQuery({ queryKey: ["auth-meta"], queryFn: api.authMeta });
  const platform = hostOf(meta.data?.platformUrl);
  if (!onCustomDomain || !platform) return null;
  // The address the bar shows, which is the one to come back to.
  const here = `${window.location.pathname}${window.location.search}`;
  return (
    <div className="mt-3">
      <a
        className={
          only
            ? "block w-full rounded-lg bg-blue-600 px-4 py-2 text-center font-medium text-white hover:bg-blue-700"
            : "block w-full rounded-lg border px-4 py-2 text-center"
        }
        href={beginHref(here)}
        data-testid="handover-door"
      >
        {t("handover.door", { platform })}
      </a>
      <p className="mt-2 text-center text-xs text-gray-500 dark:text-gray-400">
        {only ? t("handover.onlyHint", { platform }) : t("handover.doorHint")}
      </p>
    </div>
  );
}
