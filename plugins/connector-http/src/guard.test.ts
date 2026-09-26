import http from "node:http";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  BlockedDestinationError,
  createSafeFetch,
  guardedLookup,
  isBlockedHostname,
  isBlockedIp,
  resolvePublicAddress,
  safeFetch,
  type ResolveAll,
} from "./guard";

describe("isBlockedIp — IPv4", () => {
  const blocked: [string, string][] = [
    ["0.0.0.0", "0/8 this-network"],
    ["0.255.255.255", "0/8 upper edge"],
    ["10.0.0.0", "10/8"],
    ["10.255.255.255", "10/8 upper edge"],
    ["100.64.0.0", "CGNAT lower edge"],
    ["100.127.255.255", "CGNAT upper edge"],
    ["127.0.0.1", "loopback"],
    ["127.255.255.254", "loopback, not just .1"],
    ["169.254.169.254", "cloud metadata"],
    ["169.254.0.1", "link-local"],
    ["172.16.0.0", "172.16/12 lower edge"],
    ["172.31.255.255", "172.16/12 upper edge"],
    ["192.0.0.1", "192.0.0/24 IETF assignments"],
    ["192.0.0.255", "192.0.0/24 upper edge"],
    ["192.168.0.1", "192.168/16"],
    ["198.18.0.0", "198.18/15 benchmarking lower edge"],
    ["198.19.255.255", "198.18/15 upper edge"],
    ["224.0.0.1", "multicast"],
    ["239.255.255.255", "multicast upper edge"],
    ["240.0.0.1", "240/4 reserved"],
    ["255.255.255.255", "broadcast"],
  ];
  it.each(blocked)("blocks %s (%s)", (ip) => {
    expect(isBlockedIp(ip)).toBe(true);
  });

  const allowed: [string, string][] = [
    ["8.8.8.8", "public"],
    ["1.1.1.1", "public"],
    ["9.255.255.255", "just below 10/8"],
    ["11.0.0.0", "just above 10/8"],
    ["100.63.255.255", "just below CGNAT"],
    ["100.128.0.0", "just above CGNAT"],
    ["172.15.255.255", "just below 172.16/12"],
    ["172.32.0.0", "just above 172.16/12"],
    ["192.0.1.0", "just above 192.0.0/24"],
    ["192.167.255.255", "just below 192.168/16"],
    ["198.17.255.255", "just below 198.18/15"],
    ["198.20.0.0", "just above 198.18/15"],
    ["203.0.113.10", "documentation range, routable nowhere internal"],
    ["223.255.255.255", "just below multicast"],
  ];
  it.each(allowed)("allows %s (%s)", (ip) => {
    expect(isBlockedIp(ip)).toBe(false);
  });
});

describe("isBlockedIp — IPv6", () => {
  const blocked: [string, string][] = [
    ["::", "unspecified"],
    ["::1", "loopback"],
    ["0:0:0:0:0:0:0:1", "loopback, uncompressed"],
    ["::127.0.0.1", "v4-compatible (deprecated) loopback"],
    ["::8.8.8.8", "v4-compatible is refused wholesale"],
    ["::ffff:127.0.0.1", "v4-mapped loopback"],
    ["::ffff:7f00:1", "v4-mapped loopback in hex"],
    ["::ffff:169.254.169.254", "v4-mapped metadata"],
    ["::ffff:10.0.0.1", "v4-mapped private"],
    ["::ffff:0:127.0.0.1", "v4-translated loopback"],
    ["64:ff9b::7f00:1", "NAT64 to loopback"],
    ["64:ff9b::169.254.169.254", "NAT64 to metadata"],
    ["64:ff9b:1::1", "local-use NAT64 /48"],
    ["2002:7f00:1::", "6to4 wrapping loopback"],
    ["2002:a9fe:a9fe::1", "6to4 wrapping metadata"],
    ["2002:c0a8:101::1", "6to4 wrapping 192.168.1.1"],
    ["2001::1", "Teredo"],
    ["2001:0:4136:e378:8000:63bf:3fff:fdd2", "Teredo, full form"],
    ["fc00::1", "unique-local"],
    ["fd12:3456::1", "unique-local fd"],
    ["fe80::1", "link-local"],
    ["fe80::1%eth0", "link-local with zone"],
    ["febf::1", "link-local upper edge"],
    ["fec0::1", "site-local (deprecated)"],
    ["ff02::1", "multicast"],
    ["100::1", "discard-only"],
    ["1234::1", "outside 2000::/3"],
    ["4000::1", "outside 2000::/3"],
  ];
  it.each(blocked)("blocks %s (%s)", (ip) => {
    expect(isBlockedIp(ip)).toBe(true);
  });

  const allowed: [string, string][] = [
    ["2606:4700:4700::1111", "public"],
    ["2a00:1450:4007:80e::200e", "public"],
    ["::ffff:8.8.8.8", "v4-mapped public"],
    ["64:ff9b::808:808", "NAT64 to a public v4 — how DNS64 hosts reach everything"],
    ["64:ff9b::8.8.8.8", "NAT64, dotted tail"],
    ["2002:808:808::1", "6to4 wrapping a public v4"],
    ["2001:4860::8888", "2001:: outside the Teredo /32"],
    ["3fff:ffff::1", "top of 2000::/3"],
  ];
  it.each(allowed)("allows %s (%s)", (ip) => {
    expect(isBlockedIp(ip)).toBe(false);
  });

  it("refuses anything that is not an IP at all", () => {
    for (const value of ["", "not-an-ip", "127.1", "0x7f.0.0.1", "2130706433", "[::1]"]) {
      expect(isBlockedIp(value), value).toBe(true);
    }
  });
});

describe("isBlockedHostname", () => {
  it("refuses the names that only ever mean this machine or its network", () => {
    for (const name of [
      "localhost",
      "LOCALHOST",
      "localhost.",
      "a.localhost",
      "metadata.google.internal",
      "printer.local",
    ]) {
      expect(isBlockedHostname(name), name).toBe(true);
    }
  });
  it("leaves ordinary names to the address check", () => {
    for (const name of ["example.com", "localhost.example.com", "internal.example.com"]) {
      expect(isBlockedHostname(name), name).toBe(false);
    }
  });
});

/** A resolver scripted per name — stands in for DNS an attacker controls. */
function scripted(answers: Record<string, string[]>): ResolveAll {
  return async (hostname) => {
    const list = answers[hostname];
    if (!list) throw Object.assign(new Error(`ENOTFOUND ${hostname}`), { code: "ENOTFOUND" });
    return list.map((address) => ({ address, family: address.includes(":") ? 6 : 4 }));
  };
}

function lookupOnce(
  lookup: ReturnType<typeof guardedLookup>,
  hostname: string,
  all: boolean,
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    lookup(hostname, { all }, (error: Error | null, address: unknown) =>
      error ? reject(error) : resolve(address),
    );
  });
}

describe("guardedLookup — the check at connect time", () => {
  const lookup = guardedLookup({
    resolveAll: scripted({
      "public.test": ["93.184.216.34"],
      "rebind.test": ["127.0.0.1"],
      "mixed.test": ["93.184.216.34", "10.0.0.1"],
      "mapped.test": ["::ffff:169.254.169.254"],
    }),
  });

  it("hands back exactly the addresses it checked", async () => {
    await expect(lookupOnce(lookup, "public.test", false)).resolves.toBe("93.184.216.34");
    await expect(lookupOnce(lookup, "public.test", true)).resolves.toEqual([
      { address: "93.184.216.34", family: 4 },
    ]);
  });

  it("refuses a name whose answer is private — whatever it said earlier", async () => {
    await expect(lookupOnce(lookup, "rebind.test", false)).rejects.toBeInstanceOf(
      BlockedDestinationError,
    );
    await expect(lookupOnce(lookup, "mapped.test", true)).rejects.toBeInstanceOf(
      BlockedDestinationError,
    );
  });

  it("refuses a name that mixes a public and a private answer", async () => {
    await expect(lookupOnce(lookup, "mixed.test", true)).rejects.toThrow(/private address/);
  });

  it("refuses reserved names without resolving them", async () => {
    await expect(lookupOnce(lookup, "localhost", false)).rejects.toThrow(/not allowed/);
  });

  it("reports an unresolvable name as a resolution failure, not a refusal", async () => {
    const error = await lookupOnce(lookup, "nowhere.test", false).catch(
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(BlockedDestinationError);
  });
});

describe("resolvePublicAddress (the SMTP pin)", () => {
  const policy = {
    resolveAll: scripted({ "mail.test": ["93.184.216.34"], "evil.test": ["169.254.169.254"] }),
  };
  it("returns a literal to connect to", async () => {
    await expect(resolvePublicAddress("mail.test", policy)).resolves.toBe("93.184.216.34");
    await expect(resolvePublicAddress("8.8.8.8", policy)).resolves.toBe("8.8.8.8");
  });
  it("refuses private answers, private literals and reserved names", async () => {
    await expect(resolvePublicAddress("evil.test", policy)).rejects.toBeInstanceOf(
      BlockedDestinationError,
    );
    await expect(resolvePublicAddress("10.1.2.3", policy)).rejects.toBeInstanceOf(
      BlockedDestinationError,
    );
    await expect(resolvePublicAddress("[::1]", policy)).rejects.toBeInstanceOf(
      BlockedDestinationError,
    );
    await expect(resolvePublicAddress("smtp.localhost", policy)).rejects.toBeInstanceOf(
      BlockedDestinationError,
    );
  });
});

/**
 * The client end to end, against a real server on loopback. The production
 * guard refuses loopback on principle, so these tests use a policy in which
 * 127.0.0.1 *alone* counts as public and "internal.test" resolves to
 * 127.0.0.2, which stays blocked — close enough to the real thing that a
 * redirect to it is the same hop the guard has to catch in production.
 */
describe("createSafeFetch", () => {
  let server: http.Server;
  let port = 0;
  const seen: { path: string; method: string; authorization?: string; body: string }[] = [];

  beforeAll(async () => {
    server = http.createServer((request, response) => {
      let body = "";
      request.on("data", (chunk) => {
        body += chunk;
      });
      request.on("end", () => {
        seen.push({
          path: request.url ?? "",
          method: request.method ?? "",
          authorization: request.headers.authorization,
          body,
        });
        const url = request.url ?? "/";
        if (url === "/ok") return response.end("hello");
        if (url === "/gzip") {
          response.setHeader("content-encoding", "gzip");
          return response.end(gzipSync("unzipped"));
        }
        if (url === "/big") return response.end("x".repeat(2048));
        if (url === "/to-internal") {
          response.writeHead(302, { location: `http://internal.test:${port}/ok` });
          return response.end();
        }
        if (url === "/to-literal") {
          response.writeHead(302, { location: "http://169.254.169.254/latest/meta-data/" });
          return response.end();
        }
        if (url === "/to-other-host") {
          response.writeHead(302, { location: `http://other.test:${port}/ok` });
          return response.end();
        }
        if (url === "/see-other") {
          response.writeHead(303, { location: "/ok" });
          return response.end();
        }
        if (url === "/temporary") {
          response.writeHead(307, { location: "/ok" });
          return response.end();
        }
        if (url === "/loop") {
          response.writeHead(302, { location: "/loop" });
          return response.end();
        }
        if (url === "/fail") {
          response.writeHead(500);
          return response.end("upstream stack trace");
        }
        response.writeHead(404);
        response.end();
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  const fetchVia = createSafeFetch({
    resolveAll: scripted({
      "public.test": ["127.0.0.1"],
      "other.test": ["127.0.0.1"],
      "internal.test": ["127.0.0.2"],
    }),
    isBlocked: (ip) => ip !== "127.0.0.1" && (ip === "127.0.0.2" || isBlockedIp(ip)),
  });
  const at = (path: string, host = "public.test") => `http://${host}:${port}${path}`;

  it("fetches through the guarded lookup", async () => {
    const response = await fetchVia(at("/ok"));
    expect(response).toMatchObject({ status: 200, ok: true, text: "hello" });
  });

  it("decompresses, and caps the body after decompression", async () => {
    expect((await fetchVia(at("/gzip"))).text).toBe("unzipped");
    await expect(fetchVia(at("/big"), { maxBytes: 1024 })).rejects.toThrow(/exceeds/);
  });

  it("refuses a redirect to a name that resolves privately", async () => {
    await expect(fetchVia(at("/to-internal"))).rejects.toBeInstanceOf(BlockedDestinationError);
  });

  it("refuses a redirect to a private literal before connecting", async () => {
    await expect(fetchVia(at("/to-literal"))).rejects.toThrow(/not allowed/);
  });

  it("refuses a first hop that resolves privately, with no pre-check needed", async () => {
    await expect(fetchVia(at("/ok", "internal.test"))).rejects.toBeInstanceOf(
      BlockedDestinationError,
    );
  });

  it("drops credentials on a cross-host redirect and keeps them on the same host", async () => {
    seen.length = 0;
    await fetchVia(at("/to-other-host"), { headers: { authorization: "Bearer secret" } });
    expect(seen.map((hit) => [hit.path, hit.authorization])).toEqual([
      ["/to-other-host", "Bearer secret"],
      ["/ok", undefined],
    ]);
  });

  it("turns a 303'd POST into a GET, and keeps a 307'd POST a POST", async () => {
    seen.length = 0;
    await fetchVia(at("/see-other"), { method: "POST", body: "{}" });
    await fetchVia(at("/temporary"), { method: "POST", body: "{}" });
    expect(seen.map((hit) => `${hit.method} ${hit.path} ${hit.body}`)).toEqual([
      "POST /see-other {}",
      "GET /ok ",
      "POST /temporary {}",
      "POST /ok {}",
    ]);
  });

  it("stops following redirects at the cap, and at zero when told to", async () => {
    await expect(fetchVia(at("/loop"))).rejects.toThrow(/too many redirects/);
    await expect(fetchVia(at("/see-other"), { maxRedirects: 0 })).rejects.toThrow(/not followed/);
  });

  it("returns a non-2xx answer rather than throwing, so the caller decides what to show", async () => {
    const response = await fetchVia(at("/fail"));
    expect(response).toMatchObject({ status: 500, ok: false, text: "upstream stack trace" });
  });

  it("can skip the body when only the status matters", async () => {
    expect((await fetchVia(at("/ok"), { readBody: false })).text).toBe("");
  });

  it("refuses non-http schemes and embedded credentials", async () => {
    await expect(fetchVia("file:///etc/passwd")).rejects.toThrow(/http/);
    await expect(fetchVia(`http://user:pass@public.test:${port}/ok`)).rejects.toThrow(
      /credentials/,
    );
  });

  it("names a timeout as one", async () => {
    const stall = http.createServer(() => {});
    await new Promise<void>((resolve) => stall.listen(0, "127.0.0.1", resolve));
    const stallPort = (stall.address() as AddressInfo).port;
    const error = await fetchVia(`http://public.test:${stallPort}/`, { timeoutMs: 200 }).catch(
      (caught: Error) => caught,
    );
    stall.closeAllConnections();
    await new Promise((resolve) => stall.close(resolve));
    expect((error as Error).name).toBe("TimeoutError");
  });

  it("lets an operator opt a destination out of the address check, and only that", async () => {
    const response = await fetchVia(at("/ok", "127.0.0.2"), { allowPrivate: true }).catch(
      (caught: Error) => caught,
    );
    // 127.0.0.2 is loopback on Linux, so this reaches the server; what matters
    // is that it was not refused by the guard.
    expect(response).not.toBeInstanceOf(BlockedDestinationError);
  });
});

describe("safeFetch with the production policy", () => {
  it("refuses loopback however it is spelled", async () => {
    for (const url of [
      "http://127.0.0.1/",
      "http://localhost/",
      "http://[::1]/",
      "http://[::ffff:127.0.0.1]/",
      "http://2130706433/", // decimal 127.0.0.1, normalised by the URL parser
      "http://0x7f.1/",
      "http://0.0.0.0/",
    ]) {
      await expect(safeFetch(url), url).rejects.toBeInstanceOf(BlockedDestinationError);
    }
  });
});
