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
 * A URL one of our storage drivers produced.
 *
 * **Both** shapes, which is a fix rather than a nicety: the local driver
 * writes `/files/<key>` and the S3 driver writes
 * `/api/workspaces/<id>/files/<key>` (its presign-redirect route, so stored
 * links never expire). This check only accepted the first, so **saving a file
 * field on an S3 deployment failed validation** — "invalid file url" on a URL
 * the platform had itself just minted.
 *
 * It survived because the S3 driver had no test coverage at all: every file
 * spec ran on local disk. `tests/e2e/specs/direct-upload.spec.ts` runs against
 * a real S3-shaped store and is what surfaced it.
 *
 * Written out here rather than imported from the server because a plugin
 * cannot import server internals — that is the boundary doing its job — so
 * the shapes are duplicated deliberately, and named so a change to either
 * driver's URL is a grep away.
 */
const STORED_URL = /^\/files\/|^\/api\/workspaces\/[^/]+\/files\//;

/**
 * File attachments (legacy file/image/audio/video over Slingshot/S3).
 * Values store metadata {url, name, size, mime}; bytes live in the
 * storage backend (local disk or S3, chosen by `S3_BUCKET`).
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
      if (!STORED_URL.test(value.url) && !/^https?:\/\//.test(value.url))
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
