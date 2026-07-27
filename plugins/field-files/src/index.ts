import {
  definePlugin,
  invalid,
  valid,
  type FieldTypePlugin,
  type FieldValue,
} from "@simitless/plugin-sdk";

export interface FileMeta {
  url: string;
  name: string;
  size: number;
  mime: string;
  /** B13: small thumbnail beside images, or a poster frame for videos. */
  thumb?: { url: string; width: number; height: number };
}

export function asFileMeta(value: FieldValue): FileMeta | null {
  if (typeof value !== "object" || value === null) return null;
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.url !== "string" || typeof candidate.name !== "string") return null;
  const thumb = candidate.thumb as Record<string, unknown> | undefined;
  return {
    url: candidate.url,
    name: candidate.name,
    size: typeof candidate.size === "number" ? candidate.size : 0,
    mime: typeof candidate.mime === "string" ? candidate.mime : "",
    ...(thumb && typeof thumb.url === "string"
      ? {
          thumb: {
            url: thumb.url,
            width: typeof thumb.width === "number" ? thumb.width : 0,
            height: typeof thumb.height === "number" ? thumb.height : 0,
          },
        }
      : {}),
  };
}

/**
 * File attachments (legacy file/image/audio/video over Slingshot/S3).
 * Values store metadata {url, name, size, mime}; bytes live in the
 * storage backend (local disk driver in apps/server; S3 later).
 */
function fileKind(kind: string, name: string, mimePrefix?: string): FieldTypePlugin {
  return {
    kind,
    name,
    operators: ["empty", "notEmpty", "contains"],
    validate(value: FieldValue) {
      const meta = asFileMeta(value);
      if (!meta) return invalid("expected an uploaded file");
      if (!meta.url.startsWith("/files/") && !/^https?:\/\//.test(meta.url))
        return invalid("invalid file url");
      if (mimePrefix && meta.mime && !meta.mime.startsWith(mimePrefix))
        return invalid(`expected a ${mimePrefix}* file`);
      return valid;
    },
    toText(value) {
      return asFileMeta(value)?.name ?? "";
    },
  };
}

export default definePlugin({
  name: "@simitless/field-files",
  version: "0.1.0",
  fieldTypes: [
    fileKind("file", "File"),
    fileKind("image", "Image", "image/"),
    fileKind("audio", "Audio", "audio/"),
    fileKind("video", "Video", "video/"),
  ],
});
