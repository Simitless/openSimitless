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
      return <iframe className="h-[80vh] w-full rounded bg-white" src={file.url} title={file.name} />;
    case "audio":
      return <audio controls autoPlay className="w-96 max-w-full" src={file.url} />;
    case "video":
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
  const [file, setFile] = useState<PreviewFile | null>(null);

  useEffect(() => {
    const onRequest = (event: Event) => {
      const custom = event as CustomEvent<PreviewFile>;
      if (!custom.detail || typeof custom.detail.url !== "string") return;
      custom.preventDefault(); // tells the cell we handled it (no navigation)
      setFile(custom.detail);
    };
    window.addEventListener("simitless:preview-file", onRequest);
    return () => window.removeEventListener("simitless:preview-file", onRequest);
  }, []);

  useEffect(() => {
    if (!file) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFile(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [file]);

  if (!file) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/80 p-4"
      onClick={() => setFile(null)}
      role="dialog"
      aria-modal="true"
    >
      <div className="mb-2 flex items-center justify-between text-sm text-white">
        <span className="truncate">
          {file.name} <span className="text-white/60">{formatSize(file.size)}</span>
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
          <button className="text-lg leading-none" type="button" aria-label="Close preview">
            ×
          </button>
        </span>
      </div>
      <div
        className="flex min-h-0 flex-1 items-center justify-center"
        onClick={(event) => event.stopPropagation()}
      >
        <PreviewBody file={file} />
      </div>
    </div>
  );
}
