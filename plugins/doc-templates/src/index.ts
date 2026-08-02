import {
  type DocumentRendererPlugin,
  definePlugin,
  ENTITY_ID_PATTERN,
} from "@simitless/plugin-sdk";

/**
 * The template syntax document templates have always had, as a plugin (M44
 * Phase 2) — invoices, labels, letters: `{{fieldId}}` for a value,
 * `{{#each:containerId:templateId}}` for every related record of a
 * sub-table or a relation field, rendered through another stored template.
 *
 * Everything about *which* record, *which* fields, *which* related rows, and
 * the depth/row caps that keep a self-referencing template from recursing
 * forever stays in the host, behind `DocumentRenderContext`. This plugin
 * only recognises the two tags and asks the context what to put in their
 * place — which is the whole of what a different template syntax would need
 * to replace to become an alternative `DocumentRendererPlugin`.
 */

const FIELD_TAG_RE = new RegExp(`\\{\\{(${ENTITY_ID_PATTERN})\\}\\}`, "g");
const EACH_TAG_RE = new RegExp(
  `\\{\\{#each:(${ENTITY_ID_PATTERN}):(${ENTITY_ID_PATTERN})\\}\\}`,
  "g",
);

const fieldTags: DocumentRendererPlugin = {
  kind: "fieldTags",
  label: "{{fieldId}} tags",
  async render(templateBody, context) {
    let html = templateBody;

    // Each-blocks first: their own bodies may contain field tags, and those
    // are resolved by the recursive `renderEach` call against the RELATED
    // record, not this one.
    for (const match of html.matchAll(EACH_TAG_RE)) {
      const [tag, containerId, templateId] = match as unknown as [string, string, string];
      const rendered = await context.renderEach(containerId, templateId);
      html = html.replaceAll(tag, rendered);
    }

    // An unknown field id is left as the literal tag rather than blanked —
    // that is what makes a typo visible instead of silently disappearing.
    html = html.replaceAll(
      FIELD_TAG_RE,
      (tag, fieldId: string) => context.fieldHtml(fieldId) ?? tag,
    );
    return html;
  },
};

export default definePlugin({
  name: "@simitless/doc-templates",
  version: "0.1.0",
  documentRenderers: [fieldTags],
});
