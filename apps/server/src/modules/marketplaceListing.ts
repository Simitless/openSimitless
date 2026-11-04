import { controlSchema } from "@simitless/core";
import { and, eq, type SQL } from "drizzle-orm";

const { marketplaceListings } = controlSchema;

/**
 * The listing published from this app, **in this workspace**.
 *
 * Every query that finds a listing by its source app goes through here. They
 * used to match on the app id alone, and the routes that run them are gated on
 * the workspace in the path — so an admin of workspace A could name
 * workspace B's app under A and read, or delete, B's listing. Deleting it was
 * the expensive half: a commercial build's price row and every buyer's
 * purchase point at the listing id, and a republish mints a new, unpriced one.
 *
 * `app_id` is unique on its own, so for honest callers the workspace changes
 * nothing; it is here for the dishonest ones.
 */
export function listingOfAppWhere(workspaceId: string, appId: string): SQL {
  return and(
    eq(marketplaceListings.workspaceId, workspaceId),
    eq(marketplaceListings.appId, appId),
  ) as SQL;
}
