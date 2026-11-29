import { readFileSync } from "node:fs";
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
