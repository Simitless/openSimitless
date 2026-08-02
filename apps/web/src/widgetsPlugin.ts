/**
 * Registers `@simitless/widgets` into the shared client registry.
 *
 * Imported only from the lazy-loaded dashboard modules
 * (`components/dashboardRender.tsx`, `pages/DashboardsPage.tsx`) rather than
 * the eagerly-loaded `plugins.ts`: the widgets package depends on echarts,
 * and every other client plugin is registered eagerly at app startup — doing
 * the same here would put echarts in the main bundle for every page, not
 * just the two that render a dashboard. A side-effect import runs once
 * regardless of how many modules import it (ES module semantics), so both
 * dashboard modules importing this file registers the widgets exactly once.
 */
import widgets from "@simitless/widgets/client";
import { clientRegistry } from "./plugins";

clientRegistry.register(widgets);
