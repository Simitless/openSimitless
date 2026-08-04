import { useEffect, useMemo } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Collaboration from "@tiptap/extension-collaboration";
import CollaborationCursor from "@tiptap/extension-collaboration-cursor";
import * as Y from "yjs";
import { WebsocketProvider } from "y-websocket";
import {
  defineClientPlugin,
  type EmbedOption,
  type FieldInputProps,
  isEmbedKind,
  useEmbedHost,
} from "@simitless/plugin-sdk/client";
import { EmbedNode } from "./embedNode";
import { previewHtml } from "./preview";

/**
 * M60 P2 — the insert control, shown only where there is something to insert.
 *
 * A `<select>` rather than a menu because it already does everything this
 * needs from the keyboard, on touch, and with a screen reader — and because
 * the list is grouped by table, which `<optgroup>` announces properly. It
 * resets to the placeholder after each insert: this is an action, not a
 * setting, and a control left showing "Customers" would read as state.
 */
function EmbedPicker({ editor, options }: { editor: Editor; options: EmbedOption[] }) {
  const groups = new Map<string, EmbedOption[]>();
  for (const option of options) {
    const group = option.group ?? "In this app";
    const bucket = groups.get(group);
    if (bucket) bucket.push(option);
    else groups.set(group, [option]);
  }
  return (
    <select
      className="rounded border px-2 py-0.5 text-sm"
      aria-label="Insert live data"
      data-testid="embed-picker"
      value=""
      onChange={(event) => {
        const [kind, id] = event.target.value.split(":");
        event.currentTarget.value = "";
        if (!isEmbedKind(kind) || !id) return;
        editor.chain().focus().insertEmbed({ kind, id }).run();
      }}
    >
      <option value="">＋ Embed…</option>
      {[...groups].map(([group, entries]) => (
        <optgroup key={group} label={group}>
          {entries.map((option) => (
            <option key={`${option.kind}:${option.id}`} value={`${option.kind}:${option.id}`}>
              {option.label}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

function Toolbar({ editor }: { editor: Editor }) {
  const host = useEmbedHost();
  return (
    <div className="mb-1 flex flex-wrap items-center gap-1 text-sm">
      {(
        [
          ["B", () => editor.chain().focus().toggleBold().run(), "font-bold"],
          ["I", () => editor.chain().focus().toggleItalic().run(), "italic"],
          ["•", () => editor.chain().focus().toggleBulletList().run(), ""],
        ] as const
      ).map(([label, run, cls]) => (
        <button
          key={label}
          type="button"
          className={`rounded border px-2 py-0.5 hover:bg-gray-50 ${cls}`}
          onClick={run}
        >
          {label}
        </button>
      ))}
      {host && host.options.length > 0 && <EmbedPicker editor={editor} options={host.options} />}
    </div>
  );
}

const EDITOR_CLASS =
  "prose prose-sm min-h-20 max-w-none rounded border px-3 py-2 focus:outline-blue-500";

/** Single-user editor (create forms, or fields without a collaboration room). */
function PlainRichText({ value, onChange }: FieldInputProps) {
  const editor = useEditor({
    extensions: [StarterKit, EmbedNode],
    content: typeof value === "string" ? value : "",
    editorProps: { attributes: { class: EDITOR_CLASS } },
    onUpdate: ({ editor: instance }) => onChange(instance.isEmpty ? null : instance.getHTML()),
  });
  return (
    <div className="w-full min-w-64">
      {editor && <Toolbar editor={editor} />}
      <EditorContent editor={editor} />
    </div>
  );
}

/**
 * Multi-cursor collaborative editor (Mβ): a shared Yjs document synced over the
 * Fastify WS. The stored value stays sanitized HTML — `onUpdate` serialises to
 * HTML so save/history/exports are unchanged. The first client to open a fresh
 * room seeds it from the stored value (the server serialises joins, so no
 * double-seed).
 */
function CollabRichText({ value, onChange, context }: FieldInputProps) {
  const collab = context!.collab!;
  // Keyed on the room on purpose: a new room must get a new document. Dropping
  // the dep would reuse one document across rooms and cross their content.
  // biome-ignore lint/correctness/useExhaustiveDependencies: fresh doc per room, see above
  const ydoc = useMemo(() => new Y.Doc(), [collab.room]);
  const provider = useMemo(
    () =>
      new WebsocketProvider(collab.wsUrl, collab.room, ydoc, {
        connect: true,
        // The server authorises the join against these ids and derives the doc
        // room from them (the room path is not trusted for identity).
        params: collab.params ?? {},
      }),
    [collab.wsUrl, collab.room, ydoc, collab.params],
  );

  const editor = useEditor(
    {
      extensions: [
        // Collaboration provides its own (shared) history — disable StarterKit's.
        StarterKit.configure({ history: false }),
        EmbedNode,
        Collaboration.configure({ document: ydoc }),
        CollaborationCursor.configure({ provider, user: collab.user }),
      ],
      editorProps: { attributes: { class: EDITOR_CLASS } },
      onUpdate: ({ editor: instance }) => onChange(instance.isEmpty ? null : instance.getHTML()),
    },
    [provider],
  );

  // Seed the shared doc from the stored HTML the first time the room is opened.
  // Seeds from the stored value once per room. Depending on `value` would
  // re-seed as the user types, fighting the collaborative document.
  // biome-ignore lint/correctness/useExhaustiveDependencies: seeds once per room, see above
  useEffect(() => {
    if (!editor) return;
    const seedIfEmpty = (synced: boolean) => {
      if (synced && editor.isEmpty && typeof value === "string" && value) {
        editor.commands.setContent(value);
      }
    };
    provider.on("sync", seedIfEmpty);
    return () => provider.off("sync", seedIfEmpty);
    // `value` is the initial content only; re-seeding on every change is wrong.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, provider]);

  useEffect(() => {
    return () => {
      provider.destroy();
      ydoc.destroy();
    };
  }, [provider, ydoc]);

  return (
    <div className="w-full min-w-64">
      {editor && <Toolbar editor={editor} />}
      <EditorContent editor={editor} />
      <p className="mt-0.5 text-xs text-gray-400">✍️ live collaborative editing</p>
    </div>
  );
}

function RichTextInput(props: FieldInputProps) {
  return props.context?.collab ? <CollabRichText {...props} /> : <PlainRichText {...props} />;
}

export default defineClientPlugin({
  name: "@simitless/field-richtext",
  fieldTypes: [
    {
      kind: "richtext",
      Input: RichTextInput,
      // Server sanitizes on write; this renders already-sanitized HTML.
      Cell: ({ value }) => (
        <div
          className="prose prose-sm line-clamp-2 max-w-none"
          dangerouslySetInnerHTML={{ __html: previewHtml(typeof value === "string" ? value : "") }}
        />
      ),
      // Legacy html stats: fill rate + average text length (tags stripped).
      Stats: ({ values, total }) => {
        const texts = values
          .filter((value): value is string => typeof value === "string" && value !== "")
          .map((html) => html.replaceAll(/<[^>]*>/g, ""));
        const avg =
          texts.length === 0
            ? 0
            : Math.round(texts.reduce((sum, text) => sum + text.length, 0) / texts.length);
        return (
          <p className="text-xs tabular-nums text-gray-600">
            {texts.length}/{total} filled · avg {avg} characters
          </p>
        );
      },
    },
  ],
});
