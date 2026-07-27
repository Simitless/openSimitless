/** B13: which inline preview a file gets (legacy filePreview.js switch). */

export type PreviewKind = "image" | "pdf" | "audio" | "video" | "office" | "other";

/** Extensions the Microsoft Office Online embed viewer can render. */
const OFFICE_EXTENSIONS = new Set([
  "doc",
  "docx",
  "xls",
  "xlsx",
  "ppt",
  "pptx",
  "odt",
  "ods",
  "odp",
]);

export function previewKindOf(file: { name: string; mime?: string }): PreviewKind {
  const mime = file.mime ?? "";
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("audio/")) return "audio";
  if (mime.startsWith("video/")) return "video";
  if (mime === "application/pdf") return "pdf";
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (extension === "pdf") return "pdf";
  if (OFFICE_EXTENSIONS.has(extension)) return "office";
  if (["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg"].includes(extension)) return "image";
  if (["mp3", "ogg", "wav", "m4a", "flac"].includes(extension)) return "audio";
  if (["mp4", "webm", "mov", "mpeg"].includes(extension)) return "video";
  return "other";
}
