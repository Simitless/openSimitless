import { newId } from "@simitless/core";
import { describe, expect, it } from "vitest";
import { registry } from "../../plugins";
import { eachOf } from "./each";
import { stepVerdict } from "./stepCondition";

describe("the record filter a trigger carries (B164)", () => {
  it("is absent for a workflow that runs once", () => {
    expect(eachOf({})).toBeNull();
  });

  it("is read as stored", () => {
    const fieldId = newId("type");
    const each = { match: "all", conditions: [{ fieldId, op: "eq", value: "x" }] };
    expect(eachOf({ each })).toEqual(each);
  });

  it("matches nothing, rather than everything, when it is not a filter", () => {
    // An imported app's workflows are stored without the API having read them.
    const tree = eachOf({ each: { conditions: "all of them" } });
    expect(tree).not.toBeNull();
    expect(stepVerdict(tree!, [], {}, registry, "UTC").run).toBe(false);
  });
});
