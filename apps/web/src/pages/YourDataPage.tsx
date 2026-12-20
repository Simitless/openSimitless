import { CommercialVisitCounting } from "@commercial";
import { Link } from "@tanstack/react-router";
import { useI18n } from "../i18n";
import { usePageMeta } from "../seo";

/**
 * Start here, leave whenever, keep everything.
 *
 * POSITION.md §4.2 argues this is the platform's most defensible position and
 * the one nobody can act on, because it reads as a deployment note rather than
 * a promise: per-workspace database routing, AGPL, and an export that
 * round-trips add up to a continuity no competitor in this category offers —
 * the hosted products structurally cannot, and the open ones do not have the
 * hosted half.
 *
 * The same two rules as `SecurityPage`: nothing here that is not built, and
 * every claim names the mechanism, because "your data is yours" is a sentence
 * every vendor writes and none of them mean the same thing by.
 */

export interface Promise_ {
  title: string;
  body: string;
}

export const CONTINUITY: Promise_[] = [
  {
    title: "Your own Postgres, per workspace",
    body: "A workspace can be pointed at a database you host — a row in the routing table, not a separate deployment. The rest of the platform keeps working, because every read already resolves through that table.",
  },
  {
    title: "The whole thing is a Postgres dump",
    body: "No proprietary store, no object graph only our code can read. Two databases and an uploads directory; the backup drill is four commands and it is written down.",
  },
  {
    title: "An app is a file",
    body: "Export an application's definition and import it somewhere else — ids are remapped, so the copy coexists with the original. It is the same mechanism templates are built on, which is why it is exercised constantly rather than only when somebody leaves.",
  },
  {
    title: "Records leave as records",
    body: "CSV per table for the whole app, or the API and MCP server for anything more precise. Every route that hands over a whole table asks you to prove yourself first, which is the same door your data would leave by.",
  },
  {
    title: "Your browser talks to one host: this one",
    body: "{analytics}, no font CDN, no avatar service. That last one was here until we counted what it cost: an avatar renders for every colleague on a screen, so a browser was sending a third party a hash of a dozen addresses that were not its owner's to give. A test now fails the build if a new host appears in the client.",
  },
  {
    title: "AGPL, so the exit is not ours to withdraw",
    body: "Not open-core with the important half held back — the platform, its security posture and its SSO are the AGPL thing, and the plugin SDK is MIT so an addon you write carries whatever licence you choose. If we stopped shipping tomorrow, the deployment you are running is still yours to run.",
  },
];

const LIMITS: Promise_[] = [
  {
    title: "A workspace snapshot does not copy your files",
    body: "It lists them. Uploads already live in durable storage, and a restore lands in the same workspace, so the copy is deliberate rather than automatic — if you want a self-contained archive, the manifest names exactly what to take.",
  },
  {
    title: "Moving a workspace to your own database is an operator action",
    body: "The routing exists; there is no self-serve button for it yet. Today it is a conversation and a migration, not a toggle.",
  },
  {
    title: "A map draws its tiles from somewhere",
    body: "The one exception to the line above, and only on a screen with a map on it. By default the tiles come from OpenStreetMap, so that host learns roughly where somebody looked and from which address. It is one setting — MAP_TILE_URL — so a deployment can point it at its own tile server and have nothing leave at all; until it does, the admin readiness screen reports it as a decision nobody has made rather than as a tick.",
  },
  {
    title: "Leaving is not automated end to end",
    body: 'Every piece is here and documented, and nothing is locked. There is no single "export everything and close my account" button that does the whole sequence for you.',
  },
];

/**
 * "No analytics" is true of the platform and of every deployment that adds
 * none. One that counts visits says where (commercial.ts,
 * CommercialVisitCounting): the claim narrows to the app, and the counting
 * joins the seams below, rather than the page keeping a sentence that is
 * false where it is read.
 */
export function withCounting(items: Promise_[], counting: Promise_ | null): Promise_[] {
  const analytics = counting ? "No analytics inside the app" : "No analytics";
  return items.map((item) => ({ ...item, body: item.body.replace("{analytics}", analytics) }));
}

const continuity = withCounting(CONTINUITY, CommercialVisitCounting);
const limits = CommercialVisitCounting ? [CommercialVisitCounting, ...LIMITS] : LIMITS;

function PromiseList({ items }: { items: Promise_[] }) {
  return (
    <ul className="mb-8 grid gap-3 sm:grid-cols-2">
      {items.map((item) => (
        <li key={item.title} className="rounded-lg border p-4">
          <h3 className="mb-1 font-semibold text-sm">{item.title}</h3>
          <p className="text-gray-600 text-sm dark:text-gray-300">{item.body}</p>
        </li>
      ))}
    </ul>
  );
}

export default function YourDataPage() {
  const { language } = useI18n();
  usePageMeta(
    "Your data — Simitless",
    "Start hosted, move to your own Postgres, take everything with you. Per-workspace database routing, exports that round-trip, and an AGPL licence that makes the exit permanent.",
    language,
  );

  return (
    <main className="mx-auto max-w-3xl p-8 font-sans">
      <p className="mb-6 text-sm">
        <Link className="text-gray-500 dark:text-gray-400 hover:text-blue-600" to="/welcome">
          ← Simitless
        </Link>
      </p>

      <h1 className="mb-2 font-bold text-3xl">Your data</h1>
      <p className="mb-8 text-gray-600 text-lg dark:text-gray-300">
        Start here, leave whenever, keep everything. Every part of that is a mechanism you can check
        rather than a promise you have to trust.
      </p>

      <h2 className="mb-3 font-semibold text-gray-500 text-sm uppercase tracking-wide">
        What makes it true
      </h2>
      <PromiseList items={continuity} />

      <h2 className="mb-3 font-semibold text-gray-500 text-sm uppercase tracking-wide">
        Where the seams are
      </h2>
      {/*
        The same reason SecurityPage names its limits: a page that only lists
        strengths teaches a careful reader to discount all of it. These three
        are the honest gaps between "nothing is locked" and "leaving is a
        button", and a prospect who finds them out later would be right to
        wonder what else was omitted.
      */}
      <PromiseList items={limits} />

      <p className="text-gray-500 text-sm">
        The operational detail — the routing table, the backup drill, the upgrade path — is in{" "}
        <a
          className="underline"
          href="https://github.com/Simitless/openSimitless/blob/main/docs/SELF-HOSTING.md"
          target="_blank"
          rel="noreferrer"
        >
          SELF-HOSTING.md
        </a>
        , and the account-security half is on the{" "}
        <Link className="underline" to="/security">
          security page
        </Link>
        .
      </p>
    </main>
  );
}
