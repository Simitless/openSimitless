import { describe, expect, it } from "vitest";
import { newId } from "@simitless/core";
import { inboundHookOf, mapPayload, valueAtPath } from "./inboundHooks";

const emailField = newId("type");
const nameField = newId("type");

describe("valueAtPath", () => {
  const payload = {
    email: "ada@example.com",
    customer: { name: "Ada", address: { city: "London" } },
    items: [{ sku: "A-1" }, { sku: "B-2" }],
    empty: null,
  };

  it("reads top-level, nested and indexed paths", () => {
    expect(valueAtPath(payload, "email")).toBe("ada@example.com");
    expect(valueAtPath(payload, "customer.name")).toBe("Ada");
    expect(valueAtPath(payload, "customer.address.city")).toBe("London");
    expect(valueAtPath(payload, "items.1.sku")).toBe("B-2");
  });

  it("returns undefined for anything the sender did not include", () => {
    expect(valueAtPath(payload, "missing")).toBeUndefined();
    expect(valueAtPath(payload, "customer.phone")).toBeUndefined();
    expect(valueAtPath(payload, "empty.deep")).toBeUndefined();
    // A path through a scalar must not throw.
    expect(valueAtPath(payload, "email.length.deeper")).toBeUndefined();
  });
});

describe("mapPayload", () => {
  const map = { email: emailField, "customer.name": nameField };

  it("translates mapped keys into field-keyed data", () => {
    expect(mapPayload({ email: "a@b.c", customer: { name: "Ada" } }, map)).toEqual({
      [emailField]: "a@b.c",
      [nameField]: "Ada",
    });
  });

  it("ignores keys the sender added — an integration must not break on those", () => {
    const data = mapPayload(
      { email: "a@b.c", livemode: true, metadata: { source: "zapier" } },
      map,
    );
    expect(data).toEqual({ [emailField]: "a@b.c" });
  });

  it("omits mapped keys the sender left out, so an update leaves them alone", () => {
    expect(mapPayload({ customer: { name: "Ada" } }, map)).toEqual({ [nameField]: "Ada" });
    expect(mapPayload({}, map)).toEqual({});
  });

  it("keeps falsy values — false and 0 are data, not absence", () => {
    const flag = newId("type");
    expect(mapPayload({ paid: false, count: 0 }, { paid: flag, count: nameField })).toEqual({
      [flag]: false,
      [nameField]: 0,
    });
  });
});

describe("inboundHookOf", () => {
  it("reads a configured hook", () => {
    const hook = inboundHookOf({
      inboundHook: { secret: "s".repeat(32), map: { email: emailField }, matchFieldId: emailField },
    });
    expect(hook?.map).toEqual({ email: emailField });
    expect(hook?.matchFieldId).toBe(emailField);
  });

  it("is null when absent or malformed — never a half-configured hook", () => {
    expect(inboundHookOf(null)).toBeNull();
    expect(inboundHookOf({})).toBeNull();
    expect(inboundHookOf({ inboundHook: { secret: "too-short" } })).toBeNull();
    // A map pointing at something that is not a field id is not a hook.
    expect(
      inboundHookOf({ inboundHook: { secret: "s".repeat(32), map: { email: "not-an-id" } } }),
    ).toBeNull();
  });
});
