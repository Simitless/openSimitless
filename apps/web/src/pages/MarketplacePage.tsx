import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { api } from "../api";
import PublicShell from "../components/PublicShell";
import TemplateCard from "../components/TemplateCard";
import { useI18n } from "../i18n";
import { usePageMeta } from "../seo";

const CATEGORIES = [
  "other",
  "sales",
  "operations",
  "projects",
  "hr",
  "marketing",
  "finance",
  "support",
];

/**
 * B29 — the public marketplace gallery: every app a workspace has chosen to
 * publish, searchable, each linking to its own listing page. Free (no
 * payments) and reachable without an account, same posture as the M21
 * template catalogue — the difference is what's listed here comes from real
 * workspaces, not a developer-curated set.
 *
 * The curated set is shown here too, under the workspaces' listings: the
 * legacy marketplace was where a visitor found ready-made apps, and a
 * marketplace with nothing published yet — simitless.com's, at launch — read
 * as an empty shop while 68 templates sat one page away. Shown from the
 * catalogue itself rather than published as listings from an official
 * workspace, so there is one copy of each template, it updates with the
 * release, and every self-hosted instance has it too. Templates carry no
 * category, so a category filter hides them; the search covers both.
 */
export default function MarketplacePage() {
  const { language } = useI18n();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const listings = useQuery({
    queryKey: ["marketplace-listings", query, category],
    queryFn: () =>
      api.marketplaceListings({ q: query || undefined, category: category || undefined }),
  });
  const list = listings.data?.listings ?? [];
  const templates = useQuery({ queryKey: ["templates"], queryFn: api.templates });
  const matchingTemplates = useMemo(() => {
    if (category) return [];
    const needle = query.trim().toLowerCase();
    const all = templates.data ?? [];
    if (!needle) return all;
    return all.filter(
      (template) =>
        template.name.toLowerCase().includes(needle) ||
        template.description.toLowerCase().includes(needle),
    );
  }, [templates.data, query, category]);

  usePageMeta(
    "App marketplace — Simitless",
    "Apps other workspaces have published — install a working copy into your own workspace in one click.",
    language,
  );

  return (
    <PublicShell>
      <section className="py-10 text-center">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Marketplace</h1>
        <p className="mx-auto mt-3 max-w-2xl text-gray-500 dark:text-gray-400">
          Apps published by other workspaces and ready-made templates — install a real, independent
          copy into your own workspace.
        </p>
        <input
          className="mx-auto mt-6 block w-full max-w-md rounded-lg border px-4 py-2"
          placeholder="Search the marketplace…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className="mx-auto mt-3 flex max-w-md flex-wrap justify-center gap-1.5">
          <button
            type="button"
            className={`rounded-full border px-2.5 py-0.5 text-xs ${
              category === ""
                ? "border-blue-400 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300"
                : "text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-800"
            }`}
            onClick={() => setCategory("")}
          >
            all
          </button>
          {CATEGORIES.map((candidate) => (
            <button
              key={candidate}
              type="button"
              className={`rounded-full border px-2.5 py-0.5 text-xs ${
                category === candidate
                  ? "border-blue-400 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300"
                  : "text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-800"
              }`}
              onClick={() => setCategory(candidate)}
            >
              {candidate}
            </button>
          ))}
        </div>
      </section>

      {listings.isLoading && (
        <p className="pb-16 text-center text-gray-500 dark:text-gray-400">Loading…</p>
      )}
      {listings.isError && (
        <p className="pb-16 text-center text-red-600">{listings.error.message}</p>
      )}

      {list.length > 0 && (
        <section className="grid gap-4 pb-10 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((listing) => (
            <Link
              key={listing.id}
              to="/marketplace/$id"
              params={{ id: listing.id }}
              className="rounded-xl border p-4 hover:border-blue-300 hover:shadow-sm"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">{listing.title}</h2>
                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-500 dark:bg-gray-800">
                  {listing.category}
                </span>
              </div>
              {listing.description && (
                <p className="mt-1 line-clamp-2 text-sm text-gray-500 dark:text-gray-400">
                  {listing.description}
                </p>
              )}
              <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                {listing.installCount} install{listing.installCount === 1 ? "" : "s"}
              </p>
            </Link>
          ))}
        </section>
      )}
      {!listings.isLoading && list.length === 0 && (query || category) && (
        <p className="pb-10 text-center text-gray-500 dark:text-gray-400">
          No published app matches that search.
        </p>
      )}

      {matchingTemplates.length > 0 && (
        <section aria-labelledby="marketplace-templates" className="pb-16">
          <h2 id="marketplace-templates" className="text-xl font-semibold">
            Templates by Simitless
          </h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {matchingTemplates.length} ready-made apps from the open catalogue — open one to see
            what is inside, then make it yours.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {matchingTemplates.map((template) => (
              <TemplateCard key={template.slug} template={template} />
            ))}
          </div>
        </section>
      )}
    </PublicShell>
  );
}
