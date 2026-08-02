import type { DocumentRenderContext } from "@simitless/plugin-sdk";
import { describe, expect, it } from "vitest";
import plugin from "./index";

/**
 * The first unit tests this rendering logic has ever had. As part of
 * `renderDocTemplate` it needed a real database (a record, its fields, a
 * schema tree) to run at all; against the `DocumentRenderContext` contract a
 * fake context is a few lines, same as the workflow actions' `fakeContext`.
 */
const renderer = plugin.documentRenderers![0]!;

/** A well-formed entity id (ENTITY_ID_PATTERN: prefix_ + 26 chars) — tag regexes only match this shape. */
const id = (prefix: string, n: number) => `${prefix}_${String(n).padStart(26, "0")}`;

const FLD_NAME = id("fld", 1);
const FLD_UNKNOWN = id("fld", 9);
const TYP_LINES = id("typ", 2);
const TPL_LINE = id("tpl", 3);

function fakeContext(overrides: Partial<DocumentRenderContext> = {}): DocumentRenderContext {
  return {
    fieldHtml: (fieldId) => (fieldId === FLD_NAME ? "Ada" : undefined),
    renderEach: async () => "",
    ...overrides,
  };
}

describe("@simitless/doc-templates: fieldTags renderer", () => {
  it("registers under the kind the host stores on doc_templates rows", () => {
    expect(renderer.kind).toBe("fieldTags");
  });

  it("substitutes a known field tag with its rendered HTML", async () => {
    const html = await renderer.render(`<p>Hello {{${FLD_NAME}}}</p>`, fakeContext());
    expect(html).toBe("<p>Hello Ada</p>");
  });

  it("leaves an unknown field tag verbatim rather than blanking it", async () => {
    // Well-formed (so it IS recognised as a field tag) but not a field
    // `fieldHtml` knows — undefined, not a missing regex match, is what
    // this exercises.
    const html = await renderer.render(`<p>{{${FLD_UNKNOWN}}}</p>`, fakeContext());
    expect(html).toBe(`<p>{{${FLD_UNKNOWN}}}</p>`);
  });

  it("does not match a tag whose id is not entity-id shaped", async () => {
    // Too short / wrong charset — must not be treated as a tag at all, so a
    // literal "{{note}}" in prose isn't mistaken for a field reference.
    const html = await renderer.render("<p>{{note}}</p>", fakeContext());
    expect(html).toBe("<p>{{note}}</p>");
  });

  it("delegates an each-block to the host and splices in what it returns", async () => {
    const calls: { containerId: string; templateId: string }[] = [];
    const context = fakeContext({
      renderEach: async (containerId, templateId) => {
        calls.push({ containerId, templateId });
        return "<li>Bolt</li><li>Nut</li>";
      },
    });
    const html = await renderer.render(`<ul>{{#each:${TYP_LINES}:${TPL_LINE}}}</ul>`, context);
    expect(html).toBe("<ul><li>Bolt</li><li>Nut</li></ul>");
    expect(calls).toEqual([{ containerId: TYP_LINES, templateId: TPL_LINE }]);
  });

  it("resolves each-blocks before field tags, so a template can put one after the other", async () => {
    const context = fakeContext({ renderEach: async () => "<li>Bolt</li>" });
    const html = await renderer.render(
      `{{#each:${TYP_LINES}:${TPL_LINE}}} — by {{${FLD_NAME}}}`,
      context,
    );
    expect(html).toBe("<li>Bolt</li> — by Ada");
  });
});
