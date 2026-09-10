import type { Capture } from "./queue";

/**
 * Where captures live between being made and being accepted.
 *
 * IndexedDB rather than `localStorage`, for one reason that decides it: a
 * capture can carry a file, and `localStorage` holds strings inside a quota
 * measured in single-digit megabytes. It is also synchronous, and blocking the
 * main thread while somebody is filling in a form on a slow phone is the exact
 * moment not to.
 *
 * Deliberately thin. Everything about *what happens* to a capture is in
 * `queue.ts`, which is pure and unit-tested; this only knows how to read and
 * write a list. The test environment for the web app is happy-dom, which has
 * no IndexedDB at all — so a store with logic in it would be a store with
 * untested logic in it, and `offline-capture.spec.ts` proves this half in a
 * real browser instead.
 *
 * **Scoped per account.** The database name carries the user id, because a
 * shared device with two accounts must not show one person's captures to the
 * other — the same reasoning that keeps `/api/*` out of the service worker's
 * cache (see `public/sw.js`). Signing out leaves the database alone: the
 * captures are that person's unsaved work, and deleting it because they
 * stepped away from a borrowed laptop would be the worst possible moment.
 */

const VERSION = 1;
const STORE = "captures";

function open(userId: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(`simitless-captures-${userId}`, VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore<T>(
  userId: string,
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open(userId);
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = run(transaction.objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

/**
 * Whether this browser can hold a capture at all.
 *
 * A private window in some browsers, and a few locked-down enterprise
 * profiles, have no IndexedDB. Everything above this checks first and falls
 * back to failing the save loudly, because a capture silently not being
 * captured is precisely the failure B68 was written to end.
 */
export function canCapture(): boolean {
  try {
    return typeof indexedDB !== "undefined" && indexedDB !== null;
  } catch {
    return false;
  }
}

export async function loadCaptures(userId: string): Promise<Capture[]> {
  if (!canCapture()) return [];
  try {
    const rows = await withStore<Capture[]>(userId, "readonly", (store) => store.getAll());
    return rows ?? [];
  } catch {
    // A corrupt or blocked database reads as "nothing captured" rather than
    // taking the app down with it. The badge then says nothing is waiting,
    // which is wrong in the same direction as having no feature at all.
    return [];
  }
}

export async function putCapture(userId: string, capture: Capture): Promise<void> {
  await withStore(userId, "readwrite", (store) => store.put(capture));
}

export async function deleteCapture(userId: string, id: string): Promise<void> {
  await withStore(userId, "readwrite", (store) => store.delete(id));
}

/**
 * Write the whole list back.
 *
 * `queue.ts` returns a new array rather than a diff, so the honest way to
 * persist its answer is to replace what is stored. The lists are tens of
 * items — a person captures a shift's worth, not a database — so the cost of
 * being obviously correct here is nothing.
 */
export async function replaceCaptures(userId: string, captures: Capture[]): Promise<void> {
  const db = await open(userId);
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE, "readwrite");
      const store = transaction.objectStore(STORE);
      store.clear();
      for (const capture of captures) store.put(capture);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}
