import http from "node:http";

/**
 * B59 — a GeoIP service, for the provider spec.
 *
 * What it is: one endpoint that answers `{country_code, latitude, longitude}`
 * for an address, in one of the shapes real services use. That is the whole
 * contract `@simitless/geoip-http` speaks, so a round trip against this
 * exercises the plugin, its registration, and the sign-in path that consumes
 * it — rather than a stubbed `fetch` proving only that the parser parses.
 *
 * What it deliberately is not: a geolocation database. Every sign-in in the
 * suite arrives from 127.0.0.1, which no real service could place, so the
 * answer is driven by `/__geoip/next` instead: a test says where the next
 * lookup should land, and the platform behaves as if the address were there.
 * That is a fixture for the CONSUMER, and it is why the impossible-travel
 * arithmetic is unit-tested rather than staged through here.
 */

const PORT = 5559;

/** Where the next lookup lands. `null` means "the service knows nothing". */
let next = { country_code: "FR", latitude: 48.8566, longitude: 2.3522 };

const server = http.createServer((request, response) => {
  const url = new URL(request.url ?? "/", `http://localhost:${PORT}`);

  // B169 — the road router too, in OSRM's shape: a straight line called 12 km
  // and a quarter of an hour, so a test knows it from a measured distance.
  if (url.pathname.startsWith("/route/")) {
    const points = url.pathname
      .split("/")
      .at(-1)
      .split(";")
      .map((point) => point.split(",").map(Number));
    response.writeHead(200, { "content-type": "application/json" });
    response.end(
      JSON.stringify({
        code: "Ok",
        routes: [{ distance: 12_000, duration: 900, geometry: { coordinates: points } }],
      }),
    );
    return;
  }

  if (url.pathname === "/__geoip/next" && request.method === "POST") {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
    });
    request.on("end", () => {
      next = body.trim() === "" || body.trim() === "null" ? null : JSON.parse(body);
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ ok: true }));
    });
    return;
  }

  if (url.pathname === "/health") {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ ok: true }));
    return;
  }

  if (url.pathname.startsWith("/lookup/")) {
    if (!next) {
      // A service that cannot place an address answers 404, and the provider
      // has to read that as "unknown" rather than as an error worth raising.
      response.writeHead(404);
      response.end("{}");
      return;
    }
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify(next));
    return;
  }

  response.writeHead(404);
  response.end("{}");
});

server.listen(PORT, () => console.log(`[geoip-double] listening on ${PORT}`));
