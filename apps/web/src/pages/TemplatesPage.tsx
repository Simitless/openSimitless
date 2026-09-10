import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { api } from "../api";
import PublicShell from "../components/PublicShell";
import TemplateCard from "../components/TemplateCard";
import { useI18n } from "../i18n";
import { usePageMeta } from "../seo";

/**
 * M32 — the public template catalogue: every starter app in the open M21
 * catalogue, searchable, each linking to its demo page. Reachable without an
 * account (templates are open CC-BY content) and listed in the sitemap, so
 * each one is an entry point into the platform.
 */
export default function TemplatesPage() {
  const { language } = useI18n();
  const [query, setQuery] = useState("");
  const templates = useQuery({ queryKey: ["templates"], queryFn: api.templates });
  const list = templates.data ?? [];

  usePageMeta(
    "Application templates — Simitless",
    "Ready-made data applications you can open and adapt: CRM, inventory, projects, events and more — no code required.",
    language,
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return list;
    return list.filter(
      (template) =>
        template.name.toLowerCase().includes(needle) ||
        template.description.toLowerCase().includes(needle),
    );
  }, [list, query]);

  return (
    <PublicShell>
      <section className="py-10 text-center">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          Start from a ready-made app
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-gray-500 dark:text-gray-400">
          {list.length > 0 ? `${list.length} templates` : "Templates"} covering the everyday jobs
          people build spreadsheets for. Open one to see exactly what is inside — then make it yours
          in a click.
        </p>
        <input
          className="mx-auto mt-6 block w-full max-w-md rounded-lg border px-4 py-2"
          placeholder="Search templates…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </section>

      {templates.isLoading && (
        <p className="pb-16 text-center text-gray-500 dark:text-gray-400">Loading…</p>
      )}
      {templates.isError && (
        <p className="pb-16 text-center text-red-600">{templates.error.message}</p>
      )}

      <section className="grid gap-4 pb-16 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((template) => (
          <TemplateCard key={template.slug} template={template} />
        ))}
      </section>
      {!templates.isLoading && filtered.length === 0 && (
        <p className="pb-16 text-center text-gray-500 dark:text-gray-400">
          No template matches “{query}”. Every app can also be built from scratch.
        </p>
      )}
    </PublicShell>
  );
}
