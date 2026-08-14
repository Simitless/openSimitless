import { useQuery } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { api } from "../api";
import PublicNotice from "../components/PublicNotice";
import PublishedPageBody from "../components/PublishedPageBody";
import { useI18n } from "../i18n";
import { usePageMeta } from "../seo";

/**
 * B27 — a published notebook page, as a stranger sees it.
 *
 * M60 P2 built the server half of this — the share token, the public route,
 * and the rule that an embed is only ever drawn from something the workspace
 * published in its own right — and stopped there. There was no way to mint a
 * share and nothing to open one with, so the whole thing was unreachable.
 * This is the reader; `PagePage` gained the publish control.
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
    return (
      <PublicNotice>
        This page is not available. The link may have been unpublished, or the address may be
        incomplete.
      </PublicNotice>
    );

  const { title, body, embeds } = page.data;

  return (
    <div className="mx-auto max-w-3xl px-6 py-10 font-sans" data-testid="public-page">
      <h1 className="mb-6 font-bold text-3xl">{title}</h1>
      <PublishedPageBody body={body} embeds={embeds} />
      <p className="mt-10 text-gray-300 text-xs">Powered by Simitless</p>
    </div>
  );
}
