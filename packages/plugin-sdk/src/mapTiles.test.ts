import { describe, expect, it } from "vitest";
import { OPENSTREETMAP, tileFor, tileUrl } from "./mapTiles";

/**
 * The projection a geo cell draws its thumbnail with. Known values rather than
 * a re-implementation of the formula in the assertions, which would only prove
 * the code agrees with itself.
 */
describe("slippy-map tiles (B73)", () => {
  it("puts a point in the tile the standard says it is in", () => {
    // Null Island at zoom 1 sits on the corner where all four tiles meet.
    expect(tileFor(0, 0, 1)).toMatchObject({ x: 1, y: 1, z: 1 });
    // Paris at zoom 15. n = 32768, so x = floor((2.3522 + 180) / 360 * n).
    const paris = tileFor(48.8566, 2.3522, 15);
    expect([paris.x, paris.y]).toEqual([16598, 11273]);
    // And zoom 0 is one tile for the whole world.
    expect(tileFor(-33.86, 151.2, 0)).toMatchObject({ x: 0, y: 0 });
  });

  it("says where in the tile the point sits, which is what places the marker", () => {
    const { offsetX, offsetY } = tileFor(48.8566, 2.3522, 15);
    for (const offset of [offsetX, offsetY]) {
      expect(offset).toBeGreaterThanOrEqual(0);
      expect(offset).toBeLessThan(1);
    }
    // A tile at zoom 15 is a few hundred metres across, so "centre of the
    // tile" would put the pin on a different street. Two nearby points must
    // land in the same tile at different offsets.
    const east = tileFor(48.8566, 2.3542, 15);
    expect([east.x, east.y]).toEqual([16598, 11273]);
    expect(east.offsetX).toBeGreaterThan(offsetX);
  });

  it("clamps into the grid instead of off it", () => {
    // The projection has no pole, and a tile index outside the grid is an
    // image that never loads. The first version clamped the *latitude* to a
    // rounded 85.05112878, one digit past the real limit, and returned y = -1.
    for (const lat of [90, -90, 1e9, Number.NaN]) {
      const tile = tileFor(lat, 0, 3);
      expect(Number.isFinite(tile.y)).toBe(true);
      expect(tile.y).toBeGreaterThanOrEqual(0);
      expect(tile.y).toBeLessThan(8);
    }
  });

  it("wraps a longitude that has gone round the world", () => {
    expect(tileFor(0, 190, 2).x).toBe(tileFor(0, -170, 2).x);
  });

  it("fills a template, including the subdomain slot some servers use", () => {
    expect(tileUrl(OPENSTREETMAP.url, 16600, 11273, 15)).toBe(
      "https://tile.openstreetmap.org/15/16600/11273.png",
    );
    expect(tileUrl("https://{s}.tiles.example/{z}/{x}/{y}@2x.png", 1, 2, 3)).toBe(
      "https://a.tiles.example/3/1/2@2x.png",
    );
  });
});
