import { expect, it } from "vitest";
import { inlineEditorOf, typedValue } from "./inlineValue.js";

it("typedValue reads a comma, and refuses a word for a number", () => {
  expect(typedValue("number", "12,5")).toBe(12.5);
  expect(typedValue("number", "soon")).toBeUndefined();
  expect(typedValue("text", " ")).toBeNull();
});

const field = (kind: string) => ({ id: "f", name: "F", kind, config: {} });

it("inlineEditorOf leaves a link to the record's own form", () => {
  expect(inlineEditorOf(field("dropdownselect"))).toBe("options");
  expect(inlineEditorOf(field("objectselect"))).toBeNull();
});
