import crypto from "node:crypto";
import http from "node:http";
import * as saml from "samlify";
import * as schemaValidator from "@authenio/samlify-node-xmllint";

/**
 * B6 P3 — a minimal SAML 2.0 identity provider that really signs, for the
 * SSO spec.
 *
 * What it is: an SSO endpoint that takes the SP's AuthnRequest, mints an
 * assertion for a fixed directory user, **signs it with a real key**, and
 * auto-posts it back to the ACS. The signature is the whole point — a double
 * that returned unsigned XML would let a broken SP pass, which is exactly the
 * failure worth catching, since accepting an unsigned assertion is an
 * authentication bypass.
 *
 * The certificate is generated at startup and served at /cert so the API
 * process can be configured with it, which is why `playwright.config.ts`
 * starts this before the servers and reads the PEM from here.
 *
 * What it deliberately is not: a conformant IdP. It never shows a login page
 * (it responds as an IdP does when its own session already exists — the
 * enterprise SSO experience being bought), does not verify the SP's request
 * signature, and issues the same subject every time. What the spec proves is
 * the flow and the verification on OUR side, not the IdP.
 *
 * `/replay` hands back the last Response verbatim, so the spec can post the
 * same signed assertion a second time and watch it be refused. Replay is the
 * one attack a correct signature does nothing about, so it is the one the
 * double has to make testable.
 */

saml.setSchemaValidator(schemaValidator);

const PORT = 5557;
const ISSUER = `http://localhost:${PORT}/metadata`;
const SUBJECT = "saml-user@example.test";

/**
 * A self-signed certificate for the IdP's signing key. Generated per run: the
 * suite is the only consumer, and a key checked into the repository is a key
 * somebody eventually uses somewhere real.
 */
function selfSignedCert() {
  const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  // node:crypto cannot mint an X.509 certificate, and samlify wants one. The
  // DER below is assembled by hand: a v1 certificate is a short, fixed
  // structure around the public key, and hand-rolling it here avoids adding
  // a certificate library to the test tree for one file.
  const spki = publicKey.export({ type: "spki", format: "der" });
  const der = buildCertificate(spki, privateKey);
  return {
    privateKeyPem: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
    certPem: `-----BEGIN CERTIFICATE-----\n${der
      .toString("base64")
      .replace(/(.{64})/g, "$1\n")
      .trimEnd()}\n-----END CERTIFICATE-----\n`,
  };
}

/** Minimal DER helpers — enough for a v1 X.509 certificate and no more. */
const tlv = (tag, body) => {
  const length =
    body.length < 0x80
      ? Buffer.from([body.length])
      : (() => {
          const bytes = [];
          let remaining = body.length;
          while (remaining > 0) {
            bytes.unshift(remaining & 0xff);
            remaining >>= 8;
          }
          return Buffer.from([0x80 | bytes.length, ...bytes]);
        })();
  return Buffer.concat([Buffer.from([tag]), length, body]);
};
const seq = (...parts) => tlv(0x30, Buffer.concat(parts));
const set = (...parts) => tlv(0x31, Buffer.concat(parts));
const oid = (hex) => tlv(0x06, Buffer.from(hex, "hex"));
const int = (value) => tlv(0x02, Buffer.from(value, "hex"));
const utf8 = (value) => tlv(0x0c, Buffer.from(value, "utf8"));
const utcTime = (date) =>
  tlv(0x17, Buffer.from(`${date.toISOString().replace(/[-:T]/g, "").slice(2, 14)}Z`, "ascii"));
const bitString = (body) => tlv(0x03, Buffer.concat([Buffer.from([0x00]), body]));

function buildCertificate(spkiDer, privateKey) {
  // sha256WithRSAEncryption, and commonName — the only two OIDs needed.
  const sigAlg = seq(oid("2a864886f70d01010b"), tlv(0x05, Buffer.alloc(0)));
  const name = seq(set(seq(oid("550403"), utf8("simitless-e2e-idp"))));
  const validity = seq(
    utcTime(new Date(Date.now() - 86_400_000)),
    utcTime(new Date(Date.now() + 365 * 86_400_000)),
  );
  const tbs = seq(int("01"), sigAlg, name, validity, name, spkiDer);
  const signature = crypto.sign("sha256", tbs, privateKey);
  return seq(tbs, sigAlg, bitString(signature));
}

const { privateKeyPem, certPem } = selfSignedCert();
const certBody = certPem.replace(/-----(BEGIN|END) CERTIFICATE-----/g, "").replace(/\s+/g, "");

const idp = saml.IdentityProvider({
  entityID: ISSUER,
  privateKey: privateKeyPem,
  signingCert: certPem,
  isAssertionEncrypted: false,
  singleSignOnService: [
    {
      Binding: saml.Constants.namespace.binding.redirect,
      Location: `http://localhost:${PORT}/sso`,
    },
  ],
  /**
   * samlify's own response template, deliberately: the first attempt here
   * hand-wrote one to put the address in an ADFS-style claim, and the XSD
   * validator refused it — a template missing `AuthnStatement` is not a valid
   * assertion. Rather than keep a hand-rolled document that only *looks*
   * right, the double emits what samlify emits and the address rides in the
   * NameID. Which of NameID or attribute an address is read from is pure
   * logic and is pinned exhaustively in `samlProvider.test.ts`; what only an
   * end-to-end run can prove is the signature, the session and the replay
   * refusal, and those are what this double is here for.
   */
});

/** The SP as the IdP sees it — entity id and ACS come from the environment. */
const ACS = process.env.SAML_E2E_ACS ?? "http://localhost:3001/api/auth/saml/acs";
const sp = saml.ServiceProvider({
  entityID: ACS,
  assertionConsumerService: [{ Binding: saml.Constants.namespace.binding.post, Location: ACS }],
});

/** The last Response minted, so `/replay` can post it a second time. */
let lastResponse = null;

async function mintResponse() {
  const { context } = await idp.createLoginResponse(
    sp,
    // No parsed request: this IdP is IdP-initiated as far as the SP is
    // concerned, which every real IdP also supports and which keeps the
    // double from having to parse the redirect binding's deflated query.
    null,
    "post",
    { email: SUBJECT },
    (template) => ({
      id: `_${crypto.randomUUID()}`,
      context: template
        .replace(/\{ID\}/g, `_${crypto.randomUUID()}`)
        .replace(/\{AssertionID\}/g, `_${crypto.randomUUID()}`)
        .replace(/\{Issuer\}/g, ISSUER)
        .replace(/\{Destination\}/g, ACS)
        .replace(/\{SubjectRecipient\}/g, ACS)
        .replace(/\{Audience\}/g, ACS)
        .replace(/\{InResponseTo\}/g, "_e2e")
        .replace(/\{StatusCode\}/g, "urn:oasis:names:tc:SAML:2.0:status:Success")
        .replace(/\{NameIDFormat\}/g, "urn:oasis:names:tc:SAML:2.0:nameid-format:emailAddress")
        .replace(/\{NameID\}/g, SUBJECT)
        // Every real IdP emits one, and an assertion carrying no statement
        // at all is a document no SP has reason to accept — the XSD
        // validator refuses it before the signature is ever checked.
        .replace(
          /\{AuthnStatement\}/g,
          `<saml:AuthnStatement AuthnInstant="${new Date().toISOString()}" SessionIndex="_${crypto.randomUUID()}"><saml:AuthnContext><saml:AuthnContextClassRef>urn:oasis:names:tc:SAML:2.0:ac:classes:PasswordProtectedTransport</saml:AuthnContextClassRef></saml:AuthnContext></saml:AuthnStatement>`,
        )
        .replace(/\{AttributeStatement\}/g, "")
        .replace(/\{IssueInstant\}/g, new Date().toISOString())
        .replace(/\{ConditionsNotBefore\}/g, new Date(Date.now() - 60_000).toISOString())
        .replace(/\{ConditionsNotOnOrAfter\}/g, new Date(Date.now() + 300_000).toISOString())
        .replace(
          /\{SubjectConfirmationDataNotOnOrAfter\}/g,
          new Date(Date.now() + 300_000).toISOString(),
        ),
    }),
  );
  lastResponse = context;
  return context;
}

/** The auto-posting form a real IdP returns to the browser. */
const postForm = (samlResponse) =>
  '<!doctype html><meta charset="utf-8"><body onload="document.forms[0].submit()">' +
  `<form method="post" action="${ACS}">` +
  `<input type="hidden" name="SAMLResponse" value="${samlResponse.replace(/"/g, "&quot;")}">` +
  "<noscript><button type='submit'>Continue</button></noscript>" +
  "</form></body>";

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://localhost:${PORT}`);
  try {
    if (url.pathname === "/cert") {
      response.writeHead(200, { "content-type": "text/plain" });
      response.end(certBody);
      return;
    }
    if (url.pathname === "/entity-id") {
      response.writeHead(200, { "content-type": "text/plain" });
      response.end(ISSUER);
      return;
    }
    // Readiness: Playwright polls this before starting the API servers, which
    // need the certificate above in their environment.
    if (url.pathname === "/health") {
      response.writeHead(200, { "content-type": "text/plain" });
      response.end("ok");
      return;
    }
    if (url.pathname === "/sso") {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end(postForm(await mintResponse()));
      return;
    }
    if (url.pathname === "/replay") {
      // Deliberately does NOT mint a new one: the same signed bytes again.
      const body = lastResponse ?? (await mintResponse());
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end(postForm(body));
      return;
    }
    response.writeHead(404, { "content-type": "text/plain" });
    response.end("not found");
  } catch (cause) {
    response.writeHead(500, { "content-type": "text/plain" });
    response.end(String(cause));
  }
});

server.listen(PORT, () => {
  process.stdout.write(`[saml-idp] listening on http://localhost:${PORT}\n`);
});
