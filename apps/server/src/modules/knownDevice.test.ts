import { describe, expect, it } from "vitest";
import { describeDevice, networkOf, signInDecision } from "./knownDevice";

describe("signInDecision", () => {
  it("recognises a browser whose cookie names a device we know", () => {
    expect(signInDecision({ cookieDeviceId: "dev_1", knownDeviceIds: ["dev_1", "dev_2"] })).toEqual(
      {
        recognised: true,
        notify: false,
      },
    );
  });

  it("records the first device of an account silently", () => {
    // Emailing "a new device signed in" seconds after somebody creates their
    // account is how a warning gets trained into noise.
    expect(signInDecision({ cookieDeviceId: null, knownDeviceIds: [] })).toEqual({
      recognised: false,
      notify: false,
    });
  });

  it("tells the owner about every later stranger", () => {
    expect(signInDecision({ cookieDeviceId: null, knownDeviceIds: ["dev_1"] })).toEqual({
      recognised: false,
      notify: true,
    });
  });

  it("does not trust a cookie naming a device this account does not have", () => {
    // Somebody else's device cookie, or one this account has since forgotten.
    expect(signInDecision({ cookieDeviceId: "dev_stranger", knownDeviceIds: ["dev_1"] })).toEqual({
      recognised: false,
      notify: true,
    });
  });
});

describe("describeDevice", () => {
  it("names the browser and the platform, for a person reading an email", () => {
    expect(
      describeDevice(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
      ),
    ).toBe("Chrome on macOS");
    expect(describeDevice("Mozilla/5.0 (Windows NT 10.0) Gecko/20100101 Firefox/127.0")).toBe(
      "Firefox on Windows",
    );
  });

  it("prefers the specific browser over the engine it reports", () => {
    // Every Chromium browser claims Safari, and Edge claims Chrome. Checking
    // in the wrong order labels half the world "Safari".
    expect(
      describeDevice("Mozilla/5.0 (Windows NT 10.0) Chrome/126.0 Safari/537.36 Edg/126.0"),
    ).toBe("Edge on Windows");
    expect(
      describeDevice(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Version/17.0 Safari/604.1",
      ),
    ).toBe("Safari on iOS");
  });

  it("says so plainly when it has nothing to go on", () => {
    expect(describeDevice("")).toBe("an unknown browser");
    expect(describeDevice(null)).toBe("an unknown browser");
    expect(describeDevice("curl/8.4.0")).toBe("a browser");
  });
});

describe("networkOf", () => {
  it("coarsens IPv4 to a /24 and IPv6 to a /48", () => {
    expect(networkOf("203.0.113.42")).toBe("203.0.113.0/24");
    expect(networkOf("2001:db8:1234:5678::1")).toBe("2001:db8:1234::/48");
  });

  it("refuses to invent a network, so two unknowns never compare equal", () => {
    expect(networkOf(null)).toBeNull();
    expect(networkOf("")).toBeNull();
    expect(networkOf("not-an-address")).toBeNull();
    expect(networkOf("999.1.1.1")).toBeNull();
  });

  it("does not call loopback a network", () => {
    // A same-host request is now honestly 127.0.0.1 rather than absent, and
    // every local sign-in sharing one "network" would be a signal of nothing.
    expect(networkOf("127.0.0.1")).toBeNull();
    expect(networkOf("::1")).toBeNull();
    expect(networkOf("::ffff:127.0.0.1")).toBeNull();
    expect(networkOf("10.1.2.3")).toBe("10.1.2.0/24");
  });
});
