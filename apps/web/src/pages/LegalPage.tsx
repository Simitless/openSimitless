import { CommercialVisitCounting } from "@commercial";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { api } from "../api";
import { useI18n } from "../i18n";
import { usePageMeta } from "../seo";

/**
 * B33 — built-in platform legal pages (/terms and /privacy), the default a
 * self-hosted deployment ships with. An operator with real documents points
 * PLATFORM_TERMS_URL / PLATFORM_PRIVACY_URL at them; every consent link then
 * goes there instead, and these pages surface that address too in case
 * someone lands here directly.
 */
function LegalPage({ kind }: { kind: "terms" | "privacy" }) {
  const { language } = useI18n();
  const meta = useQuery({ queryKey: ["terms-meta"], queryFn: api.termsMeta });
  const official = kind === "terms" ? meta.data?.termsUrl : meta.data?.privacyUrl;
  usePageMeta(
    kind === "terms" ? "Terms of Service — Simitless" : "Privacy Policy — Simitless",
    kind === "terms"
      ? "The terms under which this Simitless deployment is offered."
      : "What this Simitless deployment collects and why.",
    language,
  );

  return (
    <main className="mx-auto max-w-2xl p-8 font-sans">
      <p className="mb-6 text-sm">
        <Link className="text-gray-500 dark:text-gray-400 hover:text-blue-600" to="/welcome">
          ← Simitless
        </Link>
      </p>
      <h1 className="mb-1 text-2xl font-bold">
        {kind === "terms" ? "Terms of Service" : "Privacy Policy"}
      </h1>
      <p className="mb-6 text-sm text-gray-500">
        {meta.data?.version ? `Version ${meta.data.version}. ` : ""}
        Default document for this Simitless deployment.
      </p>

      {official && (
        <p className="mb-6 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          The operator of this deployment publishes its official{" "}
          {kind === "terms" ? "terms" : "privacy policy"} at{" "}
          <a className="underline" href={official} target="_blank" rel="noreferrer">
            {official}
          </a>
          . That document governs; the text below is the built-in default.
        </p>
      )}

      {kind === "terms" ? (
        <div className="space-y-4 text-sm leading-relaxed text-gray-700">
          <section>
            <h2 className="mb-1 font-semibold text-gray-900">1. The service</h2>
            <p>
              This deployment of Simitless lets you create workspaces, model data and collaborate on
              it. It is provided as-is by the operator of this server; the Simitless software itself
              is open source and carries its own licence.
            </p>
          </section>
          <section>
            <h2 className="mb-1 font-semibold text-gray-900">2. Your account</h2>
            <p>
              You are responsible for the accuracy of your account details and for keeping your
              credentials safe. Accounts created anonymously ("just try it") hold data on the same
              terms, but may expire per the operator's retention settings.
            </p>
          </section>
          <section>
            <h2 className="mb-1 font-semibold text-gray-900">3. Your data</h2>
            <p>
              Data you put into your workspaces remains yours. You grant the operator only the
              rights needed to store and serve it back to you and to the collaborators you invite.
              Apps you publish openly are shared under the data licence you select for them.
            </p>
          </section>
          <section>
            <h2 className="mb-1 font-semibold text-gray-900">4. Acceptable use</h2>
            <p>
              Do not use the service to store or distribute unlawful content, to infringe others'
              rights, or to disrupt the service itself. The operator may suspend accounts that do.
            </p>
          </section>
          <section>
            <h2 className="mb-1 font-semibold text-gray-900">5. Liability</h2>
            <p>
              To the extent permitted by law, the service is provided without warranty and the
              operator's liability is limited to the amount you paid for it, if any.
            </p>
          </section>
          <section>
            <h2 className="mb-1 font-semibold text-gray-900">6. Changes</h2>
            <p>
              When these terms change you will be asked to accept the new version before continuing
              to use your account. Earlier acceptances stay on record.
            </p>
          </section>
        </div>
      ) : (
        <div className="space-y-4 text-sm leading-relaxed text-gray-700">
          <section>
            <h2 className="mb-1 font-semibold text-gray-900">1. What is collected</h2>
            <p>
              Your account details (name, email address, language preference), the content you
              create in your workspaces, and operational logs needed to run the service securely.
            </p>
          </section>
          <section>
            <h2 className="mb-1 font-semibold text-gray-900">2. How it is used</h2>
            <p>
              To provide the service: authenticate you, store and serve your data, notify you and
              your collaborators of activity you subscribed to, and keep the service reliable. Your
              data is not sold.
            </p>
          </section>
          <section>
            <h2 className="mb-1 font-semibold text-gray-900">3. Cookies</h2>
            <p>
              The service sets the cookies required to keep you signed in. Any additional analytics
              an operator adds are theirs to disclose here or in their own policy.
            </p>
            {/* The operator's own disclosure, when the build carries one
                (commercial.ts, CommercialVisitCounting): this is the place
                the sentence above sends a reader to. */}
            {CommercialVisitCounting && (
              <p className="mt-2" data-testid="visit-counting">
                {CommercialVisitCounting.title}. {CommercialVisitCounting.body}
              </p>
            )}
          </section>
          <section>
            <h2 className="mb-1 font-semibold text-gray-900">4. Retention and deletion</h2>
            <p>
              Your data is kept while your account is active. Deleting your account removes your
              personal data; consent records are retained as legal evidence where required.
            </p>
          </section>
          <section>
            <h2 className="mb-1 font-semibold text-gray-900">5. Contact</h2>
            <p>For privacy questions, contact the operator of this deployment.</p>
          </section>
        </div>
      )}
    </main>
  );
}

export function TermsPage() {
  return <LegalPage kind="terms" />;
}

export function PrivacyPage() {
  return <LegalPage kind="privacy" />;
}
