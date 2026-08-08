import { describe, expect, it } from "vitest";
import { configuredSocialProviders } from "./socialProviders";

/**
 * What counts as a configured provider.
 *
 * The question this answers is not "does Better Auth do OAuth" — it does — but
 * whether a portal ever shows a button it cannot honour. A half-set pair is the
 * realistic failure: somebody pastes the client id into the deployment console,
 * goes to fetch the secret, and gets interrupted. The portal must look exactly
 * as it did before they started.
 */

describe("configuredSocialProviders", () => {
  it("offers nothing when nothing is configured", () => {
    // The default for every deployment that has not asked for this, including
    // every existing one.
    expect(configuredSocialProviders({})).toEqual({});
    expect(configuredSocialProviders({ GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "" })).toEqual(
      {},
    );
  });

  it("needs both halves of a pair", () => {
    expect(configuredSocialProviders({ GOOGLE_CLIENT_ID: "id" })).toEqual({});
    expect(configuredSocialProviders({ GOOGLE_CLIENT_SECRET: "secret" })).toEqual({});
  });

  it("treats whitespace as unset, because a console does", () => {
    expect(
      configuredSocialProviders({ GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "  " }),
    ).toEqual({});
  });

  it("offers each provider whose pair is complete, and only those", () => {
    expect(
      configuredSocialProviders({
        GOOGLE_CLIENT_ID: "g-id",
        GOOGLE_CLIENT_SECRET: "g-secret",
        GITHUB_CLIENT_ID: "h-id",
      }),
    ).toEqual({ google: { clientId: "g-id", clientSecret: "g-secret" } });

    expect(
      configuredSocialProviders({
        GOOGLE_CLIENT_ID: "g-id",
        GOOGLE_CLIENT_SECRET: "g-secret",
        GITHUB_CLIENT_ID: "h-id",
        GITHUB_CLIENT_SECRET: "h-secret",
      }),
    ).toEqual({
      google: { clientId: "g-id", clientSecret: "g-secret" },
      github: { clientId: "h-id", clientSecret: "h-secret" },
    });
  });

  it("trims what it passes on", () => {
    // A trailing newline from a copy-paste is invisible in a console and fatal
    // in an Authorization header.
    expect(
      configuredSocialProviders({
        GITHUB_CLIENT_ID: " h-id\n",
        GITHUB_CLIENT_SECRET: "h-secret ",
      }),
    ).toEqual({ github: { clientId: "h-id", clientSecret: "h-secret" } });
  });
});
