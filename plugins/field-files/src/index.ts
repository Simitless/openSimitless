import { defineFieldType, definePlugin, invalid, valid } from "@simitless/plugin-sdk";
import { z } from "zod";

/**
 * What an attachment cell holds. The schema is the *shape* — a url and a name —
 * and everything else is filled in rather than demanded, which is what the
 * hand-written reader did: a file whose recorded size went missing still has a
 * url to download and a name to show.
 *
 * The url and mime *rules* stay in `validate` for the reason
 * DESIGN-FIELD-TYPES.md's header gives: `asFileMeta` is what the client renders
 * attachments through, so a file whose mime drifted from its field's kind must
 * still appear in the cell rather than vanish from it.
 */
const thumbSchema = z
  .object({
    url: z.string(),
    width: z.number().catch(0),
    height: z.number().catch(0),
  })
  .optional()
  .catch(undefined);

const fileMetaSchema = z.object(
  {
    url: z.string({ error: "must be a string" }),
    name: z.string({ error: "must be a string" }),
    size: z.number().catch(0),
    mime: z.string().catch(""),
    /** B13: small thumbnail beside images, or a poster frame for videos. */
    thumb: thumbSchema,
  },
  { error: "expected an uploaded file" },
);

export type FileMeta = z.infer<typeof fileMetaSchema>;

export function asFileMeta(value: unknown): FileMeta | null {
  const parsed = fileMetaSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/**
 * File attachments (legacy file/image/audio/video over Slingshot/S3).
 * Values store metadata {url, name, size, mime}; bytes live in the
 * storage backend (local disk driver in apps/server; S3 later).
 */
function fileKind(kind: string, name: string, mimePrefix?: string) {
  return defineFieldType({
    kind,
    name,
    operators: ["empty", "notEmpty", "contains"],
    // B30 (legacy opts.imgH/imgW pair): how large the inline preview renders.
    // One height in px — width follows the aspect ratio. Display-only.
    config: z.object({ previewHeight: z.number().optional().catch(undefined) }),
    value: fileMetaSchema,
    validate(value) {
      if (!value.url.startsWith("/files/") && !/^https?:\/\//.test(value.url))
        return invalid("invalid file url");
      if (mimePrefix && value.mime && !value.mime.startsWith(mimePrefix))
        return invalid(`expected a ${mimePrefix}* file`);
      return valid;
    },
    toText(value) {
      return value.name;
    },
  });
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
