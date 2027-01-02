import { useMutation, useQuery } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import { api, type Application, type TemplateSummary } from "../api";

/**
 * M21 — browse the open starter-app catalogue and create an app from a
 * template. Picking one fetches its `.simitless.json` definition and runs it
 * through the normal application import (ids remapped).
 */
export default function TemplateGallery({
  workspaceId,
  onCreated,
}: {
  workspaceId: string;
  onCreated: (application: Application) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  // On: an empty app shows nobody what it is for. Off is for the day it is for real.
  const [examples, setExamples] = useState(true);

  const templates = useQuery({
    queryKey: ["templates"],
    queryFn: api.templates,
    enabled: open,
  });

  const create = useMutation({
    mutationFn: async (slug: string) => {
      const definition = await api.templateDefinition(slug);
      return api.importApplication(
        workspaceId,
        examples ? definition : { ...(definition as object), entries: undefined },
      );
    },
    onSuccess: (application) => onCreated(application),
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = templates.data ?? [];
    if (!q) return list;
    return list.filter(
      (t) => t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q),
    );
  }, [templates.data, query]);
  // The search input swaps in and out of this SAME persistent component
  // (via the `open` return-early below) rather than mounting a fresh
  // component instance, so a mount-only autofocus hook would only ever fire
  // once, at TemplateGallery's own mount — before the input even exists. A
  // callback ref sidesteps that: it fires whenever its DOM node is actually
  // attached, which for a conditionally-rendered element is every time it
  // (re)appears.
  const focusOnAttach = useCallback((el: HTMLInputElement | null) => {
    el?.focus();
  }, []);

  if (!open) {
    return (
      <button
        className="mt-3 w-full rounded-lg border border-dashed py-2 text-sm text-gray-600 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-800"
        type="button"
        onClick={() => setOpen(true)}
      >
        ✨ Start from a template
      </button>
    );
  }

  return (
    <div className="mt-3 rounded-lg border p-3">
      <div className="mb-2 flex items-center gap-2">
        <input
          ref={focusOnAttach}
          className="flex-1 rounded-lg border px-3 py-1.5 text-sm"
          placeholder="Search templates…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <button
          className="text-sm text-gray-500 hover:underline"
          type="button"
          onClick={() => setOpen(false)}
        >
          Close
        </button>
      </div>

      {filtered.some((template) => template.records) && (
        <label className="mb-2 flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
          <input
            type="checkbox"
            checked={examples}
            onChange={(event) => setExamples(event.target.checked)}
          />
          Include example records, where a template has them
        </label>
      )}

      {create.isError && <p className="mb-2 text-sm text-red-600">{create.error.message}</p>}
      {templates.isLoading && (
        <p className="text-sm text-gray-500 dark:text-gray-400">Loading templates…</p>
      )}

      <div className="grid max-h-96 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
        {filtered.map((template: TemplateSummary) => (
          <button
            key={template.slug}
            className="flex flex-col rounded-lg border p-3 text-left hover:border-blue-400 hover:bg-blue-50 disabled:opacity-50 dark:hover:bg-blue-950/30"
            type="button"
            disabled={create.isPending}
            onClick={() => create.mutate(template.slug)}
            title={template.description}
          >
            <span className="flex items-center gap-2 font-medium">
              {template.image ? (
                <img
                  src={`/api/templates/${template.slug}/icon`}
                  alt=""
                  className="size-8 shrink-0 rounded object-cover"
                  onError={(event) => {
                    // Fall back to the emoji if the image fails to load.
                    const img = event.currentTarget;
                    const emoji = img.nextElementSibling as HTMLElement | null;
                    img.style.display = "none";
                    if (emoji) emoji.style.display = "inline";
                  }}
                />
              ) : null}
              <span className="text-lg" style={template.image ? { display: "none" } : undefined}>
                {template.icon}
              </span>
              {template.name}
            </span>
            <span className="mt-1 line-clamp-2 text-xs text-gray-500 dark:text-gray-400">
              {template.description}
            </span>
            <span className="mt-1 text-[0.6875rem] text-gray-500 dark:text-gray-400">
              {template.tables} table{template.tables > 1 ? "s" : ""} · {template.fields} fields
              {template.records ? ` · ${template.records} example records` : ""}
            </span>
          </button>
        ))}
      </div>
      {create.isPending && (
        <p className="mt-2 text-sm text-gray-500">Creating your app from the template…</p>
      )}
    </div>
  );
}
