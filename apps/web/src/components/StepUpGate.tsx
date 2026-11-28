import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";
import { useSession } from "../auth-client";
import { confinementOf, hostOf } from "../confinement";
import { beginHref } from "../handover";
import { useT } from "../i18n";

/**
 * B57 — the prompt in front of the links that hand over data in bulk.
 *
 * The server is what enforces this; the dialog exists so the refusal does not
 * arrive as a tab full of JSON. Every one of these downloads is a plain
 * anchor, so the guard has to intercept the click, get the proof, and only
 * then let the navigation happen.
 *
 * `guard` always calls `preventDefault()` rather than deciding synchronously
 * from a cached answer: whether a step-up is needed depends on a round trip,
 * and a click that sails through while the answer is still in flight is the
 * one case that lands somebody on the raw 403.
 *
 * P-S3 — `ensure` is the same gate in front of an action rather than a link:
 * adding an email address and promoting one to primary decide where password
 * resets go, so the server asks for the same fresh proof there. `purpose`
 * picks the sentence the dialog explains itself with, because "this hands
 * over a lot of data" is not why somebody is being asked before changing
 * their sign-in address.
 */
export function useStepUpGate(purpose: "export" | "identity" = "export"): {
  guard: (event: { preventDefault: () => void }, url: string) => void;
  ensure: (action: () => void, returnTo?: string) => void;
  dialog: React.ReactNode;
} {
  const t = useT();
  const queryClient = useQueryClient();
  // What to do once proved, and where an SSO round trip should come back to.
  const [pending, setPending] = useState<{ run: () => void; returnTo: string } | null>(null);
  const [secret, setSecret] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const status = useQuery({ queryKey: ["me", "step-up"], queryFn: api.stepUpStatus });
  // B136 — a session made on a custom domain, and the platform's name for
  // the sentence that sends it there.
  const confined = confinementOf(useSession().data) !== null;
  const authMeta = useQuery({ queryKey: ["auth-meta"], queryFn: api.authMeta, enabled: confined });
  const platform = hostOf(authMeta.data?.platformUrl);
  // A code where the account has one, the password otherwise — the server
  // decides which, and the dialog only has to render what it was told.
  const method = status.data?.methods?.[0] ?? "password";
  // B61 — an account that only ever arrives through an identity provider has
  // nothing to type, so the whole dialog becomes one button that leaves.
  const ssoOnly = method === "sso";

  function go(url: string) {
    // `location.href` rather than a synthetic click: the responses carry
    // `Content-Disposition: attachment`, so the browser downloads without
    // navigating away, and this works the same for the zip and the HTML.
    window.location.href = url;
  }

  function ensure(action: () => void, returnTo = window.location.pathname) {
    void (async () => {
      const fresh = await api.stepUpStatus().catch(() => null);
      queryClient.setQueryData(["me", "step-up"], fresh);
      if (!fresh?.required || fresh.fresh) return action();
      setSecret("");
      setError("");
      setPending({ run: action, returnTo });
    })();
  }

  function guard(event: { preventDefault: () => void }, url: string) {
    event.preventDefault();
    ensure(() => go(url), url);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const result = await api
      .stepUpVerify(method === "totp" ? { code: secret } : { password: secret })
      .then(() => null)
      .catch((cause: Error) => cause);
    setBusy(false);
    if (result) {
      setError(result.message || t("stepUp.failed"));
      return;
    }
    const then = pending;
    setPending(null);
    setSecret("");
    void queryClient.invalidateQueries({ queryKey: ["me", "step-up"] });
    then?.run();
  }

  /**
   * B136 — on a custom domain the proof is not given here. No password is
   * typed on a hostname its tenant controls (B135), a code is no different,
   * and the identity provider's redirect lands on the platform. So the
   * prompt there is one sentence and one link: to the platform, which asks
   * in the ordinary way and hands the proof back with a fresh session
   * (`handover.ts`). The link carries the page the person is on, not the
   * download they asked for — they come back to where they were, and the
   * same click then goes through.
   */
  const dialog = !pending ? null : confined ? (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
      data-testid="step-up-dialog"
    >
      <div className="w-full max-w-sm rounded-xl border bg-white p-5 shadow-lg dark:bg-gray-900">
        <h2 className="mb-1 text-lg font-semibold">{t("stepUp.title")}</h2>
        <p className="mb-4 text-sm text-gray-600 dark:text-gray-300">
          {t("stepUp.elsewhereBody", { platform })}
        </p>
        <div className="flex gap-2">
          <a
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm text-white"
            href={beginHref(`${window.location.pathname}${window.location.search}`, {
              proof: true,
            })}
            data-testid="step-up-elsewhere"
          >
            {t("stepUp.elsewhereContinue", { platform })}
          </a>
          <button
            className="rounded-lg border px-3 py-1.5 text-sm"
            type="button"
            onClick={() => setPending(null)}
            data-testid="step-up-cancel"
          >
            {t("stepUp.cancel")}
          </button>
        </div>
      </div>
    </div>
  ) : (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
      data-testid="step-up-dialog"
    >
      <form className="w-full max-w-sm rounded-xl border bg-white p-5 shadow-lg" onSubmit={submit}>
        <h2 className="mb-1 text-lg font-semibold">{t("stepUp.title")}</h2>
        <p className="mb-4 text-sm text-gray-600">
          {t(purpose === "identity" ? "stepUp.bodyIdentity" : "stepUp.body", {
            minutes: String(status.data?.ttlMinutes ?? 15),
          })}
        </p>
        {/* B61 — the round trip. A link, not a fetch: the browser has to
            LEAVE for the IdP to be able to show a login page, and the
            callback brings it back to where this started. */}
        {ssoOnly ? (
          <a
            className="mb-3 block w-full rounded-lg bg-blue-600 px-3 py-2 text-center text-sm text-white"
            href={`/api/me/step-up/sso/start?returnTo=${encodeURIComponent(pending.returnTo)}`}
            data-testid="step-up-sso"
          >
            {t("stepUp.continueWithSso")}
          </a>
        ) : (
          <input
            className="mb-3 w-full rounded-lg border px-3 py-2 text-sm"
            type={method === "totp" ? "text" : "password"}
            required
            autoComplete={method === "totp" ? "one-time-code" : "current-password"}
            inputMode={method === "totp" ? "numeric" : undefined}
            placeholder={method === "totp" ? t("auth.twoFactorCode") : t("account.currentPassword")}
            value={secret}
            onChange={(event) => setSecret(event.target.value)}
            data-testid="step-up-secret"
          />
        )}
        {error && <p className="mb-3 text-sm text-red-600">{error}</p>}
        <div className="flex gap-2">
          {!ssoOnly && (
            <button
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm text-white disabled:opacity-50"
              disabled={busy}
              type="submit"
              data-testid="step-up-confirm"
            >
              {t("stepUp.confirm")}
            </button>
          )}
          <button
            className="rounded-lg border px-3 py-1.5 text-sm"
            type="button"
            onClick={() => setPending(null)}
            data-testid="step-up-cancel"
          >
            {t("stepUp.cancel")}
          </button>
        </div>
      </form>
    </div>
  );

  return { guard, ensure, dialog };
}
