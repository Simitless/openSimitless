/**
 * Data-licence catalogue (legacy `app/licence`): the content licence an app or
 * a specific data type declares for its records. Purely descriptive — the id
 * string is stored in `config.licence` (app default) and `type.config.licence`
 * (per-type override); this module owns the labels, grouping and permissions
 * matrix shown in the picker and on records.
 */

export type LicenceGroup = "open" | "free" | "custom";

export interface Licence {
  id: string;
  label: string;
  group: LicenceGroup;
  /** Canonical text URL (deed), or null for the Simitless custom ones. */
  url: string | null;
  /** Permissions matrix (legacy table columns). */
  permissions: {
    attribution: boolean;
    commercial: boolean;
    modifications: boolean;
    /** ShareAlike / "contamination". */
    shareAlike: boolean;
    diffusion: boolean;
  };
}

const P = (
  attribution: boolean,
  commercial: boolean,
  modifications: boolean,
  shareAlike: boolean,
  diffusion: boolean,
): Licence["permissions"] => ({ attribution, commercial, modifications, shareAlike, diffusion });

/** The catalogue, in display order within each group. */
export const LICENCES: Licence[] = [
  // Open data — public-domain / government open data.
  {
    id: "public-domain",
    label: "Public Domain",
    group: "open",
    url: "https://en.wikipedia.org/wiki/Public_domain",
    permissions: P(false, true, true, false, true),
  },
  {
    id: "open-licence",
    label: "Open Licence (Etalab)",
    group: "open",
    url: "https://www.etalab.gouv.fr/licence-ouverte-open-licence/",
    permissions: P(true, true, true, false, true),
  },
  {
    id: "cc0",
    label: "CC0 1.0",
    group: "open",
    url: "https://creativecommons.org/publicdomain/zero/1.0/",
    permissions: P(false, true, true, false, true),
  },

  // Free — balance dissemination with creator protection.
  {
    id: "cc-by",
    label: "CC BY 4.0",
    group: "free",
    url: "https://creativecommons.org/licenses/by/4.0/",
    permissions: P(true, true, true, false, true),
  },
  {
    id: "cc-by-sa",
    label: "CC BY-SA 4.0",
    group: "free",
    url: "https://creativecommons.org/licenses/by-sa/4.0/",
    permissions: P(true, true, true, true, true),
  },
  {
    id: "cc-by-nd",
    label: "CC BY-ND 4.0",
    group: "free",
    url: "https://creativecommons.org/licenses/by-nd/4.0/",
    permissions: P(true, true, false, false, true),
  },
  {
    id: "cc-by-nc",
    label: "CC BY-NC 4.0",
    group: "free",
    url: "https://creativecommons.org/licenses/by-nc/4.0/",
    permissions: P(true, false, true, false, true),
  },
  {
    id: "cc-by-nc-sa",
    label: "CC BY-NC-SA 4.0",
    group: "free",
    url: "https://creativecommons.org/licenses/by-nc-sa/4.0/",
    permissions: P(true, false, true, true, true),
  },
  {
    id: "cc-by-nc-nd",
    label: "CC BY-NC-ND 4.0",
    group: "free",
    url: "https://creativecommons.org/licenses/by-nc-nd/4.0/",
    permissions: P(true, false, false, false, true),
  },
  {
    id: "gfdl",
    label: "GNU Free Documentation License",
    group: "free",
    url: "https://www.gnu.org/licenses/fdl-1.3.html",
    permissions: P(true, true, true, true, true),
  },
  {
    id: "lal",
    label: "Free Art License (LAL)",
    group: "free",
    url: "https://artlibre.org/licence/lal/en/",
    permissions: P(true, true, true, true, true),
  },

  // Custom — restrictive, creator retains control.
  {
    id: "sdl",
    label: "Simitless Custom Authorisation (SDL)",
    group: "custom",
    url: null,
    permissions: P(true, true, false, false, false),
  },
  {
    id: "sdl-nc",
    label: "Simitless Custom Authorisation — Non-Commercial (SDL-NC)",
    group: "custom",
    url: null,
    permissions: P(true, false, false, false, false),
  },
];

export const LICENCE_GROUP_LABELS: Record<LicenceGroup, string> = {
  open: "Open data",
  free: "Free",
  custom: "Custom",
};

const BY_ID = new Map(LICENCES.map((licence) => [licence.id, licence]));

export function getLicence(id: string | null | undefined): Licence | null {
  return id ? (BY_ID.get(id) ?? null) : null;
}

/** The licence in force for a record: the type override wins over the app default. */
export function effectiveLicenceId(
  appLicence: string | null | undefined,
  typeLicence: string | null | undefined,
): string | null {
  return typeLicence ?? appLicence ?? null;
}

// ---------------------------------------------------------------------------
// Compatibility matrix (legacy `licences.js` mperm/compat/pperm), B25 P2.
// ---------------------------------------------------------------------------

interface LicenceCompat {
  /** Data under this licence may be re-published under these (legacy mperm). */
  relicensableTo: string[];
  /** Equivalent licences — either direction is fine (legacy compat). */
  equivalentTo: string[];
  /** Data under these licences may be pulled *into* this one (legacy pperm). */
  mayTakeFrom: string[];
}

/** Legacy codes mapped to catalogue ids (legacy also misspells gnufdl as gnudfl). */
export const LICENCE_COMPAT: Record<string, LicenceCompat> = {
  "public-domain": {
    relicensableTo: [
      "open-licence",
      "cc-by",
      "cc-by-nc",
      "cc-by-nc-nd",
      "cc-by-nd",
      "cc-by-nc-sa",
      "cc-by-sa",
      "gfdl",
      "lal",
      "sdl-nc",
    ],
    equivalentTo: ["cc0"],
    mayTakeFrom: [],
  },
  "open-licence": {
    relicensableTo: [
      "cc-by",
      "cc-by-nc",
      "cc-by-nc-nd",
      "cc-by-nd",
      "cc-by-nc-sa",
      "cc-by-sa",
      "gfdl",
      "lal",
      "sdl-nc",
    ],
    equivalentTo: ["cc-by"],
    mayTakeFrom: ["cc0"],
  },
  cc0: {
    relicensableTo: [
      "cc-by",
      "cc-by-nc",
      "cc-by-nc-nd",
      "cc-by-nd",
      "cc-by-nc-sa",
      "cc-by-sa",
      "gfdl",
      "lal",
      "sdl-nc",
    ],
    equivalentTo: ["public-domain"],
    mayTakeFrom: [],
  },
  "cc-by": {
    relicensableTo: [
      "cc-by-nc",
      "cc-by-nc-nd",
      "cc-by-nd",
      "cc-by-nc-sa",
      "cc-by-sa",
      "gfdl",
      "lal",
      "sdl-nc",
    ],
    equivalentTo: ["public-domain"],
    mayTakeFrom: ["cc0"],
  },
  "cc-by-nc": {
    relicensableTo: [
      "cc-by-nc",
      "cc-by-nc-nd",
      "cc-by-nd",
      "cc-by-nc-sa",
      "cc-by-sa",
      "gfdl",
      "lal",
      "sdl-nc",
    ],
    equivalentTo: [],
    mayTakeFrom: ["cc-by", "cc0", "open-licence"],
  },
  "cc-by-nc-nd": {
    relicensableTo: ["cc-by-nc-nd", "cc-by-nd", "cc-by-nc-sa", "cc-by-sa", "gfdl", "lal", "sdl-nc"],
    equivalentTo: [],
    mayTakeFrom: ["cc-by", "cc0", "cc-by-nc", "open-licence"],
  },
  "cc-by-nd": {
    relicensableTo: [
      "cc-by",
      "cc-by-nc",
      "cc-by-nc-nd",
      "cc-by-nc-sa",
      "cc-by-sa",
      "gfdl",
      "lal",
      "sdl-nc",
    ],
    equivalentTo: [],
    mayTakeFrom: ["cc-by", "open-licence", "cc0"],
  },
  "cc-by-nc-sa": {
    relicensableTo: [
      "cc-by",
      "cc-by-nc",
      "cc-by-nc-nd",
      "cc-by-nd",
      "cc-by-sa",
      "gfdl",
      "lal",
      "sdl-nc",
    ],
    equivalentTo: ["cc0"],
    mayTakeFrom: ["cc-by", "open-licence", "cc0"],
  },
  "cc-by-sa": {
    relicensableTo: [
      "cc-by",
      "cc-by-nc",
      "cc-by-nc-nd",
      "cc-by-nd",
      "cc-by-nc-sa",
      "gfdl",
      "lal",
      "sdl-nc",
    ],
    equivalentTo: ["cc0"],
    mayTakeFrom: ["cc-by", "open-licence", "cc0"],
  },
  gfdl: {
    relicensableTo: [
      "cc-by",
      "cc-by-nc",
      "cc-by-nc-nd",
      "cc-by-nd",
      "cc-by-nc-sa",
      "cc-by-sa",
      "lal",
      "sdl-nc",
    ],
    equivalentTo: ["cc-by-sa", "lal"],
    mayTakeFrom: ["cc-by", "open-licence", "cc0"],
  },
  lal: {
    relicensableTo: ["cc-by-nc", "cc-by-nc-nd", "cc-by-nd", "cc-by-nc-sa", "cc-by-sa", "sdl-nc"],
    equivalentTo: ["gfdl", "cc-by-sa"],
    mayTakeFrom: ["cc-by", "open-licence", "cc0"],
  },
  sdl: {
    relicensableTo: ["sdl-nc"],
    equivalentTo: [],
    mayTakeFrom: [
      "cc-by",
      "cc-by-nc",
      "cc-by-nc-nd",
      "cc-by-nd",
      "cc-by-nc-sa",
      "cc-by-sa",
      "gfdl",
      "lal",
    ],
  },
  "sdl-nc": {
    relicensableTo: [],
    equivalentTo: [],
    mayTakeFrom: [
      "cc-by",
      "cc-by-nc",
      "cc-by-nc-nd",
      "cc-by-nd",
      "cc-by-nc-sa",
      "cc-by-sa",
      "gfdl",
      "lal",
      "sdl",
    ],
  },
};

/** May data currently under `from` be (re)published under `to`? */
export function canRelicense(
  from: string | null | undefined,
  to: string | null | undefined,
): boolean {
  if (!from || !to || from === to) return true; // unknown side → nothing to check
  const compat = LICENCE_COMPAT[from];
  if (!compat) return true;
  return compat.relicensableTo.includes(to) || compat.equivalentTo.includes(to);
}

/**
 * Human warning when a table override would publish app-licensed data under
 * an incompatible licence; null when the combination is fine.
 */
export function relicenseWarning(
  appLicence: string | null | undefined,
  typeLicence: string | null | undefined,
): string | null {
  if (!appLicence || !typeLicence || canRelicense(appLicence, typeLicence)) return null;
  const from = getLicence(appLicence)?.label ?? appLicence;
  const to = getLicence(typeLicence)?.label ?? typeLicence;
  return `${from} data cannot normally be re-published under ${to} — make sure you hold the rights to relicense this table's records.`;
}
