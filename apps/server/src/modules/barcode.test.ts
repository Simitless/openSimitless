import { describe, expect, it } from "vitest";
import { barcodeSvg } from "./docTemplates";

describe("barcodeSvg (M27, legacy genBarcodeImage)", () => {
  it("renders a CODE128 SVG with bars and the human-readable text", () => {
    const svg = barcodeSvg("SKU-12345");
    expect(svg).not.toBeNull();
    expect(svg).toContain("<svg");
    expect(svg).toContain("<rect");
    expect(svg).toContain("SKU-12345");
  });

  it("returns null for unencodable input", () => {
    expect(barcodeSvg("")).toBeNull();
  });
});
