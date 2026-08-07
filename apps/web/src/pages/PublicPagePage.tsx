import { useQuery } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { api } from "../api";
import { useI18n } from "../i18n";
import { embedSrc, splitPageBody } from "../publishedPage";
import { usePageMeta } from "../seo";

/**
 * B27 — a published notebook page, as a stranger sees it.
 *
 * M60 P2 built the server half of this — the share token, the public route,
 * and the rule that an embed is only ever drawn from something the workspace
 * published in its own right — and stopped there. There was no way to mint a
 * share and nothing to open one with, so the whole thing was unreachable.
 * This is the reader; `PagePage` gained the publish control.
 *
 * The body is inserted as HTML because it is sanitised server-side on save
 * (the same value the editor reads back). Embeds are *not* part of that HTML:
 * they are drawn as iframes onto the embedded thing's own public share, so a
 * page embed and an iframe a maker pastes into their own site are the same
 * mechanism, with the same boundary.
 */
export default function PublicPagePage() {
  const { token } = useParams({ from: "/p/page/$token" });
  const { language } = useI18n();
  const page = useQuery({
    queryKey: ["public-page", token],
    queryFn: () => api.publicPage(token),
    retry: false,
  });
  usePageMeta(
    page.data ? `${page.data.title || "Page"} — Simitless` : null,
    "A page shared from a Simitless application.",
    language,
  );

  if (page.isLoading) return <p className="p-8 text-gray-400">Loading…</p>;
  if (page.isError || !page.data)
    return <p className="p-8 text-red-600">{page.error?.message ?? "Page not found."}</p>;

  const { title, body, embeds } = page.data;

  return (
    <div className="mx-auto max-w-3xl px-6 py-10 font-sans" data-testid="public-page">
      <h1 className="mb-6 font-bold text-3xl">{title}</h1>
      <div className="flex flex-col gap-4">
        {/* Index keys are right here: the segments are a positional split of
            one immutable string, with no identity of their own, and the same
            embed may legitimately appear twice. The prose goes in as HTML
            because it is sanitised server-side on save — the same value the
            editor reads back — and the embeds are rendered beside it rather
            than concatenated into it. */}
        {splitPageBody(body).map((segment, index) =>
          segment.kind === "html" ? (
            <div
              key={index}
              className="prose max-w-none dark:prose-invert"
              dangerouslySetInnerHTML={{ __html: segment.html }}
            />
          ) : (
            <PageEmbed key={index} src={embedSrc(embeds, segment)} />
          ),
        )}
      </div>
      <p className="mt-10 text-gray-300 text-xs">Powered by Simitless</p>
    </div>
  );
}

/**
 * One embedded view.
 *
 * A missing src is silence, not an error message: the page's author may have
 * unpublished the view since writing the page, and telling a visitor that
 * something they cannot see exists is worse than showing them the prose
 * around it.
 */
function PageEmbed({ src }: { src: string | null }) {
  if (!src) return null;
  return (
    <iframe
      className="min-h-80 w-full rounded-lg border"
      src={src}
      title="Embedded view"
      loading="lazy"
      // The embed is same-origin by construction, but it renders content the
      // page's author chose rather than this page's own — keep it unable to
      // navigate the top window.
      sandbox="allow-same-origin allow-scripts allow-popups"
      data-testid="page-embed"
    />
  );
}
