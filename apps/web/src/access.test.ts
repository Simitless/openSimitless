import { describe, expect, it } from "vitest";
import { accessFrom } from "./access";

const APP = "app_01m7bhpg2zfevr9nq74gs0xe4s";
const OTHER_APP = "app_01m7bhpg2zfevr9nq74gs0xe4t";
const TABLE = "typ_01m7bhpg2sfez9nm41j9ckysv8";

describe("accessFrom", () => {
  it("grants nothing while the answer is still loading", () => {
    const access = accessFrom(undefined);
    expect(access.ready).toBe(false);
    expect(access.can("data.view")).toBe(false);
    expect(access.canBuild(APP)).toBe(false);
  });

  it("a member uses and does not build", () => {
    const member = accessFrom({
      role: "member",
      capabilities: ["data.view", "data.create", "data.edit"],
      scoped: {},
    });
    expect(member.can("data.edit")).toBe(true);
    expect(member.can("schema.edit", { appId: APP })).toBe(false);
    expect(member.canBuild(APP, [TABLE])).toBe(false);
  });

  it("an admin builds everywhere", () => {
    const admin = accessFrom({ role: "admin", capabilities: ["schema.edit"], scoped: {} });
    expect(admin.canBuild(APP)).toBe(true);
    expect(admin.canBuild(OTHER_APP)).toBe(true);
  });

  it("a grant scoped to one app makes a builder of that app only", () => {
    const access = accessFrom({
      role: "member",
      capabilities: ["data.view"],
      scoped: { [`app:${APP}`]: ["schema.edit"] },
    });
    expect(access.can("schema.edit")).toBe(false);
    expect(access.can("schema.edit", { appId: APP })).toBe(true);
    expect(access.canBuild(APP)).toBe(true);
    expect(access.canBuild(OTHER_APP)).toBe(false);
  });

  it("a grant scoped to one table counts for the app that holds the table", () => {
    const access = accessFrom({
      role: "member",
      capabilities: [],
      scoped: { [`type:${TABLE}`]: ["schema.edit"] },
    });
    expect(access.can("schema.edit", { appId: APP })).toBe(false);
    expect(access.can("schema.edit", { appId: APP, typeId: TABLE })).toBe(true);
    expect(access.canBuild(APP)).toBe(false);
    expect(access.canBuild(APP, [TABLE])).toBe(true);
  });

  it("a data capability does not make a builder, however it is scoped", () => {
    const access = accessFrom({
      role: "viewer",
      capabilities: [],
      scoped: { [`app:${APP}`]: ["data.delete", "data.import"] },
    });
    expect(access.canBuild(APP, [TABLE])).toBe(false);
  });
});
