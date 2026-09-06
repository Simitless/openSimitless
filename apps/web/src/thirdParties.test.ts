import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Which third parties a member's browser is made to talk to, and why.
 *
 * B72 removed Gravatar, and the reason it was worth removing is the reason
 * this test exists: the platform argues on `/your-data` and `/how-to-compare`
 * that a deployment holds its own data, and a browser quietly fetching from
 * somebody else's host is that argument leaking. It was not even the viewer's
 * own address being sent — an avatar renders for every colleague on a screen,
 * so it was theirs.
 *
 * What is checked is the *client* bundle: `apps/web/src` and the client half
 * of every plugin. A server-side call to Airtable is a connector somebody
 * configured, which is a different thing entirely and is not in scope here.
 *
 * A URL in the source is not by itself a fetch — most of these are `href`s a
 * person clicks, which take them off the site by their own choice. Both kinds
 * are listed, because the distinction is a judgement and a judgement should be
 * written down rather than re-made from scratch each time.
 */

const WEB_SRC = join(dirname(new URL(import.meta.url).pathname));
const PLUGINS = join(WEB_SRC, "..", "..", "..", "plugins");

/**
 * Every third-party host the browser may reach, with what it is for and
 * whether the browser goes there on its own.
 *
 * `fetched: true` is the expensive kind and needs a reason a member would
 * accept. `fetched: false` is a link or an attribution: nothing happens until
 * somebody clicks it.
 */
const ALLOWED: Record<string, { fetched: boolean; reason: string }> = {
  "tile.openstreetmap.org": {
    fetched: true,
    reason:
      "map tiles for the map view and the geo field. The only host the browser goes to on its own, it happens only on a screen that has a map, and a map that draws no map is not a feature. Named on /your-data rather than left for somebody to discover",
  },
  "www.openstreetmap.org": {
    fetched: true,
    reason:
      "the geo field's preview is an OSM embed iframe, and the copyright link beside it is OSM's licence requirement",
  },
  "www.gnu.org": { fetched: false, reason: "AGPL licence link" },
  "creativecommons.org": { fetched: false, reason: "template licence links (CC-BY)" },
  "artlibre.org": { fetched: false, reason: "a template licence link (Free Art)" },
  "www.etalab.gouv.fr": { fetched: false, reason: "a template licence link (Etalab)" },
  "en.wikipedia.org": { fetched: false, reason: "a licence explainer link" },
  "view.officeapps.live.com": {
    fetched: false,
    reason: "an 'open this spreadsheet in Excel Online' link, followed only if a person clicks it",
  },
  "mail.google.com": { fetched: false, reason: "a 'compose in Gmail' link" },
  "outlook.live.com": { fetched: false, reason: "a 'compose in Outlook' link" },
  "compose.mail.yahoo.com": { fetched: false, reason: "a 'compose in Yahoo' link" },
  "github.com": { fetched: false, reason: "links to this repository" },
  "api.anthropic.com": {
    fetched: false,
    reason:
      "the placeholder text in the AI base-URL field. The completion itself is made by the server with the deployment's key — a browser never calls a model provider, which is what makes the AI budget and the metering enforceable at all",
  },
};

/** Hosts that are not third parties: ourselves, the standards, the fixtures. */
const NOT_A_THIRD_PARTY =
  /^(localhost|127\.0\.0\.1|([\w-]+\.)*([\w-]+\.(test|invalid|example)|example\.(com|org|net)|w3\.org)|schema\.org)$/;

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "dist") continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) sourceFiles(path, out);
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(path);
  }
  return out;
}

/** Only the client half of a plugin ships to a browser. */
function pluginClientFiles(): string[] {
  const out: string[] = [];
  for (const name of readdirSync(PLUGINS)) {
    const src = join(PLUGINS, name, "src");
    try {
      if (!statSync(src).isDirectory()) continue;
    } catch {
      continue;
    }
    for (const file of sourceFiles(src)) {
      if (/client\.tsx?$|\/client\//.test(file)) out.push(file);
    }
  }
  return out;
}

function hostsIn(source: string): string[] {
  const found = new Set<string>();
  for (const match of source.matchAll(/https?:\/\/([a-zA-Z0-9.-]+\.[a-z]{2,})(?![a-zA-Z])/g)) {
    found.add(match[1]!);
  }
  return [...found];
}

describe("the third parties a browser is sent to (B72)", () => {
  const files = [...sourceFiles(WEB_SRC), ...pluginClientFiles()];
  const byHost = new Map<string, string[]>();
  for (const file of files) {
    for (const host of hostsIn(readFileSync(file, "utf8"))) {
      if (NOT_A_THIRD_PARTY.test(host)) continue;
      byHost.set(host, [...(byHost.get(host) ?? []), file]);
    }
  }

  it("reads enough of the client to be worth trusting", () => {
    // A scan that found nothing looks the same as a codebase with nothing in
    // it, so say what has to be in range.
    expect(files.length).toBeGreaterThan(150);
    expect(byHost.has("tile.openstreetmap.org")).toBe(true);
  });

  it("sends a browser nowhere that is not listed with a reason", () => {
    const unlisted = [...byHost.entries()]
      .filter(([host]) => !ALLOWED[host])
      .map(([host, where]) => `${host} (${where[0]?.split("/").slice(-2).join("/")})`);
    expect(unlisted).toEqual([]);
  });

  it("keeps the automatic ones to the map, which is the only one a member asks for", () => {
    const automatic = Object.entries(ALLOWED)
      .filter(([, entry]) => entry.fetched)
      .map(([host]) => host)
      .sort();
    // Gravatar was the counter-example and is why this line is here: it was
    // fetched on every screen with a colleague on it, for a feature almost
    // nobody had, sending addresses that were not the viewer's to send.
    expect(automatic).toEqual(["tile.openstreetmap.org", "www.openstreetmap.org"]);
  });

  it("has no entry that has stopped matching, and none without a reason", () => {
    const stale: string[] = [];
    for (const [host, entry] of Object.entries(ALLOWED)) {
      expect(entry.reason.length, host).toBeGreaterThan(15);
      if (!byHost.has(host)) stale.push(host);
    }
    expect(stale).toEqual([]);
  });
});
