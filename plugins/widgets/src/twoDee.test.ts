import { describe, expect, it } from "vitest";
import { heatmapData, sankeyData } from "./twoDee";

describe("heatmapData", () => {
  it("builds dense axes from sparse combinations", () => {
    // Only 3 of the 4 possible cells exist — the axes must still carry both
    // values of each dimension, or the missing cell collapses the grid.
    const data = heatmapData([
      { key: "Mon", key2: "open", value: 4 },
      { key: "Mon", key2: "done", value: 2 },
      { key: "Tue", key2: "done", value: 7 },
    ]);
    expect(data.xKeys).toEqual(["Mon", "Tue"]);
    expect(data.yKeys).toEqual(["open", "done"]);
    expect(data.cells).toEqual([
      [0, 0, 4],
      [0, 1, 2],
      [1, 1, 7],
    ]);
    expect(data.max).toBe(7);
  });

  it("keeps a zero ceiling honest on empty rows", () => {
    const data = heatmapData([]);
    expect(data).toEqual({ xKeys: [], yKeys: [], cells: [], max: 0 });
  });

  it("preserves the server's key order rather than re-sorting", () => {
    // The endpoint orders buckets; re-sorting here would silently override
    // a chronological order with a lexical one.
    const data = heatmapData([
      { key: "2026-02", key2: "b", value: 1 },
      { key: "2026-01", key2: "a", value: 1 },
    ]);
    expect(data.xKeys).toEqual(["2026-02", "2026-01"]);
  });
});

describe("sankeyData", () => {
  it("links each combination with its aggregated value", () => {
    const data = sankeyData([
      { key: "web", key2: "won", value: 3 },
      { key: "web", key2: "lost", value: 1 },
      { key: "referral", key2: "won", value: 5 },
    ]);
    expect(data.nodes.map((node) => node.name)).toEqual(["web", "won​", "lost​", "referral"]);
    expect(data.links).toEqual([
      { source: "web", target: "won​", value: 3 },
      { source: "web", target: "lost​", value: 1 },
      { source: "referral", target: "won​", value: 5 },
    ]);
  });

  it("keeps a value that appears in both dimensions as two nodes", () => {
    // Two boolean fields both answer "yes": same label on both sides. As one
    // node that is a self-loop, which ECharts' sankey layout refuses with a
    // throw — the collision has to be broken in the names themselves.
    const data = sankeyData([{ key: "yes", key2: "yes", value: 2 }]);
    expect(data.nodes).toHaveLength(2);
    const [link] = data.links;
    expect(link?.source).not.toBe(link?.target);
  });
});
