import { Link } from "@tanstack/react-router";
import { useI18n } from "../i18n";
import { usePageMeta } from "../seo";

/**
 * The comparison page POSITION.md §3.5 asks for — written as questions rather
 * than as a table of competitors.
 *
 * That is a deliberate departure from what the review imagined, and the reason
 * is that a competitor table cannot be kept honest. It would assert facts about
 * other people's pricing and roadmaps that we cannot verify, that change
 * without telling us, and that a reader can check faster than we can update.
 * One stale row and the whole page reads as marketing.
 *
 * Questions age differently. Each one below is a real fork in how a tool in
 * this category is built, we answer it in one sentence about **our own**
 * mechanism, and the reader carries it to whoever else they are evaluating.
 * Where the honest answer is "they may well do this too", it says so — a
 * comparison that wins every row is one nobody believes.
 */

interface Question {
  ask: string;
  /** Why the answer separates tools, in the buyer's terms. */
  why: string;
  /** What is true here, and only what can be checked. */
  ours: string;
  /** Stated when this is not actually a differentiator. */
  fair?: string;
}

const QUESTIONS: Question[] = [
  {
    ask: "Is single sign-on on the price list?",
    why: "SSO is usually the first thing a company needs and the last thing a plan includes, which turns a security control into a budget conversation.",
    ours: "OIDC, SAML and SCIM are in the open-source build. Four environment variables, no tier, no invoice.",
  },
  {
    ask: "Can the tool refuse a wrong record, or only report one?",
    why: "A spreadsheet-shaped product lets the sheet go wrong and offers a view that shows it. That is the difference between a tool a finance team may use and one their auditor rejects.",
    ours: "Rules are enforced at write time: cross-field constraints, group invariants (debits equal credits), and period locks that settle a closed month against every write path.",
  },
  {
    ask: "Where does the data physically live, and can that change later?",
    why: "Most answers are “our cloud”, permanently. It becomes a real question the first time somebody asks about residency.",
    ours: "A workspace can be pointed at a Postgres you host, without a separate deployment. See “your data” for the mechanism and its seams.",
  },
  {
    ask: "If you stopped paying, what would you still have?",
    why: "Export formats are not the same as continuity. A CSV of the rows is not the app.",
    ours: "AGPL, an app definition that round-trips through import, and two Postgres databases you can dump. The deployment you are running stays yours to run.",
  },
  {
    ask: "Can an agent build and operate in it, and can it be bounded?",
    why: "Everything now has a chat box. The useful question is whether an LLM can be given real authority and real limits, which is a permissions problem rather than a prompt.",
    ours: "An MCP server, a published OpenAPI document, API tokens scoped per workspace and read-only, per-workspace spend ceilings, and an audit log that records what the agent did.",
  },
  {
    ask: "How much of it can you replace without forking?",
    why: "Every platform has a shape its authors did not anticipate. What matters is whether extending it means asking them.",
    ours: "Field kinds, views, exporters, importers, connectors, workflow steps, widgets and email transports are all plugins against an MIT-licensed SDK, and a workspace can load a third-party view at runtime.",
  },
  {
    ask: "How large is the ecosystem?",
    why: "Templates, integrations, community answers and people who already know the tool are real value, and they take years to accumulate.",
    ours: "Small. Sixty-eight templates, a plugin SDK on npm, and a marketplace with no third parties in it yet.",
    fair: "This is the row where the established tools win, and it is not close. If a large integration catalogue is what decides it, they are the right answer.",
  },
  {
    ask: "Can you actually work from a phone?",
    why: "Two different questions get answered as one. Most tools mean “the screens resize”; field work — inspections, stock counts, site visits — means capturing data with no signal and syncing later.",
    ours: "Yes to both, with a limit worth knowing. Every screen is laid out for a 390px phone and a test fails the build if any page scrolls sideways; the web app installs to the home screen. A NEW record made with no signal is held on the device, survives the app being closed, and is sent when the connection returns — and if the server refuses it on arrival, it is kept with the reason for you to fix rather than thrown away.",
    fair: "Editing an existing record still needs a connection: an edit sends only the fields you touched, which is what lets two people work on one record at once, and a queued edit would undo that. So if your field work is capture, this does it; if it is amending records offline, ask again.",
  },
];

export default function HowWeComparePage() {
  const { language } = useI18n();
  usePageMeta(
    "How to compare — Simitless",
    "Eight questions worth asking any low-code data platform, and our own answers — including where we are behind.",
    language,
  );

  return (
    <main className="mx-auto max-w-3xl p-8 font-sans">
      <p className="mb-6 text-sm">
        <Link className="text-gray-500 dark:text-gray-400 hover:text-blue-600" to="/welcome">
          ← Simitless
        </Link>
      </p>

      <h1 className="mb-2 font-bold text-3xl">How to compare</h1>
      <p className="mb-8 text-gray-600 text-lg dark:text-gray-300">
        Not a table of competitors — those go stale the week somebody changes a price, and you can
        check them faster than we can update them. These are the questions where tools in this
        category genuinely differ, with our own answers — including where we are behind.
      </p>

      <ol className="space-y-6">
        {QUESTIONS.map((question, index) => (
          <li key={question.ask} className="rounded-lg border p-4">
            <h2 className="font-semibold text-base">
              <span className="mr-2 text-gray-300">{index + 1}</span>
              {question.ask}
            </h2>
            <p className="mt-1 text-gray-500 text-sm">{question.why}</p>
            <p className="mt-2 text-sm">
              <span className="mr-1 font-semibold text-gray-500 dark:text-gray-400 text-xs uppercase">
                Here
              </span>
              {question.ours}
            </p>
            {question.fair && (
              <p className="mt-2 rounded bg-amber-50 p-2 text-amber-900 text-sm dark:bg-amber-950 dark:text-amber-200">
                {question.fair}
              </p>
            )}
          </li>
        ))}
      </ol>

      <p className="mt-8 text-gray-500 text-sm">
        The detail behind the first four questions is on the{" "}
        <Link className="underline" to="/security">
          security
        </Link>{" "}
        and{" "}
        <Link className="underline" to="/your-data">
          your data
        </Link>{" "}
        pages.
      </p>
    </main>
  );
}
