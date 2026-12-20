import type { ClientPluginManifest } from "@simitless/plugin-sdk/client";
import type { ReactNode } from "react";

/**
 * Commercial extension point (build-time composition, M47). The open-source
 * build resolves THIS stub — no branded UI, no proprietary plugins. A pro
 * build points the `@commercial` Vite alias at its own module (via env
 * `SIMITLESS_COMMERCIAL_WEB`) to inject a branded landing and extra client
 * plugins, without forking the platform. Keeping the imports here means the
 * rest of the app never references the closed repo directly.
 */

/** Extra client plugin manifests (field types, views, exporters UI…). */
export const commercialClientPlugins: ClientPluginManifest[] = [];

/** Branded landing that replaces the open `/welcome` when present. */
export const CommercialLanding: (() => ReactNode) | null = null;

/**
 * A section the commercial build adds to every workspace's settings — its
 * plan, billing details and invoices. Rendered for every member: what the
 * workspace pays for explains why a write was refused, and the component
 * itself asks the server what the viewer may change (`workspace.billing`).
 * The open build has no billing, so nothing renders.
 */
export const CommercialWorkspaceSettings: ((props: { workspaceId: string }) => ReactNode) | null =
  null;

/**
 * The brand's mark and name, wherever the app shows its own: the header of
 * every signed-in page and the public pages' chrome. The open build shows a
 * deliberately generic placeholder (`components/Wordmark.tsx`) because a
 * registered logo has no place in an AGPL repo; a pro build supplies the real
 * one here. `size` is the height in pixels the caller has room for — a
 * wordmark is wider than it is tall, so width is the component's to choose.
 */
export const CommercialWordmark: ((props: { size?: number }) => ReactNode) | null = null;

/**
 * What a deployment counts about its visitors, said where the platform
 * promises it counts nothing: `/your-data` ("No analytics") and the default
 * privacy policy's Cookies section. The open build counts nothing, so its
 * sentence stays as strong as it is true. The hosted build counts visits to
 * its own landing page, and a promise that is false on one deployment would
 * make a careful reader discount every other claim on the page. `title` and
 * `body` read as one of /your-data's "Where the seams are" cards: what is
 * counted, by what, and where it goes.
 */
export const CommercialVisitCounting: { title: string; body: string } | null = null;
