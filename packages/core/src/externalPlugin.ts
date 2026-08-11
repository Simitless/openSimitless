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

/** One view the plugin offers; `kind` is namespaced by the manifest name. */
export const externalViewSchema = z.object({
  kind: z.string().regex(/^[a-z0-9][a-z0-9-]{0,31}$/, "lowercase letters, digits and dashes"),
  name: z.string().min(1).max(60),
  /** The page the host renders in a sandboxed iframe. */
  url: urlSchema,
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
  views: z.array(externalViewSchema).min(1).max(10),
});

export type ExternalPluginManifest = z.infer<typeof externalPluginManifestSchema>;
export type ExternalView = z.infer<typeof externalViewSchema>;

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
