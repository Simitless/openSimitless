import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { api } from "../api";
import PublicShell from "../components/PublicShell";
import { useI18n } from "../i18n";
import { usePageMeta } from "../seo";
import { useTemplateLauncher } from "../useTemplateLauncher";

/**
 * M32 — a template's demo page: what the app actually contains, rendered from
 * its own definition (tables, fields and their kinds, nested tables, the views
 * and dashboards it ships with), plus one-click instantiation.
 *
 * Few templates have records of their own (B175), so the record rows below are illustrative
 * placeholders — labelled as such. Everything else on the page is real.
 */

/** Illustrative cell content per field kind (a template has few records or none). */
const SAMPLE_BY_KIND: Record<string, string> = {
  text: "Lorem ipsum",
  textblock: "A longer note…",
  richtext: "Formatted text",
  number: "42",
  money: "120.00",
  slider: "7",
  rating: "★★★★☆",
  date: "12 Mar 2026",
  datetime: "12 Mar 2026, 09:30",
  duration: "1h 30m",
  email: "ada@example.com",
  tel: "+44 20 7946 0000",
  url: "example.com",
  checkbox: "☑",
  toggle: "☑",
  checkicon: "☑",
  select: "In progress",
  valueselect: "In progress",
  dropdownselect: "In progress",
  namedselect: "In progress",
  multinamedselect: "Design, Build",
  categoriestags: "Design, Build",
  multiselect: "Design, Build",
  tags: "priority, q3",
  // Relations: a linked record shows its display label.
  objectselect: "→ Acme Ltd",
  userselect: "Ada L.",
  userstags: "Ada L., Sam P.",
  identitext: "SIM-0042",
  startend: "9:00 → 17:00",
  latlngmap: "51.5074, −0.1278",
  cumulvote: "18",
  color: "#3b82f6",
  latlng: "51.5074, −0.1278",
  address: "10 Downing St, London",
  postal: "SW1A 2AA",
  plan: "12,000 → 18,400 a month",
  lines: "3 lines, 1,440.00 EUR",
  timezone: "Europe/London",
  user: "Ada L.",
  file: "contract.pdf",
  image: "photo.jpg",
  audio: "note.m4a",
  video: "clip.mp4",
  barcode: "5901234123457",
  identicode: "SIM-0042",
  calculation: "= 1 240",
  votes: "12",
  order: "1",
};

function sampleFor(kind: string): string {
  return SAMPLE_BY_KIND[kind] ?? "—";
}

export default function TemplateDemoPage() {
  const { slug } = useParams({ from: "/templates/$slug" });
  const { language } = useI18n();
  const launcher = useTemplateLauncher();
  const [activeTable, setActiveTable] = useState(0);

  const preview = useQuery({
    queryKey: ["template-preview", slug],
    queryFn: () => api.templatePreview(slug),
    retry: false,
  });
  // Friendly labels for field kinds ("latlng" → "Location"), from the live
  // plugin registry — public metadata, no account needed.
  const fieldTypes = useQuery({ queryKey: ["field-types"], queryFn: api.fieldTypes });
  const kindLabel = (kind: string) =>
    fieldTypes.data?.find((candidate) => candidate.kind === kind)?.name ?? kind;

  usePageMeta(
    preview.data ? `${preview.data.name} template — Simitless` : null,
    preview.data?.description ?? null,
    language,
  );

  if (preview.isLoading) {
    return (
      <PublicShell>
        <p className="py-16 text-center text-gray-500 dark:text-gray-400">Loading…</p>
      </PublicShell>
    );
  }
  if (!preview.data) {
    return (
      <PublicShell>
        <div className="py-16 text-center">
          <p className="text-gray-500">That template does not exist.</p>
          <Link className="mt-3 inline-block text-blue-600 hover:underline" to="/templates">
            ← Browse all templates
          </Link>
        </div>
      </PublicShell>
    );
  }

  const template = preview.data;
  const table = template.tables[activeTable] ?? template.tables[0];
  const cta = launcher.pending
    ? "Creating your app…"
    : launcher.signedIn
      ? "Use this template →"
      : "Try this template free →";

  return (
    <PublicShell>
      <nav className="pt-2 text-sm">
        <Link className="text-blue-600 hover:underline" to="/templates">
          ← All templates
        </Link>
      </nav>

      <section className="flex flex-wrap items-start justify-between gap-6 py-8">
        <div className="min-w-64 flex-1">
          <div className="flex items-center gap-3">
            <img
              src={`/api/templates/${slug}/icon`}
              alt=""
              className="size-12 rounded-xl object-cover"
              onError={(event) => {
                const img = event.currentTarget;
                const emoji = img.nextElementSibling as HTMLElement | null;
                img.style.display = "none";
                if (emoji) emoji.style.display = "inline";
              }}
            />
            <span className="text-4xl" style={{ display: "none" }}>
              {template.icon ?? "🗂"}
            </span>
            <h1 className="text-3xl font-bold tracking-tight">{template.name}</h1>
          </div>
          {template.description && (
            <p className="mt-3 max-w-2xl text-gray-500 dark:text-gray-400">
              {template.description}
            </p>
          )}
          <ul className="mt-4 flex flex-wrap gap-2 text-xs text-gray-500">
            <li className="rounded-full bg-gray-100 px-2.5 py-1 dark:bg-gray-800">
              {template.counts.tables} table{template.counts.tables > 1 ? "s" : ""}
            </li>
            <li className="rounded-full bg-gray-100 px-2.5 py-1 dark:bg-gray-800">
              {template.counts.fields} fields
            </li>
            {template.counts.dashboards > 0 && (
              <li className="rounded-full bg-gray-100 px-2.5 py-1 dark:bg-gray-800">
                {template.counts.dashboards} dashboard
                {template.counts.dashboards > 1 ? "s" : ""}
              </li>
            )}
            {template.counts.workflows > 0 && (
              <li className="rounded-full bg-gray-100 px-2.5 py-1 dark:bg-gray-800">
                {template.counts.workflows} automation
                {template.counts.workflows > 1 ? "s" : ""}
              </li>
            )}
            {template.views.map((view) => (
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
            onClick={() => launcher.launch(slug)}
          >
            {cta}
          </button>
          {!launcher.signedIn && (
            <p className="mt-2 max-w-48 text-xs text-gray-500 dark:text-gray-400">
              No account needed — claim it later and keep everything.
            </p>
          )}
          {launcher.error && (
            <p className="mt-2 max-w-48 text-xs text-red-600">{launcher.error.message}</p>
          )}
        </div>
      </section>

      {template.tables.length > 0 && table && (
        <section className="pb-8">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            What’s inside
          </h2>
          <div className="mb-3 flex flex-wrap gap-2">
            {template.tables.map((candidate, index) => (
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
              <tbody className="divide-y">
                {[0, 1, 2].map((row) => (
                  <tr key={row} className="text-gray-500 dark:text-gray-400">
                    {table.fields.map((field) => (
                      <td key={field.name} className="whitespace-nowrap px-3 py-2">
                        {sampleFor(field.kind)}
                      </td>
                    ))}
                    {table.fields.length === 0 && <td className="px-3 py-2">—</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
            Columns are the template’s real fields; the rows are placeholders
            {template.counts.records > 0
              ? `: the app itself comes with ${template.counts.records} example records.`
              : " — templates ship the structure, you bring the data."}
          </p>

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

      <section className="border-t py-10 text-center">
        <h2 className="text-2xl font-semibold">Make it yours in a click.</h2>
        <p className="mx-auto mt-2 max-w-xl text-gray-500 dark:text-gray-400">
          The template becomes a real app in your workspace — rename tables, add fields, invite
          people, or start over. Nothing is locked.
        </p>
        <button
          type="button"
          className="mt-6 rounded-lg bg-blue-600 px-6 py-3 text-white hover:bg-blue-700 disabled:opacity-50"
          disabled={launcher.pending}
          onClick={() => launcher.launch(slug)}
        >
          {cta}
        </button>
      </section>
    </PublicShell>
  );
}
