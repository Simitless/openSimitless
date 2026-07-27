import type { ReactNode } from "react";
import type { ClientPluginManifest } from "@simitless/plugin-sdk/client";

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
