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

function signIdToken({ audience, nonce }) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT", kid: KID }));
  const payload = b64url(
    JSON.stringify({
      iss: ISSUER,
      aud: audience,
      iat: now,
      exp: now + 300,
      ...(nonce ? { nonce } : {}),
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
    codes.set(code, {
      audience: url.searchParams.get("client_id") ?? "",
      nonce: url.searchParams.get("nonce") ?? undefined,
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
