import { describe, expect, it } from "vitest";
import { addressAfterDelete, deleteAppQuestion } from "./deleteAppQuestion";

describe("what is asked before an app is deleted", () => {
  it("with no custom domain, what it always asked", () => {
    expect(deleteAppQuestion("CRM", [])).toBe(
      'Really delete "CRM" and ALL of its data? This cannot be undone.',
    );
  });

  it("names the one domain that will stop working", () => {
    const question = deleteAppQuestion("CRM", ["crm.acme.com"]);
    expect(question).toContain("crm.acme.com");
    expect(question).toContain("will stop working");
    expect(question).toMatch(/^Really delete "CRM"/);
    expect(question).toMatch(/This cannot be undone\.$/);
  });

  it("names every one of several, one to a line", () => {
    const question = deleteAppQuestion("CRM", ["crm.acme.com", "help.acme.com", "acme.example"]);
    expect(question).toContain("\ncrm.acme.com\nhelp.acme.com\nacme.example\n");
    expect(question).toMatch(/This cannot be undone\.$/);
  });

  it("does not read as 'there are none' when the list could not be read", () => {
    const question = deleteAppQuestion("CRM", undefined);
    expect(question).toContain("Any custom domain that opens it");
    expect(question).not.toBe(deleteAppQuestion("CRM", []));
  });
});

describe("where the browser goes once the app is deleted", () => {
  const platform = "https://app.example.test";

  it("to the workspace on the platform, from a domain that opened the app", () => {
    expect(addressAfterDelete({ appId: "app_1" }, "app_1", platform, "ws_1")).toBe(
      "https://app.example.test/w/ws_1",
    );
    // However the platform's address was written down.
    expect(addressAfterDelete({ appId: "app_1" }, "app_1", `${platform}/`, "ws_1")).toBe(
      "https://app.example.test/w/ws_1",
    );
  });

  it("nowhere, on the platform's own host", () => {
    expect(addressAfterDelete(null, "app_1", platform, "ws_1")).toBeNull();
    expect(addressAfterDelete(undefined, "app_1", platform, "ws_1")).toBeNull();
  });

  it("nowhere, from a domain that outlives the app: the workspace's, or another app's", () => {
    expect(addressAfterDelete({ appId: null }, "app_1", platform, "ws_1")).toBeNull();
    expect(addressAfterDelete({ appId: "app_2" }, "app_1", platform, "ws_1")).toBeNull();
  });

  it("nowhere, with no platform address to go to", () => {
    expect(addressAfterDelete({ appId: "app_1" }, "app_1", undefined, "ws_1")).toBeNull();
    expect(addressAfterDelete({ appId: "app_1" }, "app_1", "", "ws_1")).toBeNull();
  });
});
