import { describe, expect, it } from "vitest";
import { groupPins, kmBetween, layersOf, type Pin, placesAround } from "./places";

const pin = (id: string, lat: number, lng: number): Pin => ({
  id,
  label: id,
  lat,
  lng,
  color: null,
  typeId: "t",
  colour: "#000000",
});
const paris = pin("Paris", 48.8566, 2.3522);
const lille = pin("Lille", 50.6292, 3.0573);
const lyon = pin("Lyon", 45.764, 4.8357);

describe("kmBetween", () => {
  it("knows how far Lyon is, and that here is here", () => {
    expect(kmBetween(paris, lyon)).toBeGreaterThan(390);
    expect(kmBetween(paris, lyon)).toBeLessThan(393);
    expect(kmBetween(paris, paris)).toBe(0);
  });
  it("crosses the date line the short way", () => {
    expect(kmBetween({ lat: 0, lng: 179.5 }, { lat: 0, lng: -179.5 })).toBeLessThan(112);
  });
});

it("placesAround keeps what is inside, nearest first", () => {
  expect(placesAround([lyon, lille, paris], paris, 250).map((found) => found.pin.id)).toEqual([
    "Paris",
    "Lille",
  ]);
});

describe("groupPins", () => {
  const toPixel = ({ lat, lng }: { lat: number; lng: number }) => ({ x: lng * 10, y: lat * 10 });
  it("puts together what would overlap, at their middle", () => {
    const groups = groupPins([pin("a", 1, 1), pin("b", 3, 3), pin("c", 9, 9)], toPixel, 50);
    expect(groups.map((group) => group.pins.map((member) => member.id))).toEqual([
      ["a", "b"],
      ["c"],
    ]);
    expect(groups[0]).toMatchObject({ lat: 2, lng: 2 });
  });
});

it("layersOf drops what is not a whole layer", () => {
  expect(layersOf({})).toEqual([]);
  expect(layersOf({ layers: [null, { typeId: "a" }, { typeId: "a", fieldId: "b" }] })).toEqual([
    { typeId: "a", fieldId: "b" },
  ]);
});
