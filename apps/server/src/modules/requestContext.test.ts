import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sayVia, viaDomain, withRequestFacts } from "./requestContext";

describe("the custom domain a request's session was made on", () => {
  it("is none until somebody says, and then is what they said", () => {
    withRequestFacts(() => {
      expect(viaDomain()).toBeNull();
      sayVia("crm.acme.com");
      expect(viaDomain()).toBe("crm.acme.com");
    });
  });

  it("is none outside a request, whatever is said there", () => {
    // A scheduled job, a queue worker, a migration: nobody's session.
    sayVia("crm.acme.com");
    expect(viaDomain()).toBeNull();
  });

  it("is still known in what the request goes on to do, awaited or not", async () => {
    const seen: (string | null)[] = [];
    await withRequestFacts(async () => {
      sayVia("crm.acme.com");
      await Promise.resolve();
      seen.push(viaDomain());
      // Fire and forget, as an audit write is.
      await new Promise<void>((resolve) => {
        setTimeout(() => {
          seen.push(viaDomain());
          resolve();
        }, 5);
      });
    });
    expect(seen).toEqual(["crm.acme.com", "crm.acme.com"]);
  });

  it("is one request's and not the next one's", async () => {
    const order: string[] = [];
    await Promise.all([
      withRequestFacts(async () => {
        sayVia("crm.acme.com");
        await new Promise((resolve) => setTimeout(resolve, 10));
        order.push(`first: ${viaDomain()}`);
      }),
      withRequestFacts(async () => {
        await new Promise((resolve) => setTimeout(resolve, 2));
        order.push(`second: ${viaDomain()}`);
      }),
    ]);
    expect(order.sort()).toEqual(["first: crm.acme.com", "second: null"]);
  });

  it("cannot be argued back to none within a request", () => {
    // A request has one session. Something later in it resolving "no scope"
    // — an optional sign-in on a public page that finds nobody — is not
    // news about the session that was already found.
    withRequestFacts(() => {
      sayVia("crm.acme.com");
      sayVia(null);
      sayVia(undefined);
      sayVia("");
      expect(viaDomain()).toBe("crm.acme.com");
    });
  });
});

describe("the fact and the server it is a fact for", () => {
  const src = join(import.meta.dirname, "..");
  const read = (file: string) => readFileSync(join(src, file), "utf8");

  it("is set where a session is resolved and where one is about to be made, and nowhere else", () => {
    const setters = ["auth/session.ts", "app.ts", "auth/domainHandoverPlugin.ts"];
    for (const file of setters) expect(read(file), file).toContain("sayVia(");
    // Not from a route: a route has only what the request sent.
    for (const file of ["routes/me.ts", "routes/entries.ts", "routes/portal.ts"]) {
      expect(read(file), file).not.toContain("sayVia(");
    }
  });

  it("is given to the request before anything else runs", () => {
    const app = read("app.ts");
    const given = app.indexOf("withRequestFacts(done)");
    expect(given).toBeGreaterThan(-1);
    // Before the first of the app's other hooks, so that none of them can
    // do something that is written down without it.
    expect(given).toBeLessThan(app.indexOf('app.addHook("onResponse"'));
    expect(given).toBeLessThan(app.indexOf('app.addHook("onRequest", async'));
  });

  it("is read by both writers of the audit trail", () => {
    const audit = read("modules/audit.ts");
    expect(audit.match(/viaDomain\(\)/g)?.length).toBe(2);
  });

  it("is not part of what a record's history chain is computed over", () => {
    // The chain proves the *data* was not rewritten. Adding a column to the
    // row must not change a single existing link.
    const certify = read("modules/certify.ts");
    const chain = certify.slice(certify.indexOf("export function chainHashOf"));
    expect(chain.slice(0, chain.indexOf("\n}\n"))).not.toContain("viaDomain");
  });
});

/**
 * B142 left one thing out by name: work a request sets going that a queue
 * does after the request has ended would be written down as done through no
 * domain at all. Looked for, there is none. The server has no queue; both
 * writers of the audit trail are called from routes and from the two hooks
 * that run while somebody signs in, and from nowhere else; and what a request
 * starts and does not wait for is still inside it (above), which is how an
 * entry written after the reply has gone out is marked all the same.
 *
 * So nothing had to be carried anywhere, and this holds the finding instead
 * of leaving it to be true by accident. The day a scheduler, a worker or
 * anything else that is not a request writes an entry, it fails and whoever
 * added the call has the question in front of them: a job that acts for no
 * session is right to say none, and its file goes on the list below with the
 * reason; a job doing a request's work later has to be given that request's
 * domain by the server when the work is put aside, never by anything the
 * request sent.
 */
describe("who writes the audit trail", () => {
  const src = join(import.meta.dirname, "..");
  const sources = (dir: string): string[] =>
    readdirSync(join(src, dir), { withFileTypes: true }).flatMap((entry) => {
      const path = dir ? `${dir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) return sources(path);
      return path.endsWith(".ts") && !path.endsWith(".test.ts") ? [path] : [];
    });
  const writes = /\b(recordEntryHistory|recordUnattendedHistory|logAction)\(/;
  const callers = sources("").filter(
    (file) => file !== "modules/audit.ts" && writes.test(readFileSync(join(src, file), "utf8")),
  );
  // Not routes, and inside a request all the same: the auth library runs
  // both while it answers a sign-in.
  const signInHooks = ["auth/domainHandoverPlugin.ts", "auth/recordSignIn.ts"];
  // B153, B154 — writers that act for no session, each with its reason.
  // They write through `recordUnattendedHistory`, which says "no custom
  // domain" itself rather than reading the request's: none of them is a
  // request's.
  const actForNoSession: Record<string, string> = {
    "modules/workflows/engine.ts":
      "an automation's change is the workspace's rule acting, on a schedule or after somebody's edit; that edit is its own row, with its own domain",
    "modules/connectors/writeRow.ts":
      "a sync is a source resending its records on a schedule or when a member presses sync; the press is not an edit, and no session typed the values",
  };

  it("is a route or a sign-in hook, every time", () => {
    // A search that found nothing would pass the next line for no reason.
    expect(callers.length).toBeGreaterThan(10);
    const outsideARequest = callers.filter(
      (file) =>
        !file.startsWith("routes/") && !signInHooks.includes(file) && !(file in actForNoSession),
    );
    expect(
      outsideARequest,
      "an audit entry written outside a request says it was made through no custom domain; see the note above this test",
    ).toEqual([]);
  });

  it("has no hook on its list that stopped writing", () => {
    for (const hook of signInHooks) expect(callers, hook).toContain(hook);
  });

  it("has no writer on the no-session list that reads the request's domain", () => {
    for (const file of Object.keys(actForNoSession)) {
      const source = readFileSync(join(src, file), "utf8");
      expect(callers, file).toContain(file);
      expect(source, file).not.toMatch(/\b(recordEntryHistory|logAction)\(/);
    }
  });
});
