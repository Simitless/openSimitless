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
 * What is checked is the *client* bundle: `apps/web/src`, the client half of
 * every plugin, and the plugin SDK, which every plugin's client imports. A
 * server-side call to Airtable is a connector somebody configured, which is a
 * different thing entirely and is not in scope here.
 *
 * The SDK was missing from that list until B73 moved the tile URL into it and
 * this test reported the host as *stale* — the value had walked out of the
 * scan's range while still being fetched. Worth recording: the failure that
 * matters here is not only "a new host appeared", it is also "a host stopped
 * being visible", and the second one looks like good news.
 *
 * A URL in the source is not by itself a fetch — most of these are `href`s a
 * person clicks, which take them off the site by their own choice. Both kinds
 * are listed, because the distinction is a judgement and a judgement should be
 * written down rather than re-made from scratch each time.
 */

const WEB_SRC = join(dirname(new URL(import.meta.url).pathname));
const REPO = join(WEB_SRC, "..", "..", "..");
const PLUGINS = join(REPO, "plugins");
const SDK = join(REPO, "packages", "plugin-sdk", "src");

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
      "the DEFAULT map tile server, and the only host the browser goes to on its own. B73 made it MAP_TILE_URL, so a deployment can point it at its own and have nothing leave; the default is still this, so it is still listed. Only on a screen with a map, claimed and conceded on /your-data, and reported by the readiness check as a decision rather than a tick",
  },
  "www.openstreetmap.org": {
    fetched: false,
    reason:
      "a 'view this point on OSM' link on the geo cell, and the copyright link OSM's licence requires. B73 removed the fetch that used to be here — an embed iframe per table cell, which was a whole third-party document and the one thing MAP_TILE_URL could never have redirected",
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
  const files = [...sourceFiles(WEB_SRC), ...pluginClientFiles(), ...sourceFiles(SDK)];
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
    expect(automatic).toEqual(["tile.openstreetmap.org"]);
  });

  // B73 moved the tile URL into server configuration, and a value that lives
  // only there is invisible to a scan of the client — the URL would leave this
  // audit without the request leaving the browser. The SDK keeps the literal
  // so the scan can still see it, and this is what stops the two drifting into
  // disagreement, which would make the list above quietly wrong.
  it("still sees the tile host now that the URL is a setting", () => {
    const sdkDefault = readFileSync(join(REPO, "packages/plugin-sdk/src/mapTiles.ts"), "utf8");
    const serverDefault = readFileSync(join(REPO, "apps/server/src/config.ts"), "utf8");
    const url = sdkDefault.match(/url: "(https:\/\/[^"]+)"/)?.[1];
    expect(url, "the SDK's stated default").toBeTruthy();
    expect(serverDefault, "the server applies the default the SDK advertises").toContain(
      `MAP_TILE_URL: z.string().default("${url}")`,
    );
    expect(byHost.has(new URL(url!.replace(/\{[zxys]\}/g, "0")).host)).toBe(true);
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
