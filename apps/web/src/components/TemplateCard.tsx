import { Link } from "@tanstack/react-router";
import type { TemplateSummary } from "../api";

/**
 * One template in the public catalogue: branded icon (with an emoji
 * fallback), name, blurb and size. Links to the template's demo page.
 */
export default function TemplateCard({ template }: { template: TemplateSummary }) {
  return (
    <Link
      to="/templates/$slug"
      params={{ slug: template.slug }}
      className="flex flex-col rounded-xl border p-4 transition hover:border-blue-400 hover:bg-blue-50/40 dark:hover:bg-blue-950/20"
    >
      <span className="flex items-center gap-3">
        {template.image ? (
          <img
            src={`/api/templates/${template.slug}/icon`}
            alt=""
            loading="lazy"
            className="size-10 shrink-0 rounded-lg object-cover"
            onError={(event) => {
              // Fall back to the emoji if the image fails to load.
              const img = event.currentTarget;
              const emoji = img.nextElementSibling as HTMLElement | null;
              img.style.display = "none";
              if (emoji) emoji.style.display = "inline";
            }}
          />
        ) : null}
        <span className="text-2xl" style={template.image ? { display: "none" } : undefined}>
          {template.icon}
        </span>
        <span className="min-w-0 font-medium">{template.name}</span>
      </span>
      <span className="mt-2 line-clamp-2 text-sm text-gray-500 dark:text-gray-400">
        {template.description}
      </span>
      <span className="mt-2 text-xs text-gray-500 dark:text-gray-400">
        {template.tables} table{template.tables > 1 ? "s" : ""} · {template.fields} fields
      </span>
    </Link>
  );
}
