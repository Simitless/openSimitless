import { describe, expect, it } from "vitest";
import { normalisePlan } from "./workspacePlan";

describe("normalisePlan", () => {
  it("stores plans the way entitlements looks them up: trimmed, lower-case", () => {
    expect(normalisePlan("  Atelier ")).toBe("atelier");
    expect(normalisePlan(null)).toBeNull();
  });

  it("refuses an empty or oversized name rather than storing nonsense", () => {
    expect(() => normalisePlan("   ")).toThrow();
    expect(() => normalisePlan("x".repeat(61))).toThrow();
  });
});

describe("setWorkspacePlan, against a real workspace row", () => {
  it("sets and clears the plan without touching the other settings keys", async () => {
    const { controlSchema } = await import("@simitless/core");
    const { eq } = await import("drizzle-orm");
    const { controlDb } = await import("../db/control");
    const { setWorkspacePlan } = await import("./workspacePlan");
    const { workspaces } = controlSchema;
    const [row] = await controlDb
      .insert(workspaces)
      .values({
        name: "plan test",
        slug: `plan-test-${crypto.randomUUID()}`,
        settings: { quotaEntries: 5, plan: "old" },
      })
      .returning({ id: workspaces.id });
    if (!row) throw new Error("insert returned no row");
    const settingsOf = async () =>
      (
        await controlDb
          .select({ settings: workspaces.settings })
          .from(workspaces)
          .where(eq(workspaces.id, row.id))
      )[0]?.settings;
    try {
      await setWorkspacePlan(row.id, "Studio");
      expect(await settingsOf()).toEqual({ quotaEntries: 5, plan: "studio" });
      await setWorkspacePlan(row.id, null);
      expect(await settingsOf()).toEqual({ quotaEntries: 5 });
    } finally {
      await controlDb.delete(workspaces).where(eq(workspaces.id, row.id));
    }
  });
});
