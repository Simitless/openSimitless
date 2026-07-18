import type { PluginManifest, PluginRegistry } from "@simitless/plugin-sdk";

/**
 * Commercial server extension point (M47). The open build is a no-op. A pro
 * build sets `SIMITLESS_COMMERCIAL_SERVER` to a module path whose default
 * export is a PluginManifest (or an array of them) — extra field types,
 * exporters, workflow actions… — loaded and registered at boot without
 * forking the platform. Server code runs under tsx (no bundler), so this
 * uses a dynamic import rather than a build-time alias.
 */
export async function loadCommercialPlugins(registry: PluginRegistry): Promise<void> {
  const modulePath = process.env.SIMITLESS_COMMERCIAL_SERVER;
  if (!modulePath) return;
  try {
    const mod = (await import(modulePath)) as {
      default?: PluginManifest | PluginManifest[];
      commercialServerPlugins?: PluginManifest[];
    };
    const manifests = mod.commercialServerPlugins ?? mod.default ?? [];
    for (const manifest of Array.isArray(manifests) ? manifests : [manifests]) {
      registry.register(manifest);
    }
    console.log(`[commercial] loaded server plugins from ${modulePath}`);
  } catch (error) {
    console.error(`[commercial] failed to load ${modulePath}:`, error);
  }
}
