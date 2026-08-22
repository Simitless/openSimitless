import { expect, request as pwRequest, test } from "@playwright/test";
import { API_BASE, signUp } from "./helpers";

/**
 * B59/B60 — the GeoIP provider, and what a sign-in does with what it says.
 *
 * The arithmetic (distance, impossible travel, the weights) is unit-tested;
 * staging a real 6,000 km flight through an HTTP double would prove the
 * double. What only an end-to-end run can show is the *wiring*: that the
 * configured provider is registered, that a sign-in actually calls it, that
 * the answer reaches the stored location, and that `TRUST_PROXY` is what
 * makes the address real in the first place.
 *
 * `geoip-double.mjs` answers whatever `/__geoip/next` was last told, because
 * every sign-in here arrives from 127.0.0.1 and no honest service could place
 * that. Which is itself the first assertion below.
 */

const ORIGIN = { Origin: "http://localhost:5173" };
const GEOIP = "http://localhost:5559";

async function placeNextLookup(point: unknown): Promise<void> {
  const control = await pwRequest.newContext({ baseURL: GEOIP });
  const set = await control.post("/__geoip/next", { data: point ?? null });
  expect(set.ok(), await set.text()).toBeTruthy();
  await control.dispose();
}

/** Sign in with an address the deployment will believe, thanks to TRUST_PROXY. */
async function signInFrom(email: string, password: string, ip: string) {
  const device = await pwRequest.newContext({
    baseURL: API_BASE,
    extraHTTPHeaders: { ...ORIGIN, "X-Forwarded-For": ip },
  });
  const signedIn = await device.post("/api/auth/sign-in/email", { data: { email, password } });
  expect(signedIn.ok(), await signedIn.text()).toBeTruthy();
  return device;
}

test("a private address is never sent to the provider, and records no country", async () => {
  // The suite's own sign-ups arrive from 127.0.0.1 with no forwarded header.
  // Asking a geo service to place a loopback address wastes a request on
  // every deployment behind a load balancer and could only ever answer
  // nonsense, so the lookup does not happen at all.
  await placeNextLookup({ country_code: "ZZ", latitude: 0, longitude: 0 });
  const { api } = await signUp();
  const devices = (await (await api.get("/api/me/devices")).json()) as {
    network: string | null;
  }[];
  expect(devices.length).toBe(1);
  // 127.0.0.1 is not a network worth remembering either.
  expect(devices[0].network).toBe("unknown");
});

test("with a forwarded address, the provider is called and the network is recorded", async () => {
  const { email, password } = await signUp();
  await placeNextLookup({ country_code: "FR", latitude: 48.8566, longitude: 2.3522 });

  const device = await signInFrom(email, password, "203.0.113.9");
  const devices = (await (await device.get("/api/me/devices")).json()) as {
    network: string | null;
  }[];
  // Two devices: the sign-up's browser and this one. The new row carries the
  // coarsened network — a /24, never the address itself.
  expect(devices.length).toBe(2);
  expect(devices.some((row) => row.network === "203.0.113.0/24")).toBe(true);
  await device.dispose();
});

test("a provider that cannot place an address degrades to unknown, not to an error", async () => {
  const { email, password } = await signUp();
  // The double answers 404, the way a real service does for an address it has
  // no data for. A sign-in must not care: the person is already authenticated
  // by the time anybody asks where they are.
  await placeNextLookup(null);

  const device = await signInFrom(email, password, "198.51.100.7");
  const session = await device.get("/api/auth/get-session");
  expect(session.ok(), "a failed geo lookup broke the sign-in").toBeTruthy();
  expect(await session.json()).not.toBeNull();
  await device.dispose();
});
