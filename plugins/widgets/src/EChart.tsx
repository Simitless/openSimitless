import {
  BarChart,
  FunnelChart,
  GaugeChart,
  LineChart,
  PieChart,
  TreemapChart,
} from "echarts/charts";
import { GridComponent, LegendComponent, TooltipComponent } from "echarts/components";
import type { EChartsCoreOption } from "echarts/core";
import * as echarts from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import { useEffect, useRef, useState } from "react";

echarts.use([
  BarChart,
  LineChart,
  PieChart,
  FunnelChart,
  GaugeChart,
  TreemapChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  CanvasRenderer,
]);

/** Tracks the app's class-strategy dark mode (class on <html>). */
function useIsDark(): boolean {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  useEffect(() => {
    const observer = new MutationObserver(() =>
      setDark(document.documentElement.classList.contains("dark")),
    );
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);
  return dark;
}

/**
 * Thin Apache ECharts wrapper (M40): config-driven option in, chart out.
 * Re-initialises on option/theme change (cheap at dashboard scale) and
 * follows its container's size.
 *
 * Lives inside `@simitless/widgets` rather than the host app: echarts is a
 * heavy dependency, and only the `graph` widget needs it. The host imports
 * this package's `client.tsx` only from its own lazy-loaded dashboard
 * modules (`apps/web/src/widgetsPlugin.ts`), not the eagerly-loaded plugin
 * registry, so it never reaches the main bundle.
 */
export default function EChart({
  option,
  height = 220,
}: {
  option: EChartsCoreOption;
  height?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const dark = useIsDark();
  const serialized = JSON.stringify(option);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const chart = echarts.init(el, dark ? "dark" : undefined);
    chart.setOption(JSON.parse(serialized) as EChartsCoreOption);
    const resize = new ResizeObserver(() => chart.resize());
    resize.observe(el);
    return () => {
      resize.disconnect();
      chart.dispose();
    };
  }, [serialized, dark]);

  return <div ref={ref} style={{ height }} className="w-full" />;
}
