import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "./api";
import { authClient, requestPasswordReset, signIn, signUp } from "./auth-client";
import { useT } from "./i18n";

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
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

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
  const sso = authMeta.data?.sso ?? null;
  const samlSso = authMeta.data?.samlSso ?? null;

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

  return (
    <div className="mx-auto mt-24 max-w-sm rounded-xl border p-8 font-sans">
      <a className="mb-4 inline-block text-sm text-gray-400 hover:text-blue-600" href="/welcome">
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
              <span className="text-gray-400">{t("research.consentHint")}</span>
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
              .oauth2({ providerId: "oidc", callbackURL: `${window.location.origin}/` })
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
