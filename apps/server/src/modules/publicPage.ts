import { controlSchema, dataSchema } from "@simitless/core";
import { and, eq } from "drizzle-orm";
import { controlDb } from "../db/control";
import type { DataDb } from "../db/routing";
import { entryTableFor } from "./entries/entryTable";
import { fromStorage } from "./entries/storageEncoding";
import type { FieldRow } from "./entries/validate";
import { publicEmbedTokens } from "./pageShareEmbeds";

const { perspectiveShares } = controlSchema;
const { types } = dataSchema;

/** What a stranger is given for a page: prose, plus tokens for live embeds. */
export interface PublicPage {
  title: string;
  body: string;
  embeds: Record<string, string>;
}

/**
 * B27 — read one page as the public sees it.
 *
 * Extracted when the app landing gained a second, token-free way in. Two
 * routes reaching the same page by different doors must hand over the *same*
 * thing, and in particular must resolve embeds the same way: `publicEmbedTokens`
 * returns only embeds already published in their own right, so neither door can
 * widen access to anything (see `pageShareEmbeds.ts` for why that is the rule
 * rather than resolving embeds as the page's author). A second copy of this
 * would be a second place for that rule to be got wrong.
 *
 * Returns null when the page is gone — deleted after being published, or named
 * by an app config that outlived it. The caller answers "not found", which is
 * the honest reply as well as the discreet one.
 */
export async function loadPublicPage(
  db: DataDb,
  scope: { workspaceId: string; pageTypeId: string; pageId: string },
): Promise<PublicPage | null> {
  const pageFields = (await db
    .select({
      id: types.id,
      kind: types.kind,
      name: types.name,
      config: types.config,
      storageKey: types.storageKey,
    })
    .from(types)
    .where(
      and(eq(types.workspaceId, scope.workspaceId), eq(types.parentId, scope.pageTypeId)),
    )) as FieldRow[];
  const titleField = pageFields.find((field) => field.kind === "text");
  const bodyField = pageFields.find((field) => field.kind === "richtext");

  const table = entryTableFor(scope.pageTypeId);
  const [row] = await db
    .select({ data: table.data })
    .from(table)
    .where(and(eq(table.workspaceId, scope.workspaceId), eq(table.id, scope.pageId)))
    .limit(1);
  if (!row) return null;

  // `fromStorage` re-keys storage keys to field ids, so everything below
  // speaks the same ids the rest of the API does.
  const values = fromStorage(pageFields, row.data);
  const readString = (field: FieldRow | undefined): string => {
    const value = field ? values[field.id] : undefined;
    return typeof value === "string" ? value : "";
  };
  const body = readString(bodyField);

  // Every perspective this workspace has actually published. This is the
  // whole of what an embed may draw on — not the author's permissions.
  const published = await controlDb
    .select({ perspectiveId: perspectiveShares.perspectiveId, token: perspectiveShares.token })
    .from(perspectiveShares)
    .where(eq(perspectiveShares.workspaceId, scope.workspaceId));

  return {
    title: readString(titleField),
    body,
    embeds: publicEmbedTokens(
      body,
      new Map(published.map((one) => [one.perspectiveId, one.token])),
    ),
  };
}
