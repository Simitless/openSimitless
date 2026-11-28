import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { ApiError, api } from "../api";
import AuthForm from "../AuthForm";
import { useSession } from "../auth-client";
import { useStepUpGate } from "../components/StepUpGate";
import { forgetPending, readAsk, rememberPending, tabStore } from "../handover";
import { useT } from "../i18n";

/**
 * B134 — the platform's half of signing in on a custom domain.
 *
 * Somebody on `apps.acme.com` chose "Sign in through …" and that domain sent
 * their browser here, saying which domain it is and where they were going.
 * This page signs them in if they are not — by any method, which is the
 * point of doing it here — then asks the server whether the browser may go
 * back as them, and sends it (`apps/server/src/auth/domainHandover.ts`).
 *
 * Usually nobody sees it: signed in already and known to that workspace,
 * the answer is a redirect and the page is a line of text for a moment.
 *
 * Public, like an invitation's page, and for the same reason: its audience
 * includes people who are not signed in, and what it shows them first is
 * what they are signing in *for*. The generic sign-in card would say
 * "Sign in to your account" to somebody who asked to open a customer's CRM.
 */
export default function HandoverPage() {
  const t = useT();
  const session = useSession();
  const ask = useMemo(() => readAsk(window.location.search), []);
  const [agreed, setAgreed] = useState(false);
  const signedIn = Boolean(session.data);

  // A sign-in that leaves the page (single sign-on, a social provider) comes
  // back to `/`, not here. Keep the address for the shell to pick up; drop it
  // once signed in, when this page has it in hand.
  useEffect(() => {
    if (session.isPending || !ask) return;
    if (signedIn) forgetPending(tabStore());
    else
      rememberPending(
        `${window.location.pathname}${window.location.search}`,
        tabStore(),
        Date.now(),
      );
  }, [session.isPending, signedIn, ask]);

  /**
   * B136 — the domain asked for a proof to ride along: somebody there is
   * about to export something, and a custom domain takes no password, code
   * or provider's redirect to prove it is still them (B57, B135). So it is
   * asked for here, with the same prompt this host uses for its own exports,
   * and only then is the server asked for a code. The server checks for
   * itself; this is what gets the person to the point where it will say yes.
   */
  const wantsProof = ask?.proof === true;
  const [proved, setProved] = useState(false);
  const gate = useStepUpGate();
  const { ensure } = gate;
  const here = `${window.location.pathname}${window.location.search}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `ensure` is a new function every render and asking once is the point
  useEffect(() => {
    if (signedIn && wantsProof && !proved) ensure(() => setProved(true), here);
  }, [signedIn, wantsProof, proved]);

  const answer = useQuery({
    queryKey: ["handover", ask?.domain, ask?.state, ask?.to, agreed, wantsProof],
    queryFn: () =>
      api.handover({
        domain: (ask as NonNullable<typeof ask>).domain,
        state: (ask as NonNullable<typeof ask>).state,
        to: (ask as NonNullable<typeof ask>).to,
        agreed,
        ...(wantsProof ? { proof: true } : {}),
      }),
    enabled: signedIn && ask !== null && (!wantsProof || proved),
    retry: false,
    // Each answer is a code that lives for a minute and is spent by the
    // redirect below. Asking again on focus would make a second one for a
    // browser that has already left.
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const go = answer.data && "go" in answer.data ? answer.data.go : null;
  useEffect(() => {
    // `replace`: Back from the customer's site should not land on a page
    // whose only act is to send the browser forward again.
    if (go) window.location.replace(go);
  }, [go]);

  const frame = (children: React.ReactNode) => (
    <main className="mx-auto mt-24 max-w-sm px-4 text-center" data-testid="handover-page">
      {children}
    </main>
  );
  const line = (text: string) => frame(<p className="text-gray-600 dark:text-gray-300">{text}</p>);

  if (!ask) return line(t("handover.incomplete"));
  if (session.isPending) return line(t("shell.loading"));
  if (!signedIn) {
    return (
      <main data-testid="handover-page">
        <p
          className="mx-auto mt-10 max-w-sm px-4 text-center text-sm text-gray-600 dark:text-gray-300"
          data-testid="handover-for"
        >
          {t("handover.signInFor", { domain: ask.domain })}
        </p>
        <AuthForm />
      </main>
    );
  }
  if (wantsProof && !proved) {
    // The prompt is open over this, or was closed without an answer: say
    // what is being asked and why, and leave a way to be asked again.
    return (
      <>
        {frame(
          <div className="rounded-lg border p-6 text-left" data-testid="handover-proof">
            <h1 className="mb-2 text-xl font-bold">
              {t("handover.proofTitle", { domain: ask.domain })}
            </h1>
            <p className="mb-5 text-sm text-gray-600 dark:text-gray-300">
              {t("handover.proofBody", { domain: ask.domain })}
            </p>
            <button
              className="w-full rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              type="button"
              data-testid="handover-prove"
              onClick={() => ensure(() => setProved(true), here)}
            >
              {t("handover.proofButton")}
            </button>
          </div>,
        )}
        {gate.dialog}
      </>
    );
  }
  if (answer.isError) {
    const unknown = answer.error instanceof ApiError && answer.error.status === 404;
    return line(t(unknown ? "handover.unknownDomain" : "handover.error", { domain: ask.domain }));
  }
  if (answer.data && "ask" in answer.data) {
    const { domain, email } = answer.data.ask;
    return frame(
      <div className="rounded-lg border p-6 text-left" data-testid="handover-ask">
        <h1 className="mb-2 text-xl font-bold">{t("handover.askTitle", { domain })}</h1>
        <p className="mb-5 text-sm text-gray-600 dark:text-gray-300">
          {t("handover.askBody", { domain, email })}
        </p>
        <button
          className="w-full rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          type="button"
          data-testid="handover-agree"
          onClick={() => setAgreed(true)}
        >
          {t("handover.continue", { email })}
        </button>
        <a
          className="mt-3 block text-center text-sm text-gray-500 hover:underline dark:text-gray-400"
          href="/"
          data-testid="handover-decline"
        >
          {t("handover.cancel")}
        </a>
      </div>,
    );
  }
  return line(t("handover.working", { domain: ask.domain }));
}
