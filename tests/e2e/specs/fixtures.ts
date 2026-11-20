import type { Browser, BrowserContext, Request } from "@playwright/test";
import { test as base } from "@playwright/test";

export * from "@playwright/test";

/**
 * What the browser said, and what the app asked for.
 *
 * The suite drives the whole product through a real browser several hundred
 * times and, until this existed, never once asked the browser whether it had
 * complained. Every spec asserts that the thing it came for is on screen; none
 * of them noticed a React error, a library refusing a value, or a request the
 * app should never have made — because a page can be perfectly usable while
 * saying all three.
 *
 * Wiring it up found two defects that no assertion in 534 tests could have:
 *
 * - **y-prosemirror rejected the collaboration caret colour** (63 times). It
 *   accepts `#rrggbb` only and builds a peer's *selection* highlight by
 *   appending an alpha byte to the string, so `hsl(210 70% 45%)70` was not a
 *   colour and the highlight rendered as nothing. The caret border, plain CSS,
 *   looked fine — which is why nobody saw it.
 * - **`GET /api/workspaces//members`**, on every new-record form. One query had
 *   an `enabled` guard and its sibling beside it did not.
 *
 * The three checks are deliberately different in kind, and the third is the
 * one that generalises: an empty or `undefined` path segment is what "the app
 * asked for something before it knew what" looks like from outside, and it is
 * the same bug wherever it happens.
 *
 * It watches every request rather than reading the URL out of the browser's
 * "Failed to load resource" line, which would be cheaper and would catch the
 * same cases in practice. Cheaper turned out to be worth nothing: both cost
 * the gate the same, to within the noise of a shared machine. So the check
 * that does not depend on the server happening to refuse the request is the
 * one to keep — a route that quietly accepts a URL with a hole in it is
 * exactly where this would otherwise go silent.
 *
 * The `page` fixture alone would not have done. Sixty-eight of the spec files
 * make their own contexts with `browser.newContext()` — every two-person
 * collaboration test — so the browser's `newContext` is wrapped as well, and
 * the listeners go on the *context*, which covers pages it opens later.
 */

interface Finding {
  kind: string;
  text: string;
}

/**
 * Messages that are not the application talking, each with its reason.
 *
 * This is a list of *causes*, not a threshold: anything not named here fails.
 * A regex earns its place by naming something outside our control or outside
 * the product — never by being noisy.
 */
const ALLOWED: { pattern: RegExp; reason: string }[] = [
  {
    pattern: /^Failed to load resource:/,
    reason:
      "the browser reporting an HTTP status or a blocked host, not the app. Refusal specs provoke 401/403/404 on purpose, the sandbox blocks gravatar and the plugin catalogue, and a 5xx that is genuinely ours is caught by the error_log sweep the /ship gate runs",
  },
  {
    pattern: /WebSocket connection to 'ws:\/\/[^/]+\/ws' failed/,
    reason: "Vite's own hot-reload socket, which exists only in dev and only here",
  },
  {
    pattern: /WebSocket connection to 'ws:\/\/[^/]+\/ws\/collab\/.*is closed before/,
    reason:
      "the collaboration socket caught mid-handshake by a page closing at the end of a test; a connection that never opened is teardown, not a defect",
  },
  {
    pattern: /^TextSelection endpoint not pointing into a node with inline content \(doc\)$/,
    reason:
      "@tiptap/y-tiptap resets the selection to position 0 every time it loads the shared document into the editor. A page whose first block is an embed atom has no text at position 0, so ProseMirror warns — and sets the selection anyway. It is the binding's call, not ours, and avoiding it would mean changing the stored document (a leading paragraph on every page that opens with an embed); it goes away when the binding stops assuming the first block holds text",
  },
];

/**
 * Requests whose URL says the app did not know what it was asking for.
 *
 * An empty path segment is `${undefined ?? ""}` interpolated into a template;
 * a literal `undefined` or `null` segment is the same mistake without the
 * fallback. Only this deployment's own hosts are checked — a third party's URL
 * shape is not ours to have an opinion about.
 */
const OURS = /^https?:\/\/(localhost|127\.0\.0\.1):(5173|3001|3002)\//;

function malformed(request: Request): string | null {
  const url = request.url();
  if (!OURS.test(url)) return null;
  const { pathname } = new URL(url);
  // Drop the leading empty from the leading slash, and one trailing empty from
  // a trailing slash — both are ordinary URLs, not missing values.
  const segments = pathname.split("/").slice(1);
  if (segments[segments.length - 1] === "") segments.pop();
  const bad = segments.find(
    (segment) => segment === "" || segment === "undefined" || segment === "null",
  );
  return bad === undefined ? null : `${request.method()} ${pathname}`;
}

function watch(context: BrowserContext, sink: () => Finding[]): void {
  context.on("console", (message) => {
    const type = message.type();
    if (type !== "error" && type !== "warning") return;
    const text = message.text();
    if (ALLOWED.some(({ pattern }) => pattern.test(text))) return;
    if (expected.some(({ pattern }) => pattern.test(text))) return;
    sink().push({ kind: `console.${type}`, text });
  });
  // An uncaught exception has no allowlist. A page that threw did not do what
  // the spec below it just asserted it did; it only looked like it.
  context.on("pageerror", (error) => {
    sink().push({ kind: "uncaught exception", text: String(error.stack ?? error.message) });
  });
  context.on("request", (request) => {
    const hole = malformed(request);
    if (hole) sink().push({ kind: "request with a missing path segment", text: hole });
  });
}

/**
 * Open every app in build mode, in this suite.
 *
 * An app opens in *use* — tables, pages, dashboards — and somebody allowed to
 * build it presses "Edit app" for the rest (apps/web/src/buildMode.ts). Nearly
 * every spec here drives the product as the person who built the app: it
 * reaches for Schema, adds a data type, opens Settings. One line here stands
 * in for that button press in each of them.
 *
 * It grants nothing. The switch only reveals controls to an account that may
 * already use them, so a spec about what a *member* cannot do still proves it.
 * `build-use.spec.ts` is the one that must see the product as it ships, and it
 * removes this again with `asShipped`.
 */
const BUILD_DEFAULT = "simitless.buildDefault";

async function buildByDefault(context: BrowserContext): Promise<void> {
  await context.addInitScript((key) => {
    try {
      window.localStorage.setItem(key, "on");
    } catch {
      // An opaque origin (about:blank, a data: URL) has no storage to set.
    }
  }, BUILD_DEFAULT);
}

/** Undo `buildByDefault` for one context: apps open the way they do for a person. */
export async function asShipped(context: BrowserContext): Promise<void> {
  await context.addInitScript((key) => {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // as above
    }
  }, BUILD_DEFAULT);
}

const PATCHED = new WeakSet<Browser>();

/**
 * Make `browser.newContext()` watch what it creates.
 *
 * The browser is worker-scoped and shared across the tests in that worker, so
 * the patch is applied once and reads the sink through a getter — one test runs
 * at a time in a worker, and the getter is what keeps a finding attributed to
 * the test that caused it rather than to whichever one is running when the
 * listener fires.
 */
function patchBrowser(browser: Browser, sink: () => Finding[]): void {
  if (PATCHED.has(browser)) return;
  PATCHED.add(browser);
  const original = browser.newContext.bind(browser);
  browser.newContext = async (...args: Parameters<Browser["newContext"]>) => {
    const context = await original(...args);
    watch(context, sink);
    await buildByDefault(context);
    openedByThisTest?.add(context);
    context.on("close", () => openedByThisTest?.delete(context));
    return context;
  };
}

/**
 * The contexts the running test has opened with `browser.newContext()` and
 * not yet closed. Null between tests.
 *
 * A context a spec makes for itself is the spec's to close, and thirty-three
 * spec files did not close all of theirs; a test that fails half-way never
 * reaches its `context.close()` at all. The browser belongs to the worker, so
 * what was left stayed open for the rest of the run — on the realtime socket,
 * polling every few seconds, counted as present in whatever it had open — and
 * a later failure was illustrated with it: Playwright attaches a snapshot of a
 * page, and twice that was a table from a spec that had finished minutes
 * before (found chasing B102, where it cost an afternoon's wrong guesses).
 *
 * So whatever a test leaves open is closed when it ends. Only what was opened
 * *during* a test: a context made in a `beforeAll` to be shared by the tests
 * after it is not this test's to close. No spec does that today.
 */
let openedByThisTest: Set<BrowserContext> | null = null;

let current: Finding[] = [];
let expected: { pattern: RegExp; reason: string }[] = [];
const sink = () => current;

/**
 * This spec provokes a browser complaint on purpose. Say which, and why.
 *
 * The refusal specs are the reason this exists rather than a wider entry in
 * ALLOWED: "a viewer cannot join the editing room" asserts a websocket
 * handshake is refused, and the browser reporting that 403 *is* the assertion
 * passing. Allowing it globally would retire the check everywhere else, where
 * the same message means the collaboration socket has broken.
 *
 * Call it before the action that provokes the message. It lasts for the test
 * that called it and no longer.
 */
export function expectComplaint(pattern: RegExp, reason: string): void {
  expected.push({ pattern, reason });
}

// `void` is Playwright's own notation for a fixture that exists to run rather
// than to hand something back, and both of these are auto fixtures with nothing
// to give a spec. The suppression is one line because Biome only reads the line
// immediately above — a wrapped one silently suppresses nothing.
// biome-ignore lint/suspicious/noConfusingVoidType: see above
export const test = base.extend<{ browserSpeaks: void }, { browserPatched: void }>({
  browserPatched: [
    async ({ browser }, use) => {
      patchBrowser(browser, sink);
      await use();
    },
    { scope: "worker", auto: true },
  ],

  context: async ({ context }, use) => {
    watch(context, sink);
    await buildByDefault(context);
    await use(context);
  },

  browserSpeaks: [
    async ({}, use) => {
      current = [];
      expected = [];
      openedByThisTest = new Set();
      await use();
      // What the browser said is read before the leftovers are closed: a page
      // being closed under a request in flight complains, and that is this
      // fixture's doing rather than the test's.
      const found = current;
      const leftOpen = [...openedByThisTest];
      openedByThisTest = null;
      await Promise.all(leftOpen.map((context) => context.close().catch(() => {})));
      current = [];
      expected = [];
      if (found.length === 0) return;
      const lines = found.map((finding) => `  [${finding.kind}] ${finding.text}`);
      throw new Error(
        `The browser complained ${found.length} time(s) during this test:\n${lines.join("\n")}\n\n` +
          "If this is not the application's fault, add it to ALLOWED in specs/fixtures.ts; " +
          "if this one spec provokes it deliberately, call expectComplaint() in the spec. " +
          "Either way with the reason — a cause, not a threshold.",
      );
    },
    { auto: true },
  ],
});
