import type {
  FieldCellContext,
  FieldInputContext,
  UploadedFile,
  ViewTable,
} from "@simitless/plugin-sdk/client";
import { api, type TypeNode } from "./api";
import { prepareImage, videoPosterFile } from "./imageTools";

/**
 * B13 image pipeline: oversized images are downscaled client-side before
 * upload and get a thumbnail uploaded alongside (legacy uploadZone). Runs
 * for every field input that uploads through the context, so no plugin
 * needs to know about it. Non-images (and gif/svg) upload untouched.
 */
async function uploadWithThumbnail(
  workspaceId: string,
  file: File,
  scope?: { appId?: string; typeId?: string },
): Promise<UploadedFile> {
  // B13 P2: videos get a captured poster frame as their thumb, so lists and
  // cells can show a real image without fetching video bytes.
  if (file.type.startsWith("video/")) {
    const main = await api.uploadFile(workspaceId, file, scope);
    try {
      const poster = await videoPosterFile(file);
      if (!poster) return main;
      // The thumb goes beside its file, not in the workspace root: two objects
      // for one value, and a per-table prefix that missed half of them would
      // be no use for accounting or for an export.
      const thumb = await api.uploadFile(workspaceId, poster, scope);
      return { ...main, thumb: { url: thumb.url } };
    } catch {
      return main; // a missing poster must never fail the upload
    }
  }
  const prepared = await prepareImage(file);
  const main = await api.uploadFile(workspaceId, prepared.main, scope);
  if (!prepared.thumbnail) return main;
  try {
    const thumb = await api.uploadFile(workspaceId, prepared.thumbnail, scope);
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

/** The app's tables with their fields, as a plugin is given them. */
export function tablesOf(nodes: TypeNode[]): ViewTable[] {
  return nodes
    .filter((node) => node.kind === "object")
    .map((node) => ({
      id: node.id,
      name: node.name,
      fields: nodes.filter((field) => field.parentId === node.id && field.kind !== "object"),
    }));
}

/**
 * Host-app services handed to field Input components.
 *
 * `typeId` is the table whose record is being edited, and it is optional
 * because not every form has one — a wizard step before its table is chosen,
 * a preview. Where it is known it should be passed: it is what puts an upload
 * under its own table's prefix rather than loose in the app's.
 */
export function buildInputContext(
  workspaceId: string,
  appId: string,
  typeId?: string,
  refs?: Record<string, string>,
): FieldInputContext {
  return {
    resolveRef: (id) => refs?.[id],
    workspaceId,
    appId,
    uploadFile: (file) => uploadWithThumbnail(workspaceId, file, { appId, typeId }),
    searchEntries: (targetTypeId, query) =>
      api.entriesLookup(workspaceId, appId, targetTypeId, query),
    listMembers: async () =>
      (await api.members(workspaceId)).map((member) => ({
        id: member.userId,
        label: member.name || member.email,
      })),
    geocode: (query) => api.geocode(query),
    listTables: async () => tablesOf(await api.types(workspaceId, appId)),
    aggregate: (tableId, params) =>
      api.aggregateEntries(workspaceId, appId, tableId, params.groupBy, params.measures),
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
