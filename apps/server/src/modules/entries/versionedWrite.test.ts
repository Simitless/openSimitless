import { describe, expect, it } from "vitest";
import { CHANGED_MEANWHILE, redoWhileChanged, WRITE_ATTEMPTS } from "./versionedWrite";

describe("redoWhileChanged", () => {
  it("runs once when the write lands", async () => {
    let runs = 0;
    const result = await redoWhileChanged(async () => {
      runs += 1;
      return "written";
    });
    expect(result).toBe("written");
    expect(runs).toBe(1);
  });

  it("runs again, from the top, for as long as the record keeps changing", async () => {
    const seen: number[] = [];
    const result = await redoWhileChanged(async (attempt) => {
      seen.push(attempt);
      return attempt < 3 ? CHANGED_MEANWHILE : { written: attempt };
    });
    expect(result).toEqual({ written: 3 });
    expect(seen).toEqual([0, 1, 2, 3]);
  });

  it("gives up after its attempts and says so, rather than looping", async () => {
    let runs = 0;
    const result = await redoWhileChanged(async () => {
      runs += 1;
      return CHANGED_MEANWHILE;
    });
    expect(result).toBe(CHANGED_MEANWHILE);
    expect(runs).toBe(WRITE_ATTEMPTS);
  });

  it("passes a refusal through untouched: it is an answer, not a conflict", async () => {
    let runs = 0;
    const result = await redoWhileChanged(async () => {
      runs += 1;
      return { errors: ["a value the field would refuse"] };
    });
    expect(result).toEqual({ errors: ["a value the field would refuse"] });
    expect(runs).toBe(1);
  });

  it("lets an error out instead of treating it as a reason to try again", async () => {
    let runs = 0;
    await expect(
      redoWhileChanged(async () => {
        runs += 1;
        throw new Error("the database is gone");
      }),
    ).rejects.toThrow("the database is gone");
    expect(runs).toBe(1);
  });
});
