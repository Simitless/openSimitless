import {
  defineClientPlugin,
  type FieldInputProps,
  type FieldTypeClientPlugin,
  HelpTip,
} from "@simitless/plugin-sdk/client";
import { useState } from "react";
import { asFileMeta } from "./index";

function formatSize(bytes: number): string {
  if (bytes >= 1_048_576) return `${(bytes / 1_048_576).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

function FileInput({ value, onChange, context, accept }: FieldInputProps & { accept?: string }) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const meta = asFileMeta(value ?? null);

  if (!context?.uploadFile) {
    return <span className="text-sm text-gray-500 dark:text-gray-400">uploads unavailable</span>;
  }
  const upload = context.uploadFile;

  return (
    <span className="flex items-center gap-2 text-sm">
      {meta && (
        <>
          <a
            className="text-blue-600 hover:underline"
            href={meta.url}
            target="_blank"
            rel="noreferrer"
          >
            {meta.name}
          </a>
          <button
            className="text-gray-500 dark:text-gray-400 hover:text-red-600 dark:text-red-400"
            type="button"
            onClick={() => onChange(null)}
          >
            ×
          </button>
        </>
      )}
      <input
        type="file"
        accept={accept}
        className="text-xs"
        disabled={uploading}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          setUploading(true);
          setError(null);
          upload(file)
            .then((uploaded) => onChange(uploaded))
            .catch((uploadError: unknown) =>
              setError(uploadError instanceof Error ? uploadError.message : "upload failed"),
            )
            .finally(() => setUploading(false));
        }}
      />
      {uploading && <span className="text-gray-500 dark:text-gray-400">uploading…</span>}
      {error && <span className="text-red-600 dark:text-red-400">{error}</span>}
    </span>
  );
}

/**
 * B13 preview contract: cells ask the host app to open its full-screen
 * preview overlay via a DOM event — plugins stay free of app imports, and a
 * host without the overlay simply ignores the event (links still work).
 */
function requestPreview(event: React.MouseEvent, meta: unknown): void {
  const custom = new CustomEvent("simitless:preview-file", { detail: meta, cancelable: true });
  if (window.dispatchEvent(custom)) return; // nobody listened: keep the link
  event.preventDefault();
}

function fileCell(kind: string) {
  return function FileCell({
    value,
    config,
  }: {
    value: unknown;
    config?: Record<string, unknown>;
  }) {
    const meta = asFileMeta((value ?? null) as never);
    if (!meta) return <span />;
    // B30 (legacy imgH/imgW): maker-chosen inline preview size, in px.
    const previewHeight =
      typeof config?.previewHeight === "number" && config.previewHeight > 0
        ? Math.min(config.previewHeight, 600)
        : null;
    if (kind === "image")
      return (
        <a
          href={meta.url}
          target="_blank"
          rel="noreferrer"
          onClick={(event) => requestPreview(event, meta)}
        >
          <img
            className={
              previewHeight === null ? "h-10 rounded object-cover" : "rounded object-cover"
            }
            style={previewHeight === null ? undefined : { height: previewHeight }}
            src={meta.thumb?.url ?? meta.url}
            alt={meta.name}
          />
        </a>
      );
    if (kind === "audio")
      // biome-ignore lint/a11y/useMediaCaption: arbitrary user-uploaded file — no captions track exists or could be authored for it here
      return <audio controls preload="none" className="h-8" src={meta.url} />;
    if (kind === "video")
      // B13 P2 poster: the captured frame when one was uploaded, else let the
      // browser fetch just enough metadata to paint the first frame.
      return (
        // biome-ignore lint/a11y/useMediaCaption: arbitrary user-uploaded file — no captions track exists or could be authored for it here
        <video
          controls
          preload={meta.thumb ? "none" : "metadata"}
          poster={meta.thumb?.url}
          className="h-16 rounded"
          src={meta.url}
        />
      );
    return (
      <a
        className="text-blue-600 hover:underline"
        href={meta.url}
        target="_blank"
        rel="noreferrer"
        onClick={(event) => requestPreview(event, meta)}
      >
        {meta.name}{" "}
        <span className="text-gray-500 dark:text-gray-400">({formatSize(meta.size)})</span>
      </a>
    );
  };
}

const ACCEPT: Record<string, string | undefined> = {
  file: undefined,
  image: "image/*",
  audio: "audio/*",
  video: "video/*",
};

// Legacy file stats: count + cumulative size.
function FileStats({ values, total }: { values: unknown[]; total: number }) {
  const files = values
    .map((value) => asFileMeta((value ?? null) as never))
    .filter((meta): meta is NonNullable<typeof meta> => meta !== null);
  const bytes = files.reduce((sum, meta) => sum + (meta.size ?? 0), 0);
  return (
    <p className="text-xs tabular-nums text-gray-600">
      {files.length}/{total} with a file · {formatSize(bytes)} total
    </p>
  );
}

function fileKind(kind: string): FieldTypeClientPlugin {
  return {
    kind,
    Input: (props) => <FileInput {...props} accept={ACCEPT[kind]} />,
    Cell: fileCell(kind),
    Stats: FileStats,
    ...(kind === "image"
      ? {
          ConfigEditor: (({ config, onChange }) => (
            <span className="flex items-center gap-1 text-sm">
              <label className="flex items-center gap-1">
                <span className="text-gray-500">Preview height (px)</span>
                <input
                  className="w-20 rounded border px-2 py-0.5 text-right"
                  type="number"
                  min={16}
                  max={600}
                  placeholder="40"
                  value={typeof config.previewHeight === "number" ? config.previewHeight : ""}
                  onChange={(event) => {
                    const next = {
                      ...config,
                      previewHeight: Number.isFinite(event.target.valueAsNumber)
                        ? event.target.valueAsNumber
                        : undefined,
                    };
                    if (next.previewHeight === undefined) delete next.previewHeight;
                    onChange(next);
                  }}
                />
              </label>
              <HelpTip label="Help about preview height">
                Height of the inline preview in tables and forms, in pixels. Empty = compact
                default.
              </HelpTip>
            </span>
          )) satisfies FieldTypeClientPlugin["ConfigEditor"],
        }
      : {}),
  };
}

export default defineClientPlugin({
  name: "@simitless/field-files",
  fieldTypes: [fileKind("file"), fileKind("image"), fileKind("audio"), fileKind("video")],
});
