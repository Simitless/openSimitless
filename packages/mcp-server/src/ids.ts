import { z } from "zod";

/**
 * Simitless ids are **typed ids**, not UUIDs — `ws_01k2m9…`, `app_01k2m9…`,
 * `typ_01k2m9…`: a short entity prefix, an underscore, and a UUIDv7 rendered in
 * Crockford base32. See `docs/IDS.md` in the platform repo for why.
 *
 * This matters more here than it looks. The MCP SDK validates a tool's inputs
 * against these schemas *before* the tool runs, so a schema that describes the
 * wrong shape does not merely mislead the model — it refuses every real id the
 * instance ever returns, and the agent gets a validation error it cannot act on
 * for a value it read from this very server. Every tool taking an id was
 * `z.string().uuid()` until 2026-08-09, which is to say every tool but three.
 *
 * The pattern is duplicated from `@simitless/plugin-sdk` rather than imported
 * because this package is deliberately standalone: it is meant to be runnable
 * with `npx` against any instance, by somebody who has never cloned the repo,
 * so it depends on the MCP SDK and zod and nothing else. `ids.test.ts` is what
 * keeps the copy honest.
 */
export const ENTITY_ID_PATTERN = /^[a-z]{2,4}_[0-7][0-9a-hjkmnp-tv-z]{25}$/;

/**
 * An id of any entity. The prefix says which — `ws`, `app`, `typ`, `rec` — but
 * this deliberately does not check *which* prefix: the server is the authority
 * on that and answers with a clear 404, whereas a client-side prefix check
 * would turn "you passed an app id where a table id goes" into a schema error
 * that never reaches the server and never says what it wanted instead.
 */
export const entityId = (what: string) =>
  z
    .string()
    .regex(
      ENTITY_ID_PATTERN,
      `expected a Simitless ${what} id such as ws_01k2m9xqf7e8ab0cdefghjkmnp`,
    );
