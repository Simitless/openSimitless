import { useState } from "react";

/**
 * A copy-paste `<iframe>` snippet for a public share URL (perspective
 * shares' `EntriesArea.tsx` share block, create-links' `CreateLinkControl`).
 * `?embed=1` tells the target page to drop its full-page padding/max-width
 * and any "Powered by Simitless" footer — see `PublicPerspectivePage.tsx` /
 * `CreateLinkPage.tsx`. Framing these two routes specifically is allowed by
 * the deployment's `frame-ancestors` policy (docker/caddy/Caddyfile); every
 * other page stays denied — see docs/OPERATIONS.md §Embedding.
 */
export default function EmbedSnippet({ url, title }: { url: string; title: string }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const embedUrl = `${url}${url.includes("?") ? "&" : "?"}embed=1`;
  const snippet = `<iframe src="${embedUrl}" title="${title}" width="100%" height="600" style="border:0"></iframe>`;

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        className="text-xs hover:underline"
        type="button"
        onClick={() => setOpen((current) => !current)}
      >
        {open ? "hide embed code" : "embed"}
      </button>
      {open && (
        <span className="flex items-center gap-1">
          <code
            className="max-w-72 truncate rounded bg-gray-100 px-2 py-0.5 text-xs"
            data-testid="embed-snippet"
          >
            {snippet}
          </code>
          <button
            className="text-xs hover:underline"
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(snippet);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? "copied ✓" : "copy"}
          </button>
        </span>
      )}
    </span>
  );
}
