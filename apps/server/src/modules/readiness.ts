/**
 * Is this deployment ready for people it does not know?
 *
 * [LAUNCH.md](../../../../docs/LAUNCH.md) §2 is a checklist whose opening line
 * is the reason this file exists: *every item on it is invisible when it is
 * wrong*. Nothing fails without SMTP — invitations and the new-device warning
 * are simply never delivered. Nothing fails with the quotas unset — the
 * workspace is simply unbounded on the day sign-up opens to strangers. An
 * operator finds out weeks later, from a person who did not get their
 * invitation.
 *
 * So the checklist is answered by the server, on the screen where the funnel is
 * read.
 *
 * **Three states, not two, and that is the whole design.** A readiness screen
 * that showed green for "a restore has been rehearsed" because a retention
 * number is set would be worse than no screen: it would launder a question
 * nobody answered into a reassurance. So a check is `ready`, `notReady`, or
 * **`decide`** — a fact reported back with the question still open, because
 * the platform can see the setting and cannot see the judgement.
 */

export type ReadinessState = "ready" | "notReady" | "decide";

export interface ReadinessCheck {
  id: string;
  title: string;
  state: ReadinessState;
  /** What is true right now, in the operator's terms. */
  detail: string;
  /** Where the answer lives, relative to the repository's docs. */
  docs?: string;
}

/** Everything the checks read. Passed in so this file stays pure. */
export interface ReadinessFacts {
  emailTransportConfigured: boolean;
  adminEmails: string;
  maxEntriesPerWorkspace: number;
  maxStorageMbPerWorkspace: number;
  backupKeepDaily: number;
  backupKeepWeekly: number;
  termsUrl: string;
  privacyUrl: string;
  signupRatePerHour: number;
  workspaceRatePerHour: number;
  publicRatePerMinute: number;
  /** B73 — the tile server maps draw from. */
  mapTileUrl: string;
  /** B74 — the geocoder addresses are sent to, empty when there is none. */
  geocoderUrl: string;
  /** C-S6 — whether a commerce gate that was here before still is. */
  commerceState: "open" | "active" | "missing";
}

const set = (value: string): boolean => value.trim().length > 0;

/** A configured URL's host, for reading back to an operator. */
const hostOf = (value: string): string => {
  try {
    return new URL(value.replace(/\{[a-z]+\}/g, "x")).host;
  } catch {
    // A malformed URL is worth showing verbatim: what an operator needs to
    // see is the thing they actually typed.
    return value;
  }
};

export function readinessChecks(facts: ReadinessFacts): ReadinessCheck[] {
  return [
    {
      id: "email",
      title: "Email can actually be sent",
      state: facts.emailTransportConfigured ? "ready" : "notReady",
      detail: facts.emailTransportConfigured
        ? "A transport is configured."
        : "No transport is configured — invitations, password resets and the new-device warning are written to the log instead of delivered. Nothing reports an error.",
      docs: "SELF-HOSTING.md",
    },
    {
      id: "admins",
      title: "Somebody receives the security notices",
      state: set(facts.adminEmails) ? "ready" : "notReady",
      detail: set(facts.adminEmails)
        ? `${facts.adminEmails.split(",").filter((part) => part.trim()).length} address(es) in ADMIN_EMAILS.`
        : "ADMIN_EMAILS is empty — nobody can open /admin, and the platform has nowhere to send a sign-in warning.",
      docs: "OPERATIONS.md",
    },
    {
      id: "entryQuota",
      title: "A workspace cannot hold unlimited records",
      state: facts.maxEntriesPerWorkspace > 0 ? "ready" : "notReady",
      detail:
        facts.maxEntriesPerWorkspace > 0
          ? `${facts.maxEntriesPerWorkspace.toLocaleString("en")} records per workspace, raisable per workspace.`
          : "MAX_ENTRIES_PER_WORKSPACE is 0, which means unbounded. Defensible for a private deployment; a liability the day sign-up is open.",
      docs: "OPERATIONS.md",
    },
    {
      id: "storageQuota",
      title: "A workspace cannot store unlimited files",
      state: facts.maxStorageMbPerWorkspace > 0 ? "ready" : "notReady",
      detail:
        facts.maxStorageMbPerWorkspace > 0
          ? `${facts.maxStorageMbPerWorkspace.toLocaleString("en")} MB per workspace.`
          : "MAX_STORAGE_MB_PER_WORKSPACE is 0, which means unbounded — and storage is the bill that creeps rather than spikes.",
      docs: "OPERATIONS.md",
    },
    {
      id: "backups",
      title: "Backups are being taken",
      state: facts.backupKeepDaily > 0 || facts.backupKeepWeekly > 0 ? "ready" : "notReady",
      detail:
        facts.backupKeepDaily > 0 || facts.backupKeepWeekly > 0
          ? `Keeping ${facts.backupKeepDaily} daily and ${facts.backupKeepWeekly} weekly snapshots.`
          : "No rotation is armed, so the nightly sweep does not run.",
      docs: "OPERATIONS.md",
    },
    {
      id: "restoreRehearsed",
      title: "A restore has been rehearsed",
      // The one item on the list the platform genuinely cannot answer, and
      // the one that matters most on the day it matters. Reporting it as
      // ready because a backup exists is exactly the laundering this file's
      // third state was added to prevent.
      state: "decide",
      detail:
        "The server cannot know this. A backup nobody has restored is a hypothesis — rehearse it on a second machine or a second compose project before the first stranger arrives.",
      docs: "SELF-HOSTING.md",
    },
    {
      id: "legal",
      title: "Terms and a privacy statement exist",
      state: set(facts.termsUrl) && set(facts.privacyUrl) ? "ready" : "notReady",
      detail:
        set(facts.termsUrl) && set(facts.privacyUrl)
          ? "Both point at operator-published documents."
          : "The consent flow links to the built-in placeholder pages. Fine for a test box; not for somebody's business data.",
      docs: "OPERATIONS.md",
    },
    {
      id: "mapTiles",
      title: "Map tiles come from somewhere you chose",
      // B72 counted every host a member's browser reaches on its own and got
      // down to one: the tile server. It cannot be zero — a map has to draw —
      // so this is the third state by construction. Left at the default it is
      // not *wrong*; it is a fact about where a member's approximate location
      // goes, reported to the person who can decide whether that is fine.
      state: facts.mapTileUrl.includes("openstreetmap.org") ? "decide" : "ready",
      detail: facts.mapTileUrl.includes("openstreetmap.org")
        ? "Tiles come from OpenStreetMap's public servers, so opening a map tells them roughly where a member is looking and from which address. Fine for many deployments and the only host in this position; MAP_TILE_URL points it at your own."
        : `Tiles come from ${facts.mapTileUrl.replace(/\{[zxys]\}/g, "…")}, which is not a third party this platform chose for you.`,
      docs: "OPERATIONS.md",
    },
    {
      id: "geocoder",
      title: "Typed addresses go somewhere you chose",
      // Heavier than the tile server above it: a tile says roughly where
      // somebody looked, this sends the address they typed, in full. Empty is
      // a real answer and reads as ready — nothing leaves is a decision made,
      // not a decision missing.
      state: facts.geocoderUrl.includes("nominatim.openstreetmap.org") ? "decide" : "ready",
      detail: facts.geocoderUrl.includes("nominatim.openstreetmap.org")
        ? "Address search goes to OpenStreetMap's public Nominatim, so every address a member types is sent there. GEOCODER_URL points it at your own Nominatim, or empty turns address search off entirely."
        : set(facts.geocoderUrl)
          ? `Address search goes to ${hostOf(facts.geocoderUrl)}, which is not a service this platform chose for you.`
          : "Address search is turned off, so no address a member types leaves this deployment.",
      docs: "OPERATIONS.md",
    },
    {
      id: "commerce",
      title: "Paid marketplace listings are still paid",
      // Only ever not-ready in one situation, and it is the one nothing else
      // reports: a commercial module gated installs here before and this
      // server booted without it. The open build, which never had one, is
      // ready by construction — free is what it sells.
      state: facts.commerceState === "missing" ? "notReady" : "ready",
      detail:
        facts.commerceState === "missing"
          ? "A commercial module has gated marketplace installs on this deployment, and none is loaded now (SIMITLESS_COMMERCIAL_SERVER). Every install is refused until it is restored — or, if retiring it is deliberate, delete the platform_flags row 'commerce.installGate'."
          : facts.commerceState === "active"
            ? "A commercial module gates marketplace installs."
            : "No commercial module has ever gated installs here, so every listing is free.",
      docs: "OPERATIONS.md",
    },
    {
      id: "rateLimits",
      title: "Rate limits suit a launch rather than a test box",
      // On by default, so this is never "not ready" — but the numbers are a
      // judgement about expected traffic, which is not the server's to make.
      state: "decide",
      detail: `${facts.signupRatePerHour} sign-ups/hour/IP, ${facts.workspaceRatePerHour} workspaces/hour/IP, ${facts.publicRatePerMinute} public requests/minute/IP. Confirm rather than assume.`,
      docs: "OPERATIONS.md",
    },
  ];
}

/** How ready, in one line — for a boot log and a heading. */
export function readinessSummary(checks: ReadinessCheck[]): {
  ready: number;
  notReady: number;
  decide: number;
  blocking: string[];
} {
  const of = (state: ReadinessState) => checks.filter((check) => check.state === state);
  return {
    ready: of("ready").length,
    notReady: of("notReady").length,
    decide: of("decide").length,
    blocking: of("notReady").map((check) => check.id),
  };
}
