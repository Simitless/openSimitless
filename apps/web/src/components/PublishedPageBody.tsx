import { sanitizeForRender } from "@simitless/field-richtext/render";
import { embedSrc, splitPageBody } from "../publishedPage";

/**
 * B27 — a published page's prose and embeds, drawn the same way whichever
 * door a visitor came through.
 *
 * There are two: a share token (`/p/page/:token`) and an app's landing
 * (`/open/:ws/:app`). They differ in who may see the page, which is the
 * server's business; what a visitor is shown once past that is one thing, so
 * it is one component. A second copy is how the two doors start rendering
 * embeds differently, which is the exact place a difference would matter.
 */
export default function PublishedPageBody({
  body,
  embeds,
}: {
  body: string;
  embeds?: Record<string, string>;
}) {
  return (
    <div className="flex flex-col gap-4">
      {/* Index keys are right here: the segments are a positional split of one
          immutable string, with no identity of their own, and the same embed
          may legitimately appear twice. The prose goes in as HTML because it
          is sanitised server-side on save — the same value the editor reads
          back — and sanitised again here, because strangers open this page
          and "every save went through the plugin" was once untrue (the v1
          importer skipped it). The embeds are rendered beside the prose
          rather than concatenated into it. */}
      {splitPageBody(body).map((segment, index) =>
        segment.kind === "html" ? (
          <div
            key={index}
            className="prose max-w-none dark:prose-invert"
            dangerouslySetInnerHTML={{ __html: sanitizeForRender(segment.html) }}
          />
        ) : (
          <PageEmbed key={index} src={embedSrc(embeds, segment)} />
        ),
      )}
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
