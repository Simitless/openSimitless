import { formatMoney } from "@simitless/plugin-sdk/client";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { api, ApiError, type MarketplaceCommerce } from "../api";
import PublicShell from "../components/PublicShell";
import { useI18n } from "../i18n";
import { usePageMeta } from "../seo";
import { useMarketplaceLauncher } from "../useMarketplaceLauncher";

/** B29 — a marketplace listing's page: what it contains, plus one-click install. */
export default function MarketplaceListingPage() {
  const { id } = useParams({ from: "/marketplace/$id" });
  const { language } = useI18n();
  const launcher = useMarketplaceLauncher();
  const [activeTable, setActiveTable] = useState(0);

  const listing = useQuery({
    queryKey: ["marketplace-listing", id],
    queryFn: () => api.marketplaceListing(id),
    retry: false,
  });
  const fieldTypes = useQuery({ queryKey: ["field-types"], queryFn: api.fieldTypes });
  const kindLabel = (kind: string) =>
    fieldTypes.data?.find((candidate) => candidate.kind === kind)?.name ?? kind;

  usePageMeta(
    listing.data ? `${listing.data.title} — Simitless marketplace` : null,
    listing.data?.description ?? null,
    language,
  );

  if (listing.isLoading) {
    return (
      <PublicShell>
        <p className="py-16 text-center text-gray-500 dark:text-gray-400">Loading…</p>
      </PublicShell>
    );
  }
  if (!listing.data) {
    return (
      <PublicShell>
        <div className="py-16 text-center">
          <p className="text-gray-500">That listing does not exist (or was unpublished).</p>
          <Link className="mt-3 inline-block text-blue-600 hover:underline" to="/marketplace">
            ← Browse the marketplace
          </Link>
        </div>
      </PublicShell>
    );
  }

  const data = listing.data;
  const table = data.preview.tables[activeTable] ?? data.preview.tables[0];
  // B29 P2: a commercial module may price this listing; the open build never
  // sets `commerce`. A refused install (402) carries where to buy. The amount
  // is in the currency's minor unit, which is not always a hundredth — a
  // yen has none — so the shared formatter asks the currency.
  const formatPrice = (commerce: MarketplaceCommerce) =>
    formatMoney(commerce.amount, commerce.currency);
  const purchaseNeeded =
    launcher.error instanceof ApiError && launcher.error.detail?.needsPurchase === true
      ? (launcher.error.detail.checkoutPath as string | null)
      : null;
  const cta = launcher.pending
    ? "Installing…"
    : data.commerce
      ? `Get for ${formatPrice(data.commerce)} →`
      : launcher.signedIn
        ? "Install into my workspace →"
        : "Try it free →";

  return (
    <PublicShell>
      <nav className="pt-2 text-sm">
        <Link className="text-blue-600 hover:underline" to="/marketplace">
          ← Marketplace
        </Link>
      </nav>

      <section className="flex flex-wrap items-start justify-between gap-6 py-8">
        <div className="min-w-64 flex-1">
          <div className="flex items-center gap-3">
            <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs text-gray-500 dark:bg-gray-800">
              {data.category}
            </span>
            <h1 className="text-3xl font-bold tracking-tight">{data.title}</h1>
          </div>
          {data.description && (
            <p className="mt-3 max-w-2xl text-gray-500 dark:text-gray-400">{data.description}</p>
          )}
          <ul className="mt-4 flex flex-wrap gap-2 text-xs text-gray-500">
            <li className="rounded-full bg-gray-100 px-2.5 py-1 dark:bg-gray-800">
              {data.preview.counts.tables} table{data.preview.counts.tables === 1 ? "" : "s"}
            </li>
            <li className="rounded-full bg-gray-100 px-2.5 py-1 dark:bg-gray-800">
              {data.preview.counts.fields} fields
            </li>
            <li className="rounded-full bg-gray-100 px-2.5 py-1 dark:bg-gray-800">
              {data.installCount} install{data.installCount === 1 ? "" : "s"}
            </li>
            {data.commerce && (
              <li className="rounded-full bg-green-50 px-2.5 py-1 font-medium text-green-800 dark:bg-green-950 dark:text-green-300">
                {formatPrice(data.commerce)}
              </li>
            )}
            {data.preview.views.map((view) => (
              <li
                key={view}
                className="rounded-full bg-blue-50 px-2.5 py-1 text-blue-700 dark:bg-blue-950 dark:text-blue-300"
              >
                {view} view
              </li>
            ))}
          </ul>
        </div>
        <div className="shrink-0">
          <button
            type="button"
            className="rounded-lg bg-blue-600 px-6 py-3 text-white hover:bg-blue-700 disabled:opacity-50"
            disabled={launcher.pending}
            onClick={() => launcher.launch(id)}
          >
            {cta}
          </button>
          {!launcher.signedIn && !data.commerce && (
            <p className="mt-2 max-w-48 text-xs text-gray-500 dark:text-gray-400">
              No account needed — claim it later and keep everything.
            </p>
          )}
          {purchaseNeeded ? (
            <p className="mt-2 max-w-48 text-xs">
              <a
                className="font-medium text-blue-600 hover:underline"
                href={purchaseNeeded}
                data-testid="marketplace-buy-link"
              >
                Complete the purchase →
              </a>
              <span className="mt-1 block text-gray-500 dark:text-gray-400">
                Then install again — the listing unlocks for this workspace.
              </span>
            </p>
          ) : (
            launcher.error && (
              <p className="mt-2 max-w-48 text-xs text-red-600">{launcher.error.message}</p>
            )
          )}
        </div>
      </section>

      {data.preview.tables.length > 0 && table && (
        <section className="pb-16">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            What’s inside
          </h2>
          <div className="mb-3 flex flex-wrap gap-2">
            {data.preview.tables.map((candidate, index) => (
              <button
                key={candidate.name}
                type="button"
                className={`rounded-full border px-3 py-1 text-sm ${
                  index === activeTable
                    ? "border-blue-400 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300"
                    : "text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-800"
                }`}
                onClick={() => setActiveTable(index)}
              >
                🗂 {candidate.name}
                <span className="ml-1.5 text-xs text-gray-500 dark:text-gray-400">
                  {candidate.fields.length}
                </span>
              </button>
            ))}
          </div>

          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left dark:bg-gray-900">
                <tr>
                  {table.fields.map((field) => (
                    <th key={field.name} className="whitespace-nowrap px-3 py-2 font-medium">
                      {field.name}
                      {field.required && <span className="ml-0.5 text-red-400">*</span>}
                      <span className="ml-2 rounded bg-gray-100 px-1.5 py-0.5 text-[0.6875rem] font-normal text-gray-500 dark:bg-gray-800">
                        {kindLabel(field.kind)}
                      </span>
                    </th>
                  ))}
                  {table.fields.length === 0 && (
                    <th className="px-3 py-2 font-medium text-gray-500 dark:text-gray-400">
                      No fields
                    </th>
                  )}
                </tr>
              </thead>
            </table>
          </div>
          {table.subTables.length > 0 && (
            <p className="mt-3 text-sm text-gray-500">
              Each {table.name} record also holds{" "}
              {table.subTables.map((sub, index) => (
                <span key={sub.name}>
                  {index > 0 && ", "}
                  <span className="font-medium">{sub.name}</span>{" "}
                  <span className="text-gray-500 dark:text-gray-400">
                    ({sub.fieldCount} fields)
                  </span>
                </span>
              ))}
              .
            </p>
          )}
        </section>
      )}
    </PublicShell>
  );
}
