import {
  defineClientPlugin,
  type EmbedOption,
  type FieldInputProps,
  isEmbedKind,
  useEmbedHost,
} from "@simitless/plugin-sdk/client";
import Collaboration from "@tiptap/extension-collaboration";
import CollaborationCursor from "@tiptap/extension-collaboration-cursor";
import { type Editor, EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useRef, useState } from "react";
import { WebsocketProvider } from "y-websocket";
import * as Y from "yjs";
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
  const { room, wsUrl } = collab;
  // The identity of `collab.params` is worthless as a dependency: the caller
  // builds that object fresh on every render, so anything keyed on it is keyed
  // on "did we render", and the connection was being torn down and rebuilt on
  // every keystroke. Its *contents* are ids, which are stable — so key on those.
  const paramsKey = JSON.stringify(collab.params ?? {});

  // Create and destroy in one effect, so the two can never disagree.
  //
  // The document and the provider used to be built by `useMemo` and destroyed
  // by a separate cleanup. Those are not symmetric: a memo is not re-run just
  // because a cleanup fired, so any unmount/remount that kept the memo cache —
  // StrictMode's deliberate double-invoke in development is the everyday one —
  // came back holding a document and a socket that had already been destroyed.
  // The editor then bound to a corpse: no sync, no seed, an empty editor on a
  // record with content.
  const [session, setSession] = useState<{ doc: Y.Doc; provider: WebsocketProvider } | null>(null);
  useEffect(() => {
    const doc = new Y.Doc();
    const provider = new WebsocketProvider(wsUrl, room, doc, {
      connect: true,
      // The server authorises the join against these ids and derives the doc
      // room from them (the room path is not trusted for identity).
      params: JSON.parse(paramsKey) as Record<string, string>,
    });
    setSession({ doc, provider });
    return () => {
      provider.destroy();
      doc.destroy();
      setSession(null);
    };
  }, [room, wsUrl, paramsKey]);

  // A frame without an editor, while the socket is built. Rendering the plain
  // editor here instead would be worse than a blank: it would bind `onChange`
  // to a non-collaborative document and race the real one into the save.
  if (!session) return <div className="w-full min-w-64" />;
  return (
    <CollabEditor
      // A new room is a new editor, not a reconfigured one.
      key={room}
      room={room}
      doc={session.doc}
      provider={session.provider}
      user={collab.user}
      value={value}
      onChange={onChange}
    />
  );
}

/** The editor itself, once there is a live document and provider to bind to. */
function CollabEditor({
  room,
  doc,
  provider,
  user,
  value,
  onChange,
}: {
  room: string;
  doc: Y.Doc;
  provider: WebsocketProvider;
  user: { name: string; color: string };
  value: FieldInputProps["value"];
  onChange: FieldInputProps["onChange"];
}) {
  const editor = useEditor(
    {
      extensions: [
        // Collaboration provides its own (shared) history — disable StarterKit's.
        StarterKit.configure({ history: false }),
        EmbedNode,
        Collaboration.configure({ document: doc }),
        CollaborationCursor.configure({ provider, user }),
      ],
      editorProps: { attributes: { class: EDITOR_CLASS } },
      onUpdate: ({ editor: instance }) => onChange(instance.isEmpty ? null : instance.getHTML()),
    },
    [provider],
  );

  // Seed the shared doc from the stored HTML the first time the room is opened.
  //
  // "Once per room" is the rule, and the ref is what enforces it — not a thin
  // dependency list. Seeding is a race between three things that finish in no
  // fixed order: the editor being created, the room syncing, and the record
  // query answering with the stored HTML. Waiting on any one of them alone
  // loses. Watching only the `sync` event misses a room that synced before
  // React attached the listener; leaving `value` out of the deps means a value
  // that arrives *after* the editor mounted is never seeded at all. Both
  // failures look identical from the outside — an editor that opens empty on a
  // record that has content — and the first keystroke then serialises that
  // emptiness back over the stored value.
  //
  // So: re-run on all three, and let `seeded` decide. It also answers what the
  // narrow dep list was really guarding against, which was re-seeding over
  // somebody's typing: once we have seeded this room, every later run leaves
  // the document alone.
  // Ask the shared document whether it is empty, not the editor.
  //
  // `editor.isEmpty` reads the ProseMirror view, and on a collaborative editor
  // that view is a projection that y-prosemirror re-renders from the Y document
  // when the room syncs. Seeding against it means racing that render: write
  // first and the incoming render replaces what we wrote, so the editor lands
  // empty on a record that has content. The Y fragment is the state both sides
  // actually agree on, so it is the honest thing to test, and writing on the
  // far side of a tick puts our content after the sync render rather than under
  // it.
  const seeded = useRef<string | null>(null);
  useEffect(() => {
    if (!editor) return;
    const seedIfEmpty = () => {
      if (!provider.synced || seeded.current === room) return;
      // Content already in the room (another editor got here first) is the
      // truth for this session — record it as seeded so we never overwrite it.
      if (doc.getXmlFragment("default").length > 0) {
        seeded.current = room;
        return;
      }
      // Nothing stored yet, or the query has not answered: an empty room is
      // the correct state for now, and a later run will seed it.
      if (typeof value !== "string" || !value) return;
      seeded.current = room;
      queueMicrotask(() => {
        if (editor.isDestroyed) return;
        // Re-check: another client may have filled the room while we waited.
        if (doc.getXmlFragment("default").length === 0) editor.commands.setContent(value);
      });
    };
    provider.on("sync", seedIfEmpty);
    seedIfEmpty();
    return () => provider.off("sync", seedIfEmpty);
  }, [editor, provider, doc, value, room]);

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
