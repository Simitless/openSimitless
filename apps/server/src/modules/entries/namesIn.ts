import type { DataDb } from "../../db/routing";
import { labelUsers } from "../authorNames";
import { collectRefIds, fullPathTypeIds, RELATION_KINDS, USER_KINDS } from "./display";
import { labelEntries } from "./labelEntries";
import type { Reader } from "./read";
import type { FieldRow } from "./validate";

/** As many links as `collectRefIds` names in one go. */
const NAMED_AT_ONCE = 500;

/**
 * What the links and the people in some records are called, for the views that
 * ask for records of their own: a cell only knows the names the host's page of
 * records came with.
 */
export async function namesIn(
  scope: { db: DataDb; workspaceId: string; reader: Reader },
  fields: FieldRow[],
  rows: { data: Record<string, unknown> }[],
) {
  const names = { refs: {} as Record<string, string>, users: {} as Record<string, string> };
  const naming = fields.filter(
    (field) => RELATION_KINDS.has(field.kind) || USER_KINDS.has(field.kind),
  );
  if (naming.length === 0) return names;
  // In parts, because one call names so many and leaves the rest as ids.
  const size = Math.max(1, Math.floor(NAMED_AT_ONCE / naming.length));
  for (let at = 0; at < rows.length; at += size) {
    const { entryIdsByType, userIds } = collectRefIds(naming, rows.slice(at, at + size));
    const [refs, users] = await Promise.all([
      labelEntries(
        scope.db,
        scope.workspaceId,
        entryIdsByType,
        scope.reader.role,
        scope.reader.userId,
        fullPathTypeIds(naming),
      ),
      labelUsers(userIds),
    ]);
    Object.assign(names.refs, refs);
    Object.assign(names.users, users);
  }
  return names;
}
