/**
 * Client-side image pipeline (B13), ported from the legacy platform's
 * `tools/uploadZone/lib/fileTools.js` (canvas resize) and
 * `client/uploadFile.js` (main + thumbnail upload): oversized images are
 * downscaled before upload, and every image gets a small thumbnail so lists
 * and galleries don't pull megabytes per row.
 */

/** Legacy defaults: main image capped at 2500×1600 @ 0.75 quality. */
export const MAX_IMAGE_WIDTH = 2500;
export const MAX_IMAGE_HEIGHT = 1600;
export const IMAGE_QUALITY = 0.75;
/** Thumbnail box (legacy tn). */
export const THUMB_SIZE = 320;

/** Formats where canvas re-encoding destroys the content — never resized. */
const KEEP_ORIGINAL = new Set(["image/gif", "image/svg+xml"]);

/** Fit (width, height) inside (maxWidth, maxHeight), preserving ratio. */
export function fitWithin(
  width: number,
  height: number,
  maxWidth: number,
  maxHeight: number,
): { width: number; height: number } {
  if (width <= maxWidth && height <= maxHeight) return { width, height };
  const scale = Math.min(maxWidth / width, maxHeight / height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function isResizableImage(file: File): boolean {
  return file.type.startsWith("image/") && !KEEP_ORIGINAL.has(file.type);
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("could not read the image"));
    };
    image.src = url;
  });
}

function drawToBlob(
  image: HTMLImageElement,
  width: number,
  height: number,
  type: string,
  quality: number,
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.reject(new Error("canvas unavailable"));
  ctx.drawImage(image, 0, 0, width, height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("image encoding failed"))),
      type,
      quality,
    );
  });
}

/**
 * B13 P2 — a poster frame for a video (legacy generated poster thumbs):
 * loads the file locally, seeks a moment in, captures one frame into a
 * THUMB_SIZE-bounded JPEG. Returns null when the browser can't decode the
 * codec — a missing poster must never fail the upload.
 */
export async function videoPosterFile(file: File): Promise<File | null> {
  if (!file.type.startsWith("video/")) return null;
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement("video");
    video.muted = true;
    video.preload = "auto";
    video.src = url;
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve();
      video.onerror = () => reject(new Error("video not decodable"));
    });
    // A frame slightly in — first frames are often black.
    video.currentTime = Math.min(0.5, (video.duration || 1) / 2);
    await new Promise<void>((resolve) => {
      video.onseeked = () => resolve();
      setTimeout(resolve, 2000); // some containers never fire seeked
    });
    const box = fitWithin(video.videoWidth, video.videoHeight, THUMB_SIZE, THUMB_SIZE);
    if (box.width === 0 || box.height === 0) return null;
    const canvas = document.createElement("canvas");
    canvas.width = box.width;
    canvas.height = box.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, box.width, box.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", IMAGE_QUALITY),
    );
    if (!blob) return null;
    const stem = file.name.replace(/\.[^.]+$/, "");
    return new File([blob], `${stem}.poster.jpg`, { type: "image/jpeg" });
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export interface PreparedImage {
  /** The (possibly downscaled) file to upload as the main image. */
  main: File;
  /** Small thumbnail file, or null when one isn't worth making. */
  thumbnail: File | null;
  width: number;
  height: number;
  thumbWidth: number;
  thumbHeight: number;
}

/** Avatar edge length (B22): small enough to store inline in `users.image`. */
export const AVATAR_SIZE = 128;

/**
 * Centre-crop to a square and downscale to AVATAR_SIZE, returned as a JPEG
 * data URI (a few KB) — stored directly in the user row, so avatars need no
 * storage driver or signed URLs and travel with every members payload.
 */
export async function imageToAvatarDataUri(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("choose an image file");
  const image = await loadImage(file);
  const side = Math.min(image.naturalWidth, image.naturalHeight);
  if (side === 0) throw new Error("could not read the image");
  const canvas = document.createElement("canvas");
  canvas.width = AVATAR_SIZE;
  canvas.height = AVATAR_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas unavailable");
  ctx.drawImage(
    image,
    (image.naturalWidth - side) / 2,
    (image.naturalHeight - side) / 2,
    side,
    side,
    0,
    0,
    AVATAR_SIZE,
    AVATAR_SIZE,
  );
  return canvas.toDataURL("image/jpeg", 0.85);
}

/**
 * Downscale an oversized image and produce its thumbnail. Non-image (or
 * gif/svg) inputs come back untouched with no thumbnail. Any pipeline
 * failure falls back to the original file — an upload must never be lost
 * to a resize bug (the legacy code had the same posture).
 */
export async function prepareImage(file: File): Promise<PreparedImage> {
  const untouched: PreparedImage = {
    main: file,
    thumbnail: null,
    width: 0,
    height: 0,
    thumbWidth: 0,
    thumbHeight: 0,
  };
  if (!isResizableImage(file)) return untouched;
  try {
    const image = await loadImage(file);
    const full = { width: image.naturalWidth, height: image.naturalHeight };
    if (full.width === 0 || full.height === 0) return untouched;

    const target = fitWithin(full.width, full.height, MAX_IMAGE_WIDTH, MAX_IMAGE_HEIGHT);
    let main = file;
    if (target.width !== full.width || target.height !== full.height) {
      const blob = await drawToBlob(image, target.width, target.height, file.type, IMAGE_QUALITY);
      // Keep the original if "compression" somehow grew the file.
      if (blob.size < file.size) main = new File([blob], file.name, { type: file.type });
    }

    // Thumbnails only pay off when meaningfully smaller than the image.
    let thumbnail: File | null = null;
    const thumbBox = fitWithin(full.width, full.height, THUMB_SIZE, THUMB_SIZE);
    if (thumbBox.width < target.width || thumbBox.height < target.height) {
      const blob = await drawToBlob(
        image,
        thumbBox.width,
        thumbBox.height,
        "image/jpeg",
        IMAGE_QUALITY,
      );
      const stem = file.name.replace(/\.[^.]+$/, "");
      thumbnail = new File([blob], `${stem}.thumb.jpg`, { type: "image/jpeg" });
    }
    return {
      main,
      thumbnail,
      width: target.width,
      height: target.height,
      thumbWidth: thumbBox.width,
      thumbHeight: thumbBox.height,
    };
  } catch {
    return untouched;
  }
}
