import { describe, expect, it } from "vitest";
import { CONTINUITY, withCounting } from "./YourDataPage";

const oneHost = (items: { title: string; body: string }[]) =>
  items.find((item) => item.title.startsWith("Your browser talks to one host"))?.body ?? "";

describe("the one-host promise on /your-data", () => {
  it("says no analytics at all where nothing is counted", () => {
    expect(oneHost(withCounting(CONTINUITY, null))).toMatch(
      /^No analytics, no font CDN, no avatar service\./,
    );
  });

  it("narrows to the app where the deployment counts visits", () => {
    const counting = { title: "The landing counts its visits", body: "Cookieless." };
    expect(oneHost(withCounting(CONTINUITY, counting))).toMatch(
      /^No analytics inside the app, no font CDN, no avatar service\./,
    );
  });

  it("leaves no placeholder in any promise", () => {
    for (const item of withCounting(CONTINUITY, null)) expect(item.body).not.toContain("{");
  });
});
