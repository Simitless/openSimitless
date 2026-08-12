import { Redis } from "ioredis";
import { env } from "../config";

/**
 * #12 P2 — who is looking at this table or this record, right now.
 *
 * B44 made the editing CLAIM visible (the 🔒 chip on a field somebody is
 * drafting). This is the other half: the people who are simply *here*, shown
 * as an avatar stack, so a maker knows before they start typing that a
 * colleague is on the same screen. Presence is deliberately not a lock — it
 * refuses nothing and gates nothing.
 *
 * Ephemeral and TTL'd, exactly like the lock stores: a heartbeat while a
 * screen is open, an explicit leave when it closes, and an expiry that
 * cleans up after a closed laptop. In-memory by default; with `REDIS_URL`
 * the set is shared, so with B45's event fan-out an avatar stack is correct
 * across instances rather than showing only the people who happen to be on
 * the same node.
 *
 * **The key separator is load-bearing.** A place is `<typeId>` for a table
 * and `<typeId>:<entryId>` for a record, so a table's place string is a
 * PREFIX of every record place inside it. Scanning `…:<typeId>:*` would
 * therefore count everyone viewing any record of the table as viewing the
 * table itself. The separator before the user id is `|`, which no id
 * contains, so each place's scan matches only its own viewers.
 *
 * **B47 — the place carries its workspace.** The admin listing asks "who is
 * anywhere in this app", and a place that names only the table cannot be
 * scanned for without sweeping every workspace's viewers at once. Ids are
 * globally unique, so filtering a global sweep by the app's tables would be
 * correct — but it reads every tenant's keys to answer one tenant's question,
 * which is the kind of thing that is fine until it is not. The workspace goes
 * in the key instead, so the sweep is scoped by construction.
 */

/** Longer than the lock TTL: presence should survive a slow tab, not a walk away. */
const TTL_MS = 45_000;

export const placeOf = (workspaceId: string, typeId: string, entryId?: string | null): string =>
  entryId ? `${workspaceId}|${typeId}:${entryId}` : `${workspaceId}|${typeId}`;

/** One viewer, somewhere in a workspace — B47's admin listing. */
export interface Viewer {
  typeId: string;
  /** null when they are on the table rather than one of its records. */
  entryId: string | null;
  userId: string;
}

interface PresenceStore {
  mark(place: string, userId: string): Promise<void>;
  clear(place: string, userId: string): Promise<void>;
  present(place: string): Promise<string[]>;
  inWorkspace(workspaceId: string): Promise<Viewer[]>;
}

/** `<workspaceId>|<typeId>[:<entryId>]|<userId>` back into its parts. */
function parseKey(key: string): Viewer | null {
  const [, place = "", userId = ""] = key.split("|");
  if (!place || !userId) return null;
  const [typeId = "", entryId] = place.split(":");
  return { typeId, entryId: entryId ?? null, userId };
}

// ---- in-memory store (single node) ----------------------------------------
const memory = new Map<string, number>(); // key: `${place}|${userId}` → expiry
const keyOf = (place: string, userId: string) => `${place}|${userId}`;

function sweep(): void {
  const now = Date.now();
  for (const [key, expiresAt] of memory) {
    if (expiresAt <= now) memory.delete(key);
  }
}

const memoryStore: PresenceStore = {
  async mark(place, userId) {
    sweep();
    memory.set(keyOf(place, userId), Date.now() + TTL_MS);
  },
  async clear(place, userId) {
    memory.delete(keyOf(place, userId));
  },
  async present(place) {
    sweep();
    const prefix = `${place}|`;
    const users: string[] = [];
    for (const key of memory.keys()) {
      if (key.startsWith(prefix)) users.push(key.slice(prefix.length));
    }
    return users;
  },
  async inWorkspace(workspaceId) {
    sweep();
    const prefix = `${workspaceId}|`;
    const viewers: Viewer[] = [];
    for (const key of memory.keys()) {
      if (!key.startsWith(prefix)) continue;
      const viewer = parseKey(key);
      if (viewer) viewers.push(viewer);
    }
    return viewers;
  },
};

// ---- Redis store (multi node) ---------------------------------------------
function redisStore(url: string): PresenceStore {
  const redis = new Redis(url, { lazyConnect: false, maxRetriesPerRequest: 2 });
  redis.on("error", (error) => console.error("[presence] redis error:", error.message));
  const key = (place: string, userId: string) => `simitless:seen:${place}|${userId}`;

  /** One key per (place, viewer), only while a screen is open, so the keyspace
   * stays small. SCAN, never KEYS — this runs on a page load. */
  async function scan(prefix: string): Promise<string[]> {
    const found: string[] = [];
    let cursor = "0";
    do {
      const [next, keys] = await redis.scan(cursor, "MATCH", `${prefix}*`, "COUNT", 100);
      cursor = next;
      found.push(...keys);
    } while (cursor !== "0");
    return found;
  }

  return {
    async mark(place, userId) {
      await redis.set(key(place, userId), "1", "PX", TTL_MS);
    },
    async clear(place, userId) {
      await redis.del(key(place, userId));
    },
    async present(place) {
      const prefix = `simitless:seen:${place}|`;
      return (await scan(prefix)).map((found) => found.slice(prefix.length));
    },
    async inWorkspace(workspaceId) {
      const prefix = `simitless:seen:${workspaceId}|`;
      const viewers: Viewer[] = [];
      for (const found of await scan(prefix)) {
        const viewer = parseKey(found.slice("simitless:seen:".length));
        if (viewer) viewers.push(viewer);
      }
      return viewers;
    },
  };
}

const store: PresenceStore = env.REDIS_URL ? redisStore(env.REDIS_URL) : memoryStore;

/** Heartbeat: this user is on this screen. Renews the TTL. */
export function markPresent(place: string, userId: string): Promise<void> {
  return store.mark(place, userId);
}

/** They navigated away or closed the tab. */
export function clearPresence(place: string, userId: string): Promise<void> {
  return store.clear(place, userId);
}

/** Everyone currently on this screen, viewer ids (including the caller). */
export function presentIn(place: string): Promise<string[]> {
  return store.present(place);
}

/** Everyone on any screen of a workspace, with where they are (B47). */
export function presentInWorkspace(workspaceId: string): Promise<Viewer[]> {
  return store.inWorkspace(workspaceId);
}
