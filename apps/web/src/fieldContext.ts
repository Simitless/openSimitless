import type { FieldCellContext, FieldInputContext } from "@simitless/plugin-sdk/client";
import { api } from "./api";

/** Host-app services handed to field Input components. */
export function buildInputContext(workspaceId: string, appId: string): FieldInputContext {
  return {
    workspaceId,
    appId,
    uploadFile: (file) => api.uploadFile(workspaceId, file),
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
