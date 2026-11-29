import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { api } from "./api";
import {
  authClient,
  requestPasswordReset,
  signIn,
  signInPasskey,
  signUp,
  twoFactorApi,
} from "./auth-client";
import HandoverDoor, { useHostKind } from "./components/HandoverDoor";
import { useT } from "./i18n";

/**
 * B55 — the one piece of this form's state that must outlive the form.
 *
 * `signIn.email` on a 2FA account answers with a challenge instead of a
 * session, and the same call tells Better Auth's session store to refetch.
 * The router blanks the whole tree while that refetch is pending, so the
 * AuthForm holding "we are waiting for a code" is unmounted by the very
 * request that put it there, and remounts empty on a plain sign-in form —
 * with the server-side challenge still open and no way to answer it.
 *
 * Module scope rather than a context or a store because that is exactly the
 * lifetime wanted: it survives the remount, and it does not survive a reload
 * (where starting the sign-in over is the honest thing to offer). It is not
 * a credential — the half-signed-in state is a signed, http-only cookie the
 * server set; this is only the app remembering to ask.
 *
 * B141 — that remount no longer happens: a re-read of the session does not
 * blank the page any more (`sessionRead.ts`), so the challenge that is drawn
 * is the one that stays, with what was typed into it. This saved the screen
 * and never what was on it. It is kept as the second line it now is: if the
 * form is ever remounted mid-challenge for another reason, it comes back
 * asking for the code and not for a password the server has already taken.
 */
let challengeOpen = false;

export default function AuthForm({
  initialMode = "signin",
}: {
  /**
   * Which side of the form opens. Signing in is the right default on the app's
   * own door, where most arrivals already have an account — but a page that
   * exists *for* people who do not (B38's hand-over link) should open on
   * sign-up rather than make them find the small link first.
   */
  initialMode?: "signin" | "signup";
} = {}) {
  const t = useT();
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  // M37 phase 0. Deliberately a *second* box, unchecked, and not `required`:
  // bundling research consent into the terms checkbox would make it a
  // condition of having an account, which is the one thing consent cannot be.
  const [researchConsent, setResearchConsent] = useState(false);
  // B134 — a hand-over from the platform that the server refused leaves the
  // browser here with a marker (`domainHandoverPlugin.ts`). One sentence for
  // every reason, as the server gives one redirect for every reason.
  const [error, setError] = useState<string | null>(() =>
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("handover") === "failed"
      ? t("handover.failed")
      : null,
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // B55: the sign-in is mid-flight, waiting for a code. Seeded from module
  // scope so a remount picks the challenge back up (see `challengeOpen`).
  const [secondFactor, setSecondFactor] = useState(() => challengeOpen);
  const [otp, setOtp] = useState("");

  /**
   * The challenge screen is one field on an otherwise empty page, so it takes
   * focus on mount. Through a ref rather than `autoFocus`, which the a11y lint
   * refuses on sight — the rule guards against a field stealing focus from
   * somebody reading the rest of the page, and here there is no rest of the
   * page. `useCallback` so the identity is stable: an inline ref would be
   * called again on every render and re-steal the caret mid-typing.
   */
  const focusOtp = useCallback((el: HTMLInputElement | null) => el?.focus(), []);

  function setChallenge(open: boolean) {
    challengeOpen = open;
    setSecondFactor(open);
  }

  const queryClient = useQueryClient();
  // B33 consent: the current terms version + where the documents live —
  // public metadata, fetched before any session exists.
  const terms = useQuery({
    queryKey: ["terms-meta"],
    queryFn: api.termsMeta,
    enabled: mode === "signup",
  });

  // B6 — whether this deployment offers SSO (self-host, one IdP). Public
  // deployment capability, like the terms metadata above.
  const authMeta = useQuery({ queryKey: ["auth-meta"], queryFn: api.authMeta });
  const host = useHostKind();
  const sso = authMeta.data?.sso ?? null;
  const samlSso = authMeta.data?.samlSso ?? null;
  /**
   * B56 — the passkey button needs two yeses, and they answer different
   * questions. The deployment says whether it mounted the routes at all
   * (`WEB_URL` has to be a secure origin for WebAuthn to work); the browser
   * says whether it can run the ceremony. Offering the button on either one
   * alone produces a button that fails, which is worse than no button.
   */
  const passkeysOffered =
    (authMeta.data?.passkeys ?? false) &&
    typeof window !== "undefined" &&
    typeof window.PublicKeyCredential !== "undefined";

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setPending(true);
    if (mode === "forgot") {
      const result = await requestPasswordReset({
        email,
        redirectTo: `${window.location.origin}/reset-password`,
      });
      setPending(false);
      if (result.error) setError(result.error.message ?? "request failed");
      else setNotice(t("auth.resetSent"));
      return;
    }
    const result =
      mode === "signup"
        ? await signUp.email({ email, password, name: name || email.split("@")[0] || "" })
        : await signIn.email({ email, password });
    /**
     * B55 — the password was right and it was not enough.
     *
     * Better Auth answers a 2FA account with `twoFactorRedirect` instead of a
     * session: the credentials are banked server-side and the sign-in is
     * waiting for the second factor. Rendered in place rather than on another
     * route, because a redirect would leave the half-finished sign-in behind
     * a URL somebody can bookmark, share or land on cold — and this screen is
     * already the one place that answers "are you who you say you are".
     */
    if ((result.data as { twoFactorRedirect?: boolean } | undefined)?.twoFactorRedirect) {
      setPending(false);
      setChallenge(true);
      return;
    }
    if (mode === "signup" && !result.error) {
      // The consent record: who accepted which terms version, when. The
      // checkbox gated getting here; the row is the durable evidence.
      await api.acceptTerms(terms.data?.version ?? "1").catch(() => {});
      /**
       * And tell the shell, because it may already have asked.
       *
       * `signUp.email` above establishes the session, so `useSession()`
       * re-renders and `TermsBanner` can mount and fetch `/api/me/terms`
       * BEFORE the line above records anything. Its answer is then a truthful
       * "not accepted", react-query caches it, and the person is asked to
       * accept terms they ticked a moment earlier — until they reload, since
       * nothing else invalidates that key.
       *
       * Usually the acceptance wins the race, which is why this surfaced as a
       * once-in-a-while e2e failure rather than a bug report. Invalidating is
       * what makes the order of the two requests stop mattering.
       */
      void queryClient.invalidateQueries({ queryKey: ["me", "terms"] });
      // The research answer, recorded either way — an unticked box somebody
      // was shown is a decline, which is a different fact from never having
      // been asked, and only the second should be asked again later. Saved
      // only when the question was actually put: on a deployment that
      // collects nothing the box never rendered, so there is no answer.
      if (terms.data?.schemaTelemetry) {
        await api.setMePrefs({ schemaTelemetry: researchConsent }).catch(() => {});
      }
    }
    setPending(false);
    if (result.error) setError(result.error.message ?? "authentication failed");
    // On success useSession() re-renders the app; nothing else to do.
  }

  /**
   * B55 — the second step, in place of the first.
   *
   * A backup code goes in the same box as a TOTP code: asking somebody who
   * has just lost their phone to find a second, differently-labelled field is
   * the worst possible moment for a UI puzzle. Six digits is a TOTP, anything
   * else is tried as a recovery code, and the person types what they have.
   */
  async function submitSecondFactor(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setPending(true);
    const trimmed = otp.trim();
    const result = /^\d{6}$/.test(trimmed)
      ? await twoFactorApi.verifyTotp({ code: trimmed })
      : await twoFactorApi.verifyBackupCode({ code: trimmed });
    setPending(false);
    if (result.error) {
      setError(result.error.message ?? t("auth.twoFactorBad"));
      return;
    }
    // On success useSession() re-renders the app into the shell; the flag has
    // to come down here, or the next signed-out arrival in this tab opens on
    // a challenge for a sign-in that finished.
    setChallenge(false);
  }

  /**
   * B135 — on a custom domain this page asks for nothing. Not a password:
   * the hostname is its tenant's to point anywhere, and a password is the
   * one credential worth the whole account that does not expire. Not a
   * passkey or the organisation's sign-in either (B134): a passkey is bound
   * to the platform's name and a provider's redirect lands on the platform
   * (P-S9), so neither could finish here. What is left is one door, to the
   * platform, where all of them work and where an account is made too.
   *
   * The server holds the same line (`auth/passwordHost.ts`), so a form put
   * back here by mistake would be a form that cannot work.
   *
   * And while the host is not yet known, nothing is drawn: the one thing
   * this page must not do is show a password field for a moment on the
   * hostname that must never have one.
   */
  if (host === undefined) {
    return <p className="p-8 text-gray-500 dark:text-gray-400">{t("shell.loading")}</p>;
  }
  if (host === "custom") {
    return (
      <div
        className="mx-auto mt-24 max-w-sm rounded-xl border p-8 font-sans"
        data-testid="signin-elsewhere"
      >
        <h1 className="mb-1 break-words text-2xl font-bold">{window.location.hostname}</h1>
        <p className="mb-6 text-sm text-gray-500">{t("auth.signInTitle")}</p>
        <HandoverDoor only />
        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      </div>
    );
  }

  if (secondFactor) {
    return (
      <div className="mx-auto mt-24 max-w-sm rounded-xl border p-8 font-sans">
        <h1 className="mb-1 text-2xl font-bold">Simitless</h1>
        <p className="mb-6 text-sm text-gray-500">{t("auth.twoFactorTitle")}</p>
        <form className="flex flex-col gap-3" onSubmit={submitSecondFactor}>
          <input
            className="rounded-lg border px-3 py-2"
            required
            ref={focusOtp}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder={t("auth.twoFactorCode")}
            value={otp}
            onChange={(event) => setOtp(event.target.value)}
            data-testid="signin-otp"
          />
          <button
            className="rounded-lg bg-blue-600 px-3 py-2 text-white disabled:opacity-50"
            disabled={pending}
            type="submit"
            data-testid="signin-otp-submit"
          >
            {t("auth.twoFactorVerify")}
          </button>
          <p className="text-xs text-gray-500">{t("auth.twoFactorHint")}</p>
          {error && <p className="text-sm text-red-600">{error}</p>}
          {/* A way out that is not the browser's back button: somebody who
              signed in as the wrong account, or who has neither phone nor
              recovery code to hand, is otherwise stuck on this screen. */}
          <button
            className="self-start text-xs text-blue-600 hover:underline"
            type="button"
            onClick={() => {
              setOtp("");
              setError(null);
              setChallenge(false);
            }}
            data-testid="signin-otp-cancel"
          >
            {t("auth.goToSignIn")}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="mx-auto mt-24 max-w-sm rounded-xl border p-8 font-sans">
      <a
        className="mb-4 inline-block text-sm text-gray-500 dark:text-gray-400 hover:text-blue-600"
        href="/welcome"
      >
        ← About Simitless
      </a>
      <h1 className="mb-1 text-2xl font-bold">Simitless</h1>
      <p className="mb-6 text-sm text-gray-500">
        {mode === "signin" && t("auth.signInTitle")}
        {mode === "signup" && t("auth.signUpTitle")}
        {mode === "forgot" && t("auth.forgotTitle")}
      </p>

      <form className="flex flex-col gap-3" onSubmit={submit}>
        {mode === "signup" && (
          <input
            className="rounded-lg border px-3 py-2"
            placeholder={t("auth.name")}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        )}
        <input
          className="rounded-lg border px-3 py-2"
          type="email"
          required
          placeholder={t("auth.email")}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        {mode !== "forgot" && (
          <input
            className="rounded-lg border px-3 py-2"
            type="password"
            required
            minLength={8}
            placeholder={t("auth.password")}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        )}
        {mode === "signup" && (
          <label className="flex items-start gap-2 text-xs text-gray-500">
            <input
              type="checkbox"
              className="mt-0.5"
              required
              data-testid="terms-checkbox"
              checked={termsAccepted}
              onChange={(event) => setTermsAccepted(event.target.checked)}
            />
            <span>
              {t("auth.acceptTermsPrefix")}{" "}
              <a
                className="text-blue-600 hover:underline"
                href={terms.data?.termsUrl ?? "/terms"}
                target="_blank"
                rel="noreferrer"
              >
                {t("auth.termsOfService")}
              </a>{" "}
              {t("auth.andThe")}{" "}
              <a
                className="text-blue-600 hover:underline"
                href={terms.data?.privacyUrl ?? "/privacy"}
                target="_blank"
                rel="noreferrer"
              >
                {t("auth.privacyPolicy")}
              </a>
            </span>
          </label>
        )}
        {mode === "signup" && terms.data?.schemaTelemetry && (
          <label className="flex items-start gap-2 text-xs text-gray-500">
            <input
              type="checkbox"
              className="mt-0.5"
              data-testid="research-checkbox"
              checked={researchConsent}
              onChange={(event) => setResearchConsent(event.target.checked)}
            />
            <span>
              {t("research.consent")}{" "}
              <span className="text-gray-500 dark:text-gray-400">{t("research.consentHint")}</span>
            </span>
          </label>
        )}
        <button
          className="rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
          disabled={pending || (mode === "signup" && !termsAccepted)}
          type="submit"
        >
          {mode === "signin" && t("auth.signIn")}
          {mode === "signup" && t("auth.signUp")}
          {mode === "forgot" && t("auth.sendResetLink")}
        </button>
      </form>

      {sso && mode !== "forgot" && (
        <button
          className="mt-3 w-full rounded-lg border px-4 py-2 disabled:opacity-50"
          type="button"
          disabled={pending}
          data-testid="sso-button"
          onClick={() => {
            setError(null);
            setPending(true);
            // The IdP redirects back here; Better Auth finishes the exchange
            // and useSession() picks the session up on return.
            void authClient.signIn
              // `social`, not `oauth2`: 1.7 registers generic providers with
              // the core social flow instead of giving them an endpoint of
              // their own. Same provider id, same round trip.
              .social({ provider: "oidc", callbackURL: `${window.location.origin}/` })
              .then((result) => {
                if (result.error) {
                  setPending(false);
                  setError(result.error.message ?? "SSO sign-in failed");
                }
              });
          }}
        >
          {t("auth.continueWithSso", { name: sso.name })}
        </button>
      )}

      {/* B56 — a passkey needs no address typed first: the authenticator
          knows which accounts it holds for this site, so the browser can offer
          them and the sign-in resolves to one. That is why this sits outside
          the form rather than beside the password field. */}
      {passkeysOffered && mode === "signin" && (
        <button
          className="mt-3 w-full rounded-lg border px-4 py-2 disabled:opacity-50"
          type="button"
          disabled={pending}
          data-testid="passkey-signin"
          onClick={() => {
            setError(null);
            setPending(true);
            void signInPasskey().then((result) => {
              setPending(false);
              // A cancelled prompt is an error here too, and saying "that
              // passkey did not sign you in" to somebody who pressed Escape
              // would be a lie about what happened. Better Auth marks the
              // cancellation with its own code, so it can be left silent.
              const cancelled =
                result.error && "code" in result.error && result.error.code === "AUTH_CANCELLED";
              if (result.error && !cancelled) {
                setError(result.error.message ?? t("auth.passkeyFailed"));
              }
            });
          }}
        >
          {t("auth.passkeySignIn")}
        </button>
      )}

      {/* B6 P3 — SAML. A link rather than a button with an onClick: the
          browser has to LEAVE with a GET so the IdP can redirect it onward,
          and `fetch` cannot do that. No pending state either, for the same
          reason — the page is gone before one would render. */}
      {samlSso && mode !== "forgot" && (
        <a
          className="mt-3 block w-full rounded-lg border px-4 py-2 text-center"
          href="/api/auth/saml/login"
          data-testid="saml-sso-button"
        >
          {t("auth.continueWithSso", { name: samlSso.name })}
        </a>
      )}

      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      {notice && <p className="mt-3 text-sm text-green-700">{notice}</p>}

      <div className="mt-6 flex flex-col gap-1 text-sm">
        <button
          className="text-left text-blue-600 hover:underline"
          type="button"
          onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
        >
          {mode === "signin" ? t("auth.toSignUp") : t("auth.toSignIn")}
        </button>
        {mode === "signin" && (
          <button
            className="text-left text-blue-600 hover:underline"
            type="button"
            onClick={() => setMode("forgot")}
          >
            {t("auth.forgotLink")}
          </button>
        )}
        <button
          className="text-left text-gray-500 hover:underline"
          type="button"
          onClick={() => {
            setError(null);
            setPending(true);
            void authClient.signIn.anonymous().then((result) => {
              setPending(false);
              if (result.error) setError(result.error.message ?? "could not start a guest session");
            });
          }}
        >
          {t("auth.tryAnonymous")}
        </button>
      </div>
    </div>
  );
}
