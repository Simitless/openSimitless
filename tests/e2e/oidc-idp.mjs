import crypto from "node:crypto";
import http from "node:http";

/**
 * B6 — a minimal OIDC identity provider, for the SSO spec.
 *
 * What it is: discovery, authorize, token, JWKS and userinfo — enough for
 * Better Auth's genericOAuth to complete a real code exchange against a real
 * RS256-signed id_token, over HTTP on a fixed local port. Every sign-in is
 * the same directory user, because what the spec proves is the FLOW (button →
 * IdP → callback → session → same account on the next sign-in), not a
 * directory.
 *
 * What it deliberately is not: a conformant IdP. It skips client-secret and
 * PKCE *verification* (it accepts what arrives; the platform side still sends
 * everything a real IdP would check), never shows a login page (authorize
 * redirects straight back, the way an IdP behaves when its own session
 * already exists — which is the enterprise SSO experience being bought), and
 * holds codes in memory. A conformance harness would prove the IdP; this
 * proves us.
 */

const PORT = 5556;
const ISSUER = `http://localhost:${PORT}`;
const USER = {
  sub: "idp-user-1",
  email: "idp-user@example.test",
  email_verified: true,
  name: "IdP User",
};

const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const KID = "e2e-test-key";

const b64url = (data) =>
  Buffer.from(data).toString("base64").replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");

function signIdToken({ audience, nonce, authTime }) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT", kid: KID }));
  const payload = b64url(
    JSON.stringify({
      iss: ISSUER,
      aud: audience,
      iat: now,
      exp: now + 300,
      ...(nonce ? { nonce } : {}),
      // B61 — REQUIRED once `max_age` is requested (OIDC Core §3.1.2.1), and
      // the claim the platform checks to tell a real re-authentication from a
      // silent round trip through an IdP session that already existed.
      ...(authTime ? { auth_time: authTime } : {}),
      ...USER,
    }),
  );
  const signature = crypto
    .sign("RSA-SHA256", Buffer.from(`${header}.${payload}`), privateKey)
    .toString("base64")
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
  return `${header}.${payload}.${signature}`;
}

/** B61 — the last authorization request's parameters, for assertions. */
let lastAuthorize = { prompt: null, max_age: null };
/** B61 — how stale to claim the IdP-side authentication is. */
let staleAuthBySeconds = 0;

/** code → what the token endpoint needs to mint the id_token. */
const codes = new Map();

const json = (response, body, status = 200) => {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
};

const server = http.createServer((request, response) => {
  const url = new URL(request.url, ISSUER);

  if (url.pathname === "/.well-known/openid-configuration") {
    return json(response, {
      issuer: ISSUER,
      authorization_endpoint: `${ISSUER}/authorize`,
      token_endpoint: `${ISSUER}/token`,
      jwks_uri: `${ISSUER}/jwks`,
      userinfo_endpoint: `${ISSUER}/userinfo`,
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code"],
      subject_types_supported: ["public"],
      id_token_signing_alg_values_supported: ["RS256"],
      scopes_supported: ["openid", "profile", "email"],
      token_endpoint_auth_methods_supported: ["client_secret_post", "client_secret_basic"],
    });
  }

  if (url.pathname === "/authorize") {
    const redirectUri = url.searchParams.get("redirect_uri");
    if (!redirectUri) return json(response, { error: "missing redirect_uri" }, 400);
    const code = crypto.randomUUID();
    // B61 — what the last authorization request asked for, so a spec can
    // assert that `prompt=login` and `max_age=0` were really sent rather than
    // taking the platform's word for it.
    lastAuthorize = {
      prompt: url.searchParams.get("prompt"),
      max_age: url.searchParams.get("max_age"),
    };
    codes.set(code, {
      audience: url.searchParams.get("client_id") ?? "",
      nonce: url.searchParams.get("nonce") ?? undefined,
      // A `max_age` request means "tell me when they last authenticated". This
      // double always re-authenticates, so that moment is now — unless a spec
      // has asked it to pretend otherwise, to prove the staleness check bites.
      authTime:
        url.searchParams.get("max_age") === null
          ? undefined
          : Math.floor(Date.now() / 1000) - staleAuthBySeconds,
    });
    const target = new URL(redirectUri);
    target.searchParams.set("code", code);
    const state = url.searchParams.get("state");
    if (state) target.searchParams.set("state", state);
    response.writeHead(302, { Location: target.toString() });
    return response.end();
  }

  if (url.pathname === "/token" && request.method === "POST") {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
    });
    request.on("end", () => {
      const params = new URLSearchParams(body);
      const grant = codes.get(params.get("code"));
      if (!grant) return json(response, { error: "invalid_grant" }, 400);
      codes.delete(params.get("code"));
      json(response, {
        access_token: crypto.randomUUID(),
        token_type: "bearer",
        expires_in: 3600,
        scope: "openid profile email",
        id_token: signIdToken(grant),
      });
    });
    return;
  }

  // B61 control surface. Not part of any OIDC profile: it exists so a spec
  // can assert what the platform ASKED for, and can make the IdP claim a
  // stale authentication to prove the freshness check bites.
  if (url.pathname === "/__last") return json(response, lastAuthorize);
  if (url.pathname === "/__stale" && request.method === "POST") {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
    });
    request.on("end", () => {
      staleAuthBySeconds = Number(JSON.parse(body || "{}").seconds ?? 0) || 0;
      json(response, { ok: true, staleAuthBySeconds });
    });
    return;
  }

  if (url.pathname === "/jwks") {
    const jwk = publicKey.export({ format: "jwk" });
    return json(response, { keys: [{ ...jwk, kid: KID, alg: "RS256", use: "sig" }] });
  }

  if (url.pathname === "/userinfo") {
    return json(response, USER);
  }

  json(response, { error: "not found" }, 404);
});

server.listen(PORT, () => console.log(`[oidc-idp] listening on ${ISSUER}`));
