import { useEffect, useState } from "react";
import { previewKindOf } from "../previewKind";

/**
 * B13 full-screen file preview (legacy components/client/filePreview.js):
 * images, PDFs (inline iframe), audio/video players, Office documents via
 * the Office Online embed viewer, and a download card for everything else.
 * Opened by any file cell through the `simitless:preview-file` DOM event —
 * plugins depend on the event name only, never on this component.
 */

export interface PreviewFile {
  url: string;
  name: string;
  size?: number;
  mime?: string;
  thumb?: { url: string };
}

/**
 * B13 P2 — the event detail may carry a whole set (`gallery` + `index`):
 * the overlay then navigates it with ‹ › and arrow keys (legacy keyboard
 * nav). A bare single-file detail behaves exactly as before.
 */
export function normalizePreviewDetail(detail: unknown): {
  files: PreviewFile[];
  index: number;
} | null {
  const single = detail as (PreviewFile & { gallery?: unknown; index?: unknown }) | null;
  if (!single || typeof single.url !== "string") return null;
  if (Array.isArray(single.gallery) && single.gallery.length > 0) {
    const files = (single.gallery as PreviewFile[]).filter((file) => typeof file?.url === "string");
    const index = typeof single.index === "number" ? single.index : 0;
    if (files.length > 0) return { files, index: Math.min(Math.max(index, 0), files.length - 1) };
  }
  const { gallery: _gallery, index: _index, ...file } = single;
  return { files: [file], index: 0 };
}

function formatSize(bytes: number | undefined): string {
  if (!bytes) return "";
  if (bytes >= 1_048_576) return `${(bytes / 1_048_576).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

function PreviewBody({ file }: { file: PreviewFile }) {
  const kind = previewKindOf(file);
  switch (kind) {
    case "image":
      return (
        <img
          className="max-h-[80vh] max-w-full rounded object-contain"
          src={file.url}
          alt={file.name}
        />
      );
    case "pdf":
      return (
        <iframe className="h-[80vh] w-full rounded bg-white" src={file.url} title={file.name} />
      );
    case "audio":
      // biome-ignore lint/a11y/useMediaCaption: arbitrary user-uploaded file — no captions track exists or could be authored for it here
      return <audio controls autoPlay className="w-96 max-w-full" src={file.url} />;
    case "video":
      // biome-ignore lint/a11y/useMediaCaption: arbitrary user-uploaded file — no captions track exists or could be authored for it here
      return <video controls autoPlay className="max-h-[80vh] max-w-full rounded" src={file.url} />;
    case "office": {
      // The Office viewer fetches the document itself, so this only renders
      // when the file URL is reachable from the internet (legacy had the
      // same constraint) — self-hosted intranets fall back to download.
      const absolute = new URL(file.url, window.location.origin).toString();
      return (
        <iframe
          className="h-[80vh] w-full rounded bg-white"
          src={`https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(absolute)}`}
          title={file.name}
        />
      );
    }
    default:
      return (
        <div className="rounded-lg bg-white p-8 text-center">
          <p className="mb-1 text-4xl">📄</p>
          <p className="text-sm text-gray-600">No inline preview for this file type.</p>
        </div>
      );
  }
}

/** Mounted once in the app shell; listens for preview requests. */
export default function FilePreviewHost() {
  const [session, setSession] = useState<{ files: PreviewFile[]; index: number } | null>(null);

  useEffect(() => {
    const onRequest = (event: Event) => {
      const normalized = normalizePreviewDetail((event as CustomEvent).detail);
      if (!normalized) return;
      event.preventDefault(); // tells the cell we handled it (no navigation)
      setSession(normalized);
    };
    window.addEventListener("simitless:preview-file", onRequest);
    return () => window.removeEventListener("simitless:preview-file", onRequest);
  }, []);

  const step = (delta: number) =>
    setSession((current) => {
      if (!current || current.files.length < 2) return current;
      const count = current.files.length;
      return { ...current, index: (current.index + delta + count) % count };
    });

  // `step` updates through the functional form of setSession, so it reads no
  // stale state and need not re-register the listener on every render.
  // biome-ignore lint/correctness/useExhaustiveDependencies: step cannot go stale, see above
  useEffect(() => {
    if (!session) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSession(null);
      if (event.key === "ArrowRight") step(1);
      if (event.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [session]);

  const file = session?.files[session.index];
  const many = (session?.files.length ?? 0) > 1;
  const setFile = (next: null) => setSession(next);
  if (!session || !file) return null;
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: backdrop click-to-close is a mouse-only convenience; Escape (below) and the Close button already close it for keyboard/AT users. role="dialog" below already exempts this from noStaticElementInteractions.
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/80 p-4"
      onClick={() => setFile(null)}
      role="dialog"
      aria-modal="true"
    >
      <div className="mb-2 flex items-center justify-between text-sm text-white">
        <span className="truncate">
          {file.name} <span className="text-white/60">{formatSize(file.size)}</span>
          {many && (
            <span className="ml-2 tabular-nums text-white/60">
              {session.index + 1}/{session.files.length}
            </span>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-4">
          <a
            className="hover:underline"
            href={file.url}
            target="_blank"
            rel="noreferrer"
            onClick={(event) => event.stopPropagation()}
          >
            open ↗
          </a>
          <a
            className="hover:underline"
            href={file.url}
            download={file.name}
            onClick={(event) => event.stopPropagation()}
          >
            download ↓
          </a>
          <button
            className="text-lg leading-none"
            type="button"
            aria-label="Close preview"
            onClick={() => setFile(null)}
          >
            ×
          </button>
        </span>
      </div>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: only stops the backdrop's click-to-close from firing when clicking the media itself; not a control of its own */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: see above */}
      <div
        className="flex min-h-0 flex-1 items-center justify-center gap-3"
        onClick={(event) => event.stopPropagation()}
      >
        {many && (
          <button
            className="rounded-full bg-white/10 px-3 py-2 text-2xl text-white hover:bg-white/20"
            type="button"
            aria-label="Previous file"
            onClick={() => step(-1)}
          >
            ‹
          </button>
        )}
        <PreviewBody key={file.url} file={file} />
        {many && (
          <button
            className="rounded-full bg-white/10 px-3 py-2 text-2xl text-white hover:bg-white/20"
            type="button"
            aria-label="Next file"
            onClick={() => step(1)}
          >
            ›
          </button>
        )}
      </div>
    </div>
  );
}
