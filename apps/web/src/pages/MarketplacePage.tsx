import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { api } from "../api";
import PublicShell from "../components/PublicShell";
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
          {listings.data ? `${listings.data.total} apps` : "Apps"} published by other workspaces —
          install a real, independent copy into yours.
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

      <section className="grid gap-4 pb-16 sm:grid-cols-2 lg:grid-cols-3">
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
      {!listings.isLoading && list.length === 0 && (
        <p className="pb-16 text-center text-gray-500 dark:text-gray-400">
          {query || category ? "No app matches that search." : "Nothing published yet."}
        </p>
      )}
    </PublicShell>
  );
}
