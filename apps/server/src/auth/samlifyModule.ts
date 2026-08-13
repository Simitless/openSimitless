/**
 * B6 P3 — samlify, loaded and typed on our own terms.
 *
 * Two problems this file exists to solve, both found the hard way.
 *
 * **The types leak the DOM.** samlify's published declarations reach
 * `@xmldom/xmldom` and `xpath`, both of which open with
 * `/// <reference lib="dom" />`. That reference is not scoped to those
 * packages: it puts the whole DOM library into the *program*, so a Node
 * server that imports samlify starts accepting `window`, `document` and
 * `localStorage` as though they existed, and `BodyInit` quietly changes
 * meaning under every `fetch` in the codebase — which is how this was
 * noticed, when two unrelated storage modules stopped compiling the moment
 * the dependency was added. Nothing here ever writes `from "samlify"`, so
 * TypeScript never resolves the package and the leak never happens. The
 * interface below is a hand-written subset instead.
 *
 * (A `paths` mapping to a `.d.ts` also silences the leak and was tried
 * first. It breaks the app: `tsx` honours `paths` at RUNTIME too, so the
 * server loaded the declaration file as the module and got an empty object.
 * Worth knowing before someone reaches for it again.)
 *
 * **The package is CommonJS.** Neither ESM interop shape survives this
 * loader, so it is `createRequire`, which is unambiguous.
 *
 * The cost is that the interface has to stay honest — a samlify upgrade
 * changing these shapes will not be caught by the compiler. It is
 * deliberately tiny for that reason, and `saml-signin.spec.ts` exercises
 * every member against a real signing IdP, which is what actually holds it.
 */
import { createRequire } from "node:module";

export interface SamlBinding {
  Binding: string;
  Location: string;
}

export interface LoginResponseExtract {
  issuer?: string;
  nameID?: string;
  attributes?: Record<string, unknown>;
  conditions?: { notOnOrAfter?: string; notBefore?: string };
  response?: { id?: string; destination?: string };
  /** samlify exposes the assertion's own ID here on a successful parse. */
  assertionId?: string;
}

export interface ServiceProviderInstance {
  getMetadata(): string;
  createLoginRequest(
    idp: IdentityProviderInstance,
    binding: "redirect" | "post",
  ): { id: string; context: string };
  parseLoginResponse(
    idp: IdentityProviderInstance,
    binding: "redirect" | "post",
    request: { body: Record<string, unknown> },
  ): Promise<{ extract: LoginResponseExtract }>;
}

export interface IdentityProviderInstance {
  entityMeta: unknown;
}

interface SamlifyModule {
  ServiceProvider(options: {
    entityID: string;
    wantAssertionsSigned?: boolean;
    wantMessageSigned?: boolean;
    allowCreate?: boolean;
    assertionConsumerService?: SamlBinding[];
  }): ServiceProviderInstance;
  IdentityProvider(options: {
    entityID: string;
    signingCert?: string;
    singleSignOnService?: SamlBinding[];
  }): IdentityProviderInstance;
  setSchemaValidator(validator: { validate: (xml: string) => Promise<string> }): void;
  Constants: { namespace: { binding: { redirect: string; post: string } } };
}

const require = createRequire(import.meta.url);
const saml = require("samlify") as SamlifyModule;

/**
 * The XSD check samlify refuses to run without — it is what stops a malformed
 * document reaching the signature code at all.
 *
 * This is the **xmllint-compiled-to-WASM** validator, deliberately, and not
 * the more commonly cited `@authenio/samlify-xsd-schema-validator`: that one
 * shells out to a Java class it compiles at install time, so it needs a JDK
 * to install and a JRE to run. Adding a JVM to the server image for one
 * validation step is a large tax on a feature aimed at self-hosters. (It also
 * fails silently-ish: pnpm skips build scripts by default, so it installs
 * "fine" and then rejects every assertion with `ClassNotFoundException`, an
 * error that reads exactly like malformed XML and is not.)
 */
saml.setSchemaValidator(
  require("@authenio/samlify-node-xmllint") as { validate: (xml: string) => Promise<string> },
);

export { saml };
