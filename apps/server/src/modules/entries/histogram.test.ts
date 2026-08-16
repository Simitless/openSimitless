import { describe, expect, it } from "vitest";
import {
  binIndexOf,
  clampBins,
  DEFAULT_BINS,
  histogramAxis,
  histogramGrid,
  MAX_BINS,
} from "./histogram";

describe("clampBins", () => {
  it("defaults when the value is not a number", () => {
    for (const value of [undefined, null, "", "abc", Number.NaN]) {
      expect(clampBins(value)).toBe(DEFAULT_BINS);
    }
  });

  it("holds the readable range", () => {
    expect(clampBins(1)).toBe(2);
    expect(clampBins(7)).toBe(7);
    expect(clampBins(1000)).toBe(MAX_BINS);
  });
});

describe("histogramAxis", () => {
  it("splits a range into equal bins with readable labels", () => {
    const axis = histogramAxis(0, 100, 4);
    expect(axis.width).toBe(25);
    expect(axis.count).toBe(4);
    expect(axis.labels).toEqual(["0 – 25", "25 – 50", "50 – 75", "75 – 100"]);
  });

  it("ends the last bin exactly on the data's maximum", () => {
    // Accumulated width can drift past the max; the label must still read
    // as the real maximum rather than 99.99999999999999.
    const axis = histogramAxis(0, 1, 3);
    expect(axis.labels[2]?.endsWith("1")).toBe(true);
  });

  it("rounds edges to something a person reads", () => {
    const axis = histogramAxis(0, 1, 10);
    // 0.1-wide bins on floats would otherwise label "0.30000000000000004".
    expect(axis.labels[3]).toBe("0.3 – 0.4");
  });

  it("collapses to a single bin when every value is identical", () => {
    // The degenerate case: a zero range would be a division by zero, and a
    // single bin holding everything is also the honest picture.
    const axis = histogramAxis(42, 42, 10);
    expect(axis).toMatchObject({ width: 0, count: 1, labels: ["42"] });
  });

  it("survives a non-finite bound rather than producing a NaN axis", () => {
    expect(histogramAxis(Number.NaN, 10, 5).count).toBe(1);
  });
});

describe("binIndexOf", () => {
  const axis = histogramAxis(0, 100, 4);

  it("places values in their bin", () => {
    expect(binIndexOf(0, axis)).toBe(0);
    expect(binIndexOf(24.9, axis)).toBe(0);
    expect(binIndexOf(25, axis)).toBe(1);
    expect(binIndexOf(74, axis)).toBe(2);
  });

  it("keeps the MAXIMUM in the last bin", () => {
    // floor((100-0)/25) is 4 — one past the last bin — so the single
    // largest record would vanish from its own chart without the clamp.
    expect(binIndexOf(100, axis)).toBe(3);
  });

  it("never returns a negative index", () => {
    expect(binIndexOf(-5, axis)).toBe(0);
    expect(binIndexOf(Number.NaN, axis)).toBe(0);
  });

  it("puts everything in bin 0 when the axis collapsed", () => {
    const flat = histogramAxis(7, 7, 10);
    expect(binIndexOf(7, flat)).toBe(0);
  });
});

describe("histogramGrid", () => {
  const xAxis = histogramAxis(0, 10, 2);
  const yAxis = histogramAxis(0, 4, 2);

  it("emits every cell, in bin order, zero where nothing fell", () => {
    const cells = histogramGrid(xAxis, yAxis, [{ x: 1, y: 0, value: 3 }]);
    expect(cells).toEqual([
      { key: "0 – 5", key2: "0 – 2", value: 0 },
      { key: "0 – 5", key2: "2 – 4", value: 0 },
      { key: "5 – 10", key2: "0 – 2", value: 3 },
      { key: "5 – 10", key2: "2 – 4", value: 0 },
    ]);
  });

  it("keeps the y axis in bin order even when the data is sparse", () => {
    // The reason the grid is dense: first-seen ordering in the renderer would
    // otherwise put y bin 1 before y bin 0, because that is the order the
    // sparse rows introduce them in.
    const cells = histogramGrid(xAxis, yAxis, [
      { x: 0, y: 1, value: 2 },
      { x: 1, y: 0, value: 5 },
    ]);
    expect(cells.map((cell) => cell.key2)).toEqual(["0 – 2", "2 – 4", "0 – 2", "2 – 4"]);
  });

  it("stays a single cell when both axes collapsed", () => {
    const flat = histogramAxis(3, 3, 10);
    expect(histogramGrid(flat, flat, [{ x: 0, y: 0, value: 9 }])).toEqual([
      { key: "3", key2: "3", value: 9 },
    ]);
  });
});
