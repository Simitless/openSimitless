import { z } from "zod";

/**
 * B42 — the manifest of a runtime-installable ("external") plugin.
 *
 * The trust model decides the shape, so it is worth stating before the
 * fields: the server never fetches this document and never executes anything
 * it names. The installing admin's browser fetches the manifest URL (a plugin
 * author opts into installability by serving it with open CORS) and posts the
 * document here; the server validates the SHAPE and stores it as data. The
 * only power a stored manifest has is to offer extra view kinds whose pages
 * load in members' browsers, inside a sandboxed iframe that is handed the
 * records the member could already see. Third-party code therefore runs
 * exactly where a sandbox actually exists — the browser — and the API server
 * keeps its build-time-only plugin registry (backlog #11's server half,
 * deliberately unchanged).
 *
 * URL scheme: http(s) only, checked here; anything stricter is left to the
 * browser, which already refuses an http frame inside an https page (mixed
 * content) — duplicating that rule would only break local development
 * against a localhost plugin.
 */

const urlSchema = z
  .string()
  .max(2000)
  .refine((value) => {
    try {
      const parsed = new URL(value);
      return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch {
      return false;
    }
  }, "must be an absolute http(s) URL");

const kindSchema = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]{0,31}$/, "lowercase letters, digits and dashes");

/** One view the plugin offers; `kind` is namespaced by the manifest name. */
export const externalViewSchema = z.object({
  kind: kindSchema,
  name: z.string().min(1).max(60),
  /** The page the host renders in a sandboxed iframe. */
  url: urlSchema,
  /**
   * P2 — this view asks to WRITE records, not only draw them.
   *
   * Declared per view rather than per plugin because a plugin usually has
   * one editable surface and several read-only ones, and the narrower claim
   * is the one an admin can actually weigh. It is a *request*: the host
   * refuses a write from a view whose manifest entry did not declare it, so
   * a page cannot quietly acquire the power by asking at runtime — the
   * capability is checked at the boundary against the snapshot the admin
   * reviewed, never taken from the message.
   *
   * A granted write still carries only the member's own authority: it goes
   * through the same client call the built-in views use, so field ACL, data
   * quality rules, period locks, aggregate invariants and quotas all apply
   * exactly as they would to a hand edit.
   */
  write: z.boolean().optional(),
});

/**
 * P2 — an alternative EDITOR for a built-in field kind, not a new kind.
 *
 * The distinction is the whole design. A genuinely new field kind would need
 * server-side parsing and validation, and server-side extension stays
 * build-time (see above) — so an "external field kind" could only ever be an
 * unvalidated blob, which is worse than not having it. A widget instead
 * replaces the *input* for a kind the server already understands: a colour
 * wheel over `text`, a signature pad over `text`, a map picker over `json`.
 * What is stored is the base kind's value, validated by the base kind's
 * plugin, so the record stays readable by every other surface — exports,
 * formulas, the API, and the platform after the plugin is uninstalled.
 */
export const externalWidgetSchema = z.object({
  kind: kindSchema,
  name: z.string().min(1).max(60),
  url: urlSchema,
  /** The built-in field kinds this widget can stand in for. */
  for: z.array(kindSchema).min(1).max(20),
});

export const externalPluginManifestSchema = z.object({
  /**
   * Reverse-DNS-ish identity (`com.example.timeline`) — unique per workspace,
   * and the namespace under which the plugin's view kinds live, so two
   * plugins can both ship a "timeline" without colliding.
   */
  name: z
    .string()
    .regex(/^[a-z0-9][a-z0-9.-]{1,63}$/, "lowercase letters, digits, dots and dashes"),
  version: z.string().min(1).max(32),
  displayName: z.string().min(1).max(60),
  description: z.string().max(500).optional(),
  /**
   * P1 required at least one view. P2 added widgets, and a widgets-only
   * plugin is a perfectly reasonable thing to ship — so the floor moved from
   * "one view" to "one of anything". That cross-field rule lives in
   * `manifestOffersSomething` rather than in a `.refine` here, because this
   * schema is also rendered into the OpenAPI document and a ZodEffects
   * wrapper would erase the object shape the document publishes.
   */
  views: z.array(externalViewSchema).max(10).default([]),
  widgets: z.array(externalWidgetSchema).max(10).default([]),
});

/**
 * A manifest that offers neither a view nor a widget installs nothing. It is
 * inert rather than dangerous, but accepting it would put a row in the
 * plugins list that can never do anything, which reads as a broken install.
 */
export const manifestOffersSomething = (manifest: ExternalPluginManifest): boolean =>
  manifest.views.length > 0 || manifest.widgets.length > 0;

export type ExternalPluginManifest = z.infer<typeof externalPluginManifestSchema>;
export type ExternalView = z.infer<typeof externalViewSchema>;
export type ExternalWidget = z.infer<typeof externalWidgetSchema>;

/**
 * The view kind a perspective stores for an external view. Prefixed so the
 * client can tell "render the iframe host" from "look up the built-in
 * registry" without a second source of truth, and namespaced by manifest so
 * an uninstall breaks only its own perspectives (they fall back to a
 * "plugin missing" notice, not another plugin's view).
 */
export const externalViewKind = (manifestName: string, viewKind: string): string =>
  `ext:${manifestName}:${viewKind}`;

/** Parse a stored `ext:` view kind back into its parts, or null. */
export function parseExternalViewKind(
  kind: string,
): { manifestName: string; viewKind: string } | null {
  if (!kind.startsWith("ext:")) return null;
  const rest = kind.slice(4);
  const separator = rest.lastIndexOf(":");
  if (separator <= 0 || separator === rest.length - 1) return null;
  return { manifestName: rest.slice(0, separator), viewKind: rest.slice(separator + 1) };
}

/**
 * The same namespacing for widgets, stored in a field's config as
 * `widget: "ext:<manifest>:<widget>"`. Deliberately the identical grammar:
 * one parser, and a reader who has met one has met both. A field whose
 * widget names an uninstalled plugin falls back to the base kind's own
 * input — the value was always the base kind's, so nothing is unreadable.
 */
export const externalWidgetKind = externalViewKind;
export const parseExternalWidgetKind = parseExternalViewKind;
