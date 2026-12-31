import { describe, expect, it } from "vitest";
import { roadFrom, routeUrl } from "./roadRoute";

describe("routeUrl", () => {
  const [paris, lyon] = [
    { lat: 48.85, lng: 2.35 },
    { lat: 45.76, lng: 4.83 },
  ];
  it("puts longitude first, as OSRM reads it", () => {
    expect(routeUrl("https://router.test/driving/{from};{to}?overview=full", paris, lyon)).toBe(
      "https://router.test/driving/2.35,48.85;4.83,45.76?overview=full",
    );
  });
  it("is off when empty", () => expect(routeUrl(" ", paris, lyon)).toBeNull());
});

describe("roadFrom", () => {
  it("reads metres, seconds and a line", () => {
    expect(
      roadFrom({
        routes: [
          {
            distance: 12_500,
            duration: 900,
            geometry: {
              coordinates: [
                [2, 48],
                [3, 49],
              ],
            },
          },
        ],
      }),
    ).toEqual({
      km: 12.5,
      minutes: 15,
      line: [
        [48, 2],
        [49, 3],
      ],
    });
  });
  it.each([null, {}, { routes: [] }, { routes: [{ distance: 1, duration: 1 }] }])(
    "answers nothing for %j",
    (payload) => expect(roadFrom(payload)).toBeNull(),
  );
});
