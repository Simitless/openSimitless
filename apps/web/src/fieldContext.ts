import type {
  FieldCellContext,
  FieldInputContext,
  UploadedFile,
} from "@simitless/plugin-sdk/client";
import { api } from "./api";
import { prepareImage, videoPosterFile } from "./imageTools";

/**
 * B13 image pipeline: oversized images are downscaled client-side before
 * upload and get a thumbnail uploaded alongside (legacy uploadZone). Runs
 * for every field input that uploads through the context, so no plugin
 * needs to know about it. Non-images (and gif/svg) upload untouched.
 */
async function uploadWithThumbnail(workspaceId: string, file: File): Promise<UploadedFile> {
  // B13 P2: videos get a captured poster frame as their thumb, so lists and
  // cells can show a real image without fetching video bytes.
  if (file.type.startsWith("video/")) {
    const main = await api.uploadFile(workspaceId, file);
    try {
      const poster = await videoPosterFile(file);
      if (!poster) return main;
      const thumb = await api.uploadFile(workspaceId, poster);
      return { ...main, thumb: { url: thumb.url } };
    } catch {
      return main; // a missing poster must never fail the upload
    }
  }
  const prepared = await prepareImage(file);
  const main = await api.uploadFile(workspaceId, prepared.main);
  if (!prepared.thumbnail) return main;
  try {
    const thumb = await api.uploadFile(workspaceId, prepared.thumbnail);
    return {
      ...main,
      width: prepared.width,
      height: prepared.height,
      thumb: { url: thumb.url, width: prepared.thumbWidth, height: prepared.thumbHeight },
    };
  } catch {
    // A failed thumbnail must never fail the upload itself.
    return main;
  }
}

/** Host-app services handed to field Input components. */
export function buildInputContext(workspaceId: string, appId: string): FieldInputContext {
  return {
    workspaceId,
    appId,
    uploadFile: (file) => uploadWithThumbnail(workspaceId, file),
    searchEntries: (targetTypeId, query) =>
      api.entriesLookup(workspaceId, appId, targetTypeId, query),
    listMembers: async () =>
      (await api.members(workspaceId)).map((member) => ({
        id: member.userId,
        label: member.name || member.email,
      })),
    geocode: (query) => api.geocode(query),
  };
}

/** Label resolvers handed to field Cell components. */
export function buildCellContext(
  refs: Record<string, string> | undefined,
  users: Record<string, string> | undefined,
): FieldCellContext {
  return {
    resolveRef: (id) => refs?.[id],
    resolveUser: (id) => users?.[id],
  };
}
