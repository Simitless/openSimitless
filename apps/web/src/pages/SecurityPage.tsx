import { Link } from "@tanstack/react-router";
import { useI18n } from "../i18n";
import { usePageMeta } from "../seo";

/**
 * What this platform does about account security, said out loud.
 *
 * POSITION.md §3.5 calls this the cheapest differentiation available, and it
 * is a page rather than a feature for a reason: every item below already
 * shipped, is covered by tests, and is in the **open** build — and nobody
 * outside this repository could discover any of it. Most open-core competitors
 * put single sign-on behind an enterprise tier; a prospect comparing them has
 * no way to learn that here it is four environment variables and no invoice.
 *
 * Two rules for editing this page:
 *
 * - **Nothing goes here that is not built.** A security page is the worst
 *   possible place to describe a roadmap, and a claim found to be untrue costs
 *   more than the feature was worth.
 * - **Each claim names the shape of the thing**, not just its acronym, so a
 *   reader can tell whether it is the version they need.
 */

interface Claim {
  title: string;
  body: string;
}

/** Sign-in and account protection — B55, B56, B6, B57, B58, B59/B60, B61. */
const ACCOUNT: Claim[] = [
  {
    title: "Passkeys (WebAuthn)",
    body: "The only credential here that cannot be phished. Register a device or a security key and sign in with it — no password to steal, reuse or leak.",
  },
  {
    title: "Two-factor authentication",
    body: "TOTP with ten single-use recovery codes. Enrolling and arming are separate steps, so a half-finished setup can never lock you out of your own account.",
  },
  {
    title: "Single sign-on, not an upsell",
    body: "OIDC (Keycloak, Entra, Okta, Authelia…) from four environment variables, SAML 2.0 for the directories OIDC cannot reach, and SCIM 2.0 provisioning so your directory decides who is a member. All of it in the open build, under AGPL.",
  },
  {
    title: "Step-up before bulk data",
    body: "A session answers “who signed in” once and then stands for weeks — fine everywhere except the routes that hand over a whole table, app or workspace in one request. Those ask again, and the fresh proof stands fifteen minutes.",
  },
  {
    title: "A stranger's sign-in is announced",
    body: "Browsers are recognised by a signed cookie. The first is recorded silently; every later one sends an email — because the threat a password cannot answer is a correct password used from somebody else's machine.",
  },
  {
    title: "Unusual-connection detection (optional)",
    body: "Impossible travel, a country change, a new network and a new device are weighted into one score that raises the volume of a notification. It blocks nothing — refusing on a geo signal locks out more travellers than attackers — and it is off until an operator turns it on.",
  },
];

/** Where the data lives and who may read it. */
const DATA: Claim[] = [
  {
    title: "Your database, if you want it",
    body: "A workspace can be pointed at its own Postgres — including one you host. Data residency and a noisy-neighbour escape hatch without running a second deployment.",
  },
  {
    title: "Permissions that reach the field",
    body: "Roles, custom roles with additive capabilities, per-table and per-record rules, and per-field read controls resolved at every level of a document's recursion — printing an invoice is not permission to read its line items.",
  },
  {
    title: "Records that cannot quietly go wrong",
    body: "Write-time rules: cross-field constraints, group invariants (debits equal credits), and period locks that settle a closed month against every write path — not a report that shows you the damage afterwards.",
  },
  {
    title: "An audit trail, and a hash-chained config history",
    body: "Who did what, and what the app's definition looked like when they did it.",
  },
  {
    title: "Take it with you",
    body: "AGPL, an export that round-trips, and a documented backup drill. Start hosted, move to your own machine, keep everything — the licence is the guarantee, not a promise.",
  },
];

function ClaimList({ claims }: { claims: Claim[] }) {
  return (
    <ul className="mb-8 grid gap-3 sm:grid-cols-2">
      {claims.map((claim) => (
        <li key={claim.title} className="rounded-lg border p-4">
          <h3 className="mb-1 font-semibold text-sm">{claim.title}</h3>
          <p className="text-gray-600 text-sm dark:text-gray-300">{claim.body}</p>
        </li>
      ))}
    </ul>
  );
}

export default function SecurityPage() {
  const { language } = useI18n();
  usePageMeta(
    "Security — Simitless",
    "Passkeys, two-factor, SSO, SAML and SCIM, step-up verification and device recognition — in the open-source build, with no enterprise tier.",
    language,
  );

  return (
    <main className="mx-auto max-w-3xl p-8 font-sans">
      <p className="mb-6 text-sm">
        <Link className="text-gray-500 dark:text-gray-400 hover:text-blue-600" to="/welcome">
          ← Simitless
        </Link>
      </p>

      <h1 className="mb-2 font-bold text-3xl">Security</h1>
      <p className="mb-8 text-gray-600 text-lg dark:text-gray-300">
        Everything on this page is in the open-source build, under AGPL. There is no security tier,
        no SSO surcharge, and nothing here that a self-hosted deployment has to buy.
      </p>

      <h2 className="mb-3 font-semibold text-gray-500 text-sm uppercase tracking-wide">
        Getting into an account
      </h2>
      <ClaimList claims={ACCOUNT} />

      <h2 className="mb-3 font-semibold text-gray-500 text-sm uppercase tracking-wide">
        Your data, and who reaches it
      </h2>
      <ClaimList claims={DATA} />

      <h2 className="mb-3 font-semibold text-gray-500 text-sm uppercase tracking-wide">
        What we do not claim
      </h2>
      {/*
        This section is the reason the rest is worth reading. A security page
        that only lists strengths teaches a careful reader to discount all of
        it; naming the limits is what makes the claims above checkable.
      */}
      <ul className="mb-8 list-disc space-y-2 pl-5 text-gray-600 text-sm dark:text-gray-300">
        <li>
          <strong>No compliance certification.</strong> No SOC 2 report, no ISO 27001. The
          primitives an auditor asks about are here; the audit is not.
        </li>
        <li>
          <strong>Self-hosting means you hold the keys and the responsibility.</strong> Backups,
          your Postgres upgrades and your machine's patching are yours. The backup drill is written
          down and meant to be rehearsed.
        </li>
        <li>
          <strong>Single sign-on is per deployment, not per workspace.</strong> Right for a company
          running its own instance; not yet the shape a multi-tenant host needs.
        </li>
        <li>
          <strong>Accessibility: an automated floor, not an audited conformance claim.</strong>{" "}
          Every screen we test passes WCAG 2 AA on every rule axe can check, and the build fails if
          that stops being true. Automated rules catch roughly a third of what matters — nothing
          here has been through an audit, or in front of somebody who uses a screen reader daily.
        </li>
        <li>
          <strong>A document template is authored HTML, trusted inside its workspace.</strong>{" "}
          Scripts and event handlers are stripped, but layout markup — including a stylesheet and an
          image from an address the author chose — is the feature. Whoever can edit templates in a
          workspace can put a remote image in a document its readers print.
        </li>
      </ul>

      <p className="text-gray-500 text-sm">
        Found something? Please report it privately rather than opening a public issue — the contact
        address is in the repository's{" "}
        <a
          className="underline"
          href="https://github.com/Simitless/openSimitless"
          target="_blank"
          rel="noreferrer"
        >
          README
        </a>
        .
      </p>
    </main>
  );
}
