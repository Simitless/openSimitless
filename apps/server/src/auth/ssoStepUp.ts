import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { env } from "../config";
import type { OidcProvider } from "./oidcProvider";

/**
 * B61 — proving it is still you, to the identity provider.
 *
 * B57's step-up asks for a TOTP code or a password. An account that only ever
 * arrives through an IdP has neither, so the gate stood down for it — stated
 * at the time as a real gap, and this closes it: the deployment's own IdP is
 * asked to re-authenticate the person, and the answer is what counts as the
 * fresh proof.
 *
 * The whole difficulty is that an ordinary SSO round trip proves nothing. The
 * browser already has a session at the IdP, so a plain authorization request
 * bounces straight back without anybody typing anything — which is exactly the
 * enterprise experience B6 was built to buy, and exactly the wrong thing here.
 *
 * Two parameters fix that, and both are needed:
 *
 * - **`prompt=login`** asks the IdP to re-authenticate rather than reuse its
 *   session. An IdP may ignore it.
 * - **`max_age=0`** makes `auth_time` REQUIRED in the id_token (OIDC Core
 *   §3.1.2.1), which lets us *check* that the re-authentication happened
 *   instead of trusting that the request was honoured. Without this, an IdP
 *   that quietly ignores `prompt=login` would hand back a silent round trip
 *   and we would record it as somebody proving who they are.
 */

/** How fresh the IdP's own authentication has to be, in seconds. */
const MAX_AUTH_AGE_SECONDS = 300;
/** How long the round trip may take before its state is stale. */
const STATE_TTL_MS = 10 * 60_000;

export interface StepUpState {
  /** The session this proof will belong to. */
  sessionToken: string;
  /** Where to send the browser afterwards — a same-origin path. */
  returnTo: string;
  nonce: string;
  issuedAt: number;
}

/**
 * Where the browser may be sent back to.
 *
 * Same-origin paths only, and `//` is refused explicitly: `//evil.test` is a
 * protocol-relative URL that a browser reads as another origin, and it is the
 * classic way an open redirect hides inside a "path" check.
 */
export function safeReturnTo(value: string | undefined | null): string {
  const path = (value ?? "").trim();
  if (!path.startsWith("/") || path.startsWith("//")) return "/";
  return path;
}

function sign(payload: string): string {
  return createHmac("sha256", env.BETTER_AUTH_SECRET).update(payload).digest("base64url");
}

/** State is signed and carried, never stored: it has one use and a short life. */
export function encodeState(state: StepUpState): string {
  const payload = Buffer.from(JSON.stringify(state)).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function decodeState(raw: string, now = Date.now()): StepUpState | null {
  const [payload, signature] = raw.split(".");
  if (!payload || !signature) return null;
  const expected = sign(payload);
  // Constant-time, because a signature check that leaks its progress is a
  // signature check an attacker can walk one byte at a time.
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const state = JSON.parse(Buffer.from(payload, "base64url").toString()) as StepUpState;
    if (typeof state.issuedAt !== "number" || now - state.issuedAt > STATE_TTL_MS) return null;
    if (typeof state.sessionToken !== "string" || !state.sessionToken) return null;
    return state;
  } catch {
    return null;
  }
}

export function newNonce(): string {
  return randomBytes(24).toString("base64url");
}

/** OIDC discovery, fetched once per issuer and kept. */
const discoveries = new Map<string, Promise<Record<string, unknown> | null>>();

export async function discover(issuer: string): Promise<Record<string, unknown> | null> {
  const cached = discoveries.get(issuer);
  if (cached) return cached;
  const pending = fetch(`${issuer}/.well-known/openid-configuration`, {
    signal: AbortSignal.timeout(5_000),
  })
    .then((response) =>
      response.ok ? (response.json() as Promise<Record<string, unknown>>) : null,
    )
    .catch(() => {
      // A failed discovery must not be remembered as "this IdP has none".
      discoveries.delete(issuer);
      return null;
    });
  discoveries.set(issuer, pending);
  return pending;
}

/** The authorization request that asks for a genuine re-authentication. */
export function authorizeUrl(input: {
  authorizationEndpoint: string;
  provider: OidcProvider;
  redirectUri: string;
  state: string;
  nonce: string;
}): string {
  const url = new URL(input.authorizationEndpoint);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", input.provider.clientId);
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("scope", input.provider.scopes.join(" "));
  url.searchParams.set("state", input.state);
  url.searchParams.set("nonce", input.nonce);
  url.searchParams.set("prompt", "login");
  // Not redundant with `prompt=login`: this is what makes `auth_time` a
  // required claim, and therefore what makes the re-authentication checkable
  // rather than merely requested.
  url.searchParams.set("max_age", "0");
  return url.toString();
}

export interface ReauthClaims {
  subject: string;
  email: string | null;
}

/**
 * Verify the id_token as a *re-authentication*, not as a sign-in.
 *
 * Signature, issuer, audience and nonce are the ordinary checks. `auth_time`
 * is the one that matters here: it is the IdP stating when this person last
 * actually authenticated, and a value older than a few minutes means the
 * round trip reused a session instead of asking anybody anything.
 */
export async function verifyReauth(input: {
  idToken: string;
  issuer: string;
  jwksUri: string;
  clientId: string;
  nonce: string;
  now?: number;
}): Promise<ReauthClaims | null> {
  try {
    const jwks = createRemoteJWKSet(new URL(input.jwksUri));
    const { payload } = await jwtVerify(input.idToken, jwks, {
      issuer: input.issuer,
      audience: input.clientId,
    });
    if (payload.nonce !== input.nonce) return null;
    const authTime = payload.auth_time;
    if (typeof authTime !== "number") return null;
    const now = Math.floor((input.now ?? Date.now()) / 1000);
    // A future `auth_time` is clock skew, not a problem; a stale one is the
    // failure this whole flow exists to catch.
    if (now - authTime > MAX_AUTH_AGE_SECONDS) return null;
    if (typeof payload.sub !== "string" || !payload.sub) return null;
    return {
      subject: payload.sub,
      email: typeof payload.email === "string" ? payload.email : null,
    };
  } catch {
    return null;
  }
}
