import { describe, expect, it } from "vitest";
import { registry } from "../plugins";

describe("geoshape field (M28, legacy leaflet-draw)", () => {
  const plugin = registry.getFieldType("geoshape")!;
  const square = {
    type: "Polygon",
    coordinates: [
      [
        [2.3, 48.85],
        [2.4, 48.85],
        [2.4, 48.9],
        [2.3, 48.9],
      ],
    ],
  };

  it("accepts polygons and lines", () => {
    expect(plugin.validate(square as never, {}).ok).toBe(true);
    expect(
      plugin.validate(
        {
          type: "LineString",
          coordinates: [
            [2.3, 48.85],
            [2.4, 48.9],
          ],
        } as never,
        {},
      ).ok,
    ).toBe(true);
  });

  it("rejects malformed shapes", () => {
    expect(plugin.validate({ type: "Circle", coordinates: [] } as never, {}).ok).toBe(false);
    expect(
      plugin.validate(
        {
          type: "Polygon",
          coordinates: [
            [
              [2.3, 48.85],
              [2.4, 48.85],
            ],
          ],
        } as never,
        {},
      ).ok,
    ).toBe(false); // a polygon needs 3+ points
    expect(
      plugin.validate(
        {
          type: "LineString",
          coordinates: [
            [200, 48.85],
            [2.4, 48.9],
          ],
        } as never,
        {},
      ).ok,
    ).toBe(false); // lng out of range
  });

  it("round-trips through deserialize and toText", () => {
    const parsed = plugin.deserialize?.(JSON.stringify(square), {}, { zone: "UTC" });
    expect(plugin.validate(parsed as never, {}).ok).toBe(true);
    expect(plugin.toText?.(square as never, {}, { zone: "UTC" })).toBe("Polygon (4 pts)");
  });
});
