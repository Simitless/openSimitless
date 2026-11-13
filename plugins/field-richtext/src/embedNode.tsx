import {
  EMBED_ID_ATTR,
  EMBED_KIND_ATTR,
  EMBED_TYPE_ATTR,
  type EmbedKind,
  type EmbedTarget,
  embedAttrs,
  isEmbedKind,
  parseEmbedAttrs,
  useEmbedHost,
} from "@simitless/plugin-sdk/client";
import { Node } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer } from "@tiptap/react";

/**
 * M60 P2 — the embed as a TipTap node.
 *
 * An **atom**: the document holds a reference, never a copy. Nothing about the
 * embedded table is cached in the page, so a page cannot go stale, cannot be
 * edited into saying something the data does not, and cannot leak a row it
 * happened to contain when it was written. What is stored is two attributes
 * (see `embed.ts`), and everything on screen is fetched live under the
 * reader's own permissions.
 *
 * That also settles what happens on **copy-paste and translation**: an embed
 * pasted into another page is still just a reference, and M58's per-record
 * translations copy the HTML without ever seeing the data — a translated page
 * embeds the same live table, not a frozen translation of last week's rows.
 */

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    simitlessEmbed: {
      insertEmbed: (target: EmbedTarget) => ReturnType;
    };
  }
}

/**
 * What the reader sees where an embed cannot be rendered.
 *
 * Deliberately visible rather than silent. A page that quietly drops a section
 * reads as a page that never had one, and the two situations this covers —
 * "your permissions do not reach this" and "this page came from somewhere
 * else" — are both things the reader should be able to ask about.
 */
function Unavailable({ kind }: { kind: string }) {
  return (
    <span className="block rounded-lg border border-dashed px-3 py-2 text-sm text-gray-500">
      This {kind} is not available here.
    </span>
  );
}

function EmbedNodeView({ node }: { node: { attrs: Record<string, unknown> } }) {
  const host = useEmbedHost();
  const kind = node.attrs.kind;
  const id = node.attrs.id;
  const typeId = node.attrs.typeId;
  const target: EmbedTarget | null =
    isEmbedKind(kind) && typeof id === "string"
      ? { kind, id, ...(typeof typeId === "string" ? { typeId } : {}) }
      : null;
  // `contentEditable={false}` on the wrapper: the embed is a rendered app
  // surface with its own inputs and buttons, and without this the editor
  // treats every click inside it as a cursor placement and every keystroke as
  // a document edit.
  return (
    <NodeViewWrapper as="div" className="my-3" contentEditable={false}>
      {target && host ? (
        // `resolve` returning null is a refusal, not a miss — the host has
        // decided this id is not its app's to render. See EmbedContext.tsx.
        (host.resolve(target) ?? <Unavailable kind={target.kind} />)
      ) : (
        <Unavailable kind={typeof kind === "string" ? kind : "embed"} />
      )}
    </NodeViewWrapper>
  );
}

export const EmbedNode = Node.create({
  name: "simitlessEmbed",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      kind: {
        default: null,
        parseHTML: (element: HTMLElement) => element.getAttribute(EMBED_KIND_ATTR),
        // Rendered through `embedAttrs` below rather than attribute-by-attribute,
        // so the editor cannot drift from what the sanitiser accepts.
        renderHTML: () => ({}),
      },
      id: {
        default: null,
        parseHTML: (element: HTMLElement) => element.getAttribute(EMBED_ID_ATTR),
        renderHTML: () => ({}),
      },
      /** M60 P3: only a `record` carries this — the table its row lives in. */
      typeId: {
        default: null,
        parseHTML: (element: HTMLElement) => element.getAttribute(EMBED_TYPE_ATTR),
        renderHTML: () => ({}),
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: `div[${EMBED_KIND_ATTR}]`,
        // The same validation the server runs, so a hand-edited body that the
        // sanitiser would reject does not briefly become a node in the editor
        // and then vanish on save.
        getAttrs: (element) => {
          const node = element as HTMLElement;
          const target = parseEmbedAttrs({
            [EMBED_KIND_ATTR]: node.getAttribute(EMBED_KIND_ATTR) ?? "",
            [EMBED_ID_ATTR]: node.getAttribute(EMBED_ID_ATTR) ?? "",
            [EMBED_TYPE_ATTR]: node.getAttribute(EMBED_TYPE_ATTR) ?? "",
          });
          return target
            ? { kind: target.kind, id: target.id, typeId: target.typeId ?? null }
            : false;
        },
      },
    ];
  },

  renderHTML({ node }) {
    const kind = node.attrs.kind as EmbedKind;
    const id = node.attrs.id as string;
    const typeId = (node.attrs.typeId as string | null) ?? undefined;
    return ["div", embedAttrs({ kind, id, typeId })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(EmbedNodeView);
  },

  addCommands() {
    return {
      insertEmbed:
        (target: EmbedTarget) =>
        ({ commands }) =>
          commands.insertContent(
            {
              type: this.name,
              attrs: { kind: target.kind, id: target.id, typeId: target.typeId ?? null },
            },
            // TipTap 3 otherwise moves the selection to the end of what it just
            // inserted. After a block atom that is a position between two
            // top-level blocks — not inside text — and ProseMirror warns that a
            // TextSelection cannot go there. The alternative, a trailing
            // paragraph to put it in, would change what is stored for every page
            // that ends in an embed.
            { updateSelection: false },
          ),
    };
  },
});
