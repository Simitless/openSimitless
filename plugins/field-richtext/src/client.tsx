import {
  defineClientPlugin,
  type EmbedOption,
  type FieldInputProps,
  isEmbedKind,
  useEmbedHost,
} from "@simitless/plugin-sdk/client";
import { getSchema } from "@tiptap/core";
import Collaboration, { isChangeOrigin } from "@tiptap/extension-collaboration";
import CollaborationCaret from "@tiptap/extension-collaboration-caret";
import { renderCaret } from "./caret";
import { DOMParser as ProseMirrorDOMParser } from "@tiptap/pm/model";
import { type Editor, EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useMemo, useRef, useState } from "react";
import { prosemirrorToYXmlFragment } from "@tiptap/y-tiptap";
import { WebsocketProvider } from "y-websocket";
import * as Y from "yjs";
import { EmbedNode } from "./embedNode";
import { previewHtml } from "./preview";
import { sanitizeForRender } from "./render";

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
      {host?.searchRecords && <RecordPicker editor={editor} search={host.searchRecords} />}
    </div>
  );
}

const EDITOR_CLASS =
  "prose prose-sm min-h-20 max-w-none rounded border px-3 py-2 focus:outline-blue-500";

/**
 * TipTap 3's StarterKit turns on three things 2's did not, and each would
 * change what is STORED, not just how it looks: `link` and `underline` add
 * marks (so `<a>`/`<u>` could start appearing in saved HTML, past an allow-list
 * written for the old vocabulary), and `trailingNode` appends an empty
 * paragraph to every document, which would make a blank page read as
 * non-empty to `isEmpty`. Held off so the upgrade changes the library and not
 * the data.
 */
const STARTER_KIT = { link: false, underline: false, trailingNode: false } as const;

/**
 * The nodes and marks a collaborative editor understands, and the schema they
 * make. Shared so the seed parses stored HTML with exactly the vocabulary the
 * editor will read it back with — an embed parsed by a schema that lacked
 * `EmbedNode` would be silently dropped on open, which is the same data loss
 * this whole path exists to prevent.
 *
 * Undo/redo is Collaboration's (shared, per-room), so StarterKit's own is off.
 * The collaboration extensions themselves add plugins rather than nodes, so
 * they contribute nothing to the schema and are added per editor instance.
 */
const SCHEMA_EXTENSIONS = [StarterKit.configure({ ...STARTER_KIT, undoRedo: false }), EmbedNode];
const EDITOR_SCHEMA = getSchema(SCHEMA_EXTENSIONS);

/**
 * How long to wait for a room to sync before editing without it. Generous
 * enough that a slow-but-working connection still gets multi-cursor, short
 * enough that a broken one does not read as a broken page.
 */
const SYNC_DEADLINE_MS = 5000;

/** Single-user editor (create forms, or fields without a collaboration room). */
function PlainRichText({ value, onChange }: FieldInputProps) {
  const editor = useEditor({
    extensions: [StarterKit.configure(STARTER_KIT), EmbedNode],
    immediatelyRender: false,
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
function CollabRichText(props: FieldInputProps) {
  const { value, onChange, context } = props;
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

  // Seed the shared document BEFORE the editor is allowed to bind to it.
  //
  // This ordering is the whole fix. Seeding used to happen with the editor
  // already mounted, which put the write in competition with y-tiptap's
  // binding: through `setContent` the sync render simply replaced it, and
  // writing the fragment underneath a live binding corrupted it more often
  // still. Neither is a timing bug that a longer wait would settle — they are
  // two writers to one document with no ordering between them.
  //
  // Seeding first removes the second writer. By the time the editor exists the
  // document already holds the stored text, so the binding's first render is
  // the correct one and no seed has to chase it. It also means no spurious
  // `onUpdate`: nothing is listening yet, so opening a record cannot mark it
  // dirty or write a history entry.
  //
  // The wait is honest rather than a cost — the room has to sync before we can
  // know whether it is empty, and there is nothing to edit collaboratively
  // until it has.
  const [seededDoc, setSeededDoc] = useState<Y.Doc | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `value` is read once, at seed time — see below
  useEffect(() => {
    if (!session) return;
    const { doc, provider } = session;
    const seedThenRelease = () => {
      if (!provider.synced) return;
      const fragment = doc.getXmlFragment("default");
      // An empty room and something in storage is the one case that needs us.
      // A room with content already has a truth, and it wins.
      if (fragment.length === 0 && typeof value === "string" && value) {
        const body = new window.DOMParser().parseFromString(value, "text/html").body;
        // Parsed against the editor's own schema, so stored HTML is read with
        // exactly the nodes this editor knows — embeds included.
        prosemirrorToYXmlFragment(
          ProseMirrorDOMParser.fromSchema(EDITOR_SCHEMA).parse(body),
          fragment,
        );
      }
      setSeededDoc(doc);
    };
    provider.on("sync", seedThenRelease);
    // The room may have synced before this effect ran — the provider starts
    // connecting during the effect above, and React does not promise us the
    // gap. Checking directly costs nothing and closes it.
    seedThenRelease();
    return () => provider.off("sync", seedThenRelease);
    // `value` is read once, when the room turns out to be empty. Re-running on
    // every keystroke would re-enter this after the editor is live, which is
    // precisely the competition the ordering above exists to prevent.
  }, [session]);

  // Collaboration is an enhancement. The editor must not be hostage to it.
  //
  // Waiting for the room to sync is right, but only for as long as syncing
  // plausibly takes. Waiting *indefinitely* means that anything which stops the
  // socket completing — a blocked upgrade, a restarting server, a network with
  // opinions — shows the reader a blank box where their document should be,
  // forever, with no way to reach text that is sitting safely in Postgres. That
  // is a worse failure than editing without multi-cursor.
  //
  // So the wait is bounded, and past the deadline this degrades to the same
  // single-user editor used for create forms and for fields that never had a
  // room. The choice latches: once we have handed the reader a plain editor we
  // do not swap it under them if the socket recovers mid-sentence.
  const [deadlinePassed, setDeadlinePassed] = useState(false);
  const chosePlain = useRef(false);
  // `room` is a deliberate key rather than a value the body reads: moving to a
  // different room restarts the wait and clears the latch. Only `CollabEditor`
  // is keyed by room, so this component is NOT remounted on that change — drop
  // the dependency and a reader who opened a second field would inherit the
  // first one's expired deadline and get the plain editor immediately.
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on the room, see above
  useEffect(() => {
    chosePlain.current = false;
    setDeadlinePassed(false);
    const timer = setTimeout(() => setDeadlinePassed(true), SYNC_DEADLINE_MS);
    return () => clearTimeout(timer);
  }, [room]);

  const ready = session !== null && seededDoc === session.doc;
  // Latch on the way past, not on every render: `ready` can turn true later,
  // and swapping a reader's editor out mid-sentence would lose what they typed.
  if (!ready && deadlinePassed) chosePlain.current = true;
  if (chosePlain.current) return <PlainRichText {...props} />;
  if (!ready) return <div className="w-full min-w-64" />;
  return (
    <CollabEditor
      // A new room is a new editor, not a reconfigured one.
      key={room}
      doc={session.doc}
      provider={session.provider}
      user={collab.user}
      onChange={onChange}
      onSynced={collab.onSynced}
    />
  );
}

/**
 * The editor itself, bound to a document that is already correct.
 *
 * There is deliberately no `value` here. By this point the stored HTML lives in
 * the shared document, and the document is the only thing the editor reads —
 * taking the prop as well would reintroduce a second source of truth and the
 * question of which one wins.
 */
function CollabEditor({
  doc,
  provider,
  user,
  onChange,
  onSynced,
}: {
  doc: Y.Doc;
  provider: WebsocketProvider;
  user: { name: string; color: string };
  onChange: FieldInputProps["onChange"];
  onSynced?: FieldInputProps["onChange"];
}) {
  const editor = useEditor(
    {
      extensions: [
        // Collaboration provides its own (shared) history — disable StarterKit's.
        ...SCHEMA_EXTENSIONS,
        Collaboration.configure({ document: doc }),
        // Drawn by `renderCaret`, not by the extension's default, which is an
        // unstyled block in the middle of the sentence (caret.ts).
        CollaborationCaret.configure({ provider, user, render: renderCaret }),
      ],
      // TipTap 3 builds the editor during render by default, and a collaborative
      // editor reports the document it has just synced through `onUpdate` — which
      // is the parent's `onChange`, a setState on a component that is mid-render.
      // Built in an effect instead, that update lands outside render, where React
      // permits it.
      immediatelyRender: false,
      editorProps: { attributes: { class: EDITOR_CLASS } },
      // A change that came over the wire is not an edit made at this screen.
      // Reported as one, it made every browser with the record open save
      // the same sentence — once per participant, per pause in one person's
      // typing — and show "saving" for an edit its reader had not made.
      onUpdate: ({ editor: instance, transaction }) => {
        const html = instance.isEmpty ? null : instance.getHTML();
        if (onSynced && isChangeOrigin(transaction)) onSynced(html);
        else onChange(html);
      },
    },
    [provider],
  );

  return (
    <div className="w-full min-w-64">
      {editor && <Toolbar editor={editor} />}
      <EditorContent editor={editor} />
      <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
        ✍️ live collaborative editing
      </p>
    </div>
  );
}

/**
 * The server sanitises on write, and this sanitises again anyway: the Cell is
 * drawn on public pages, so "every value came through the plugin" is a claim
 * about every insert path there is — and the v1 importer once made it false.
 * The pass runs on the preview's *output*, so what is checked is exactly what
 * reaches the DOM. Memoised because a grid redraws its cells far more often
 * than their values change.
 */
function RichTextCell({ value }: { value: unknown }) {
  const html = useMemo(
    () => sanitizeForRender(previewHtml(typeof value === "string" ? value : "")),
    [value],
  );
  return (
    <div
      className="prose prose-sm line-clamp-2 max-w-none"
      dangerouslySetInnerHTML={{ __html: html }}
    />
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
      Cell: RichTextCell,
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

/**
 * M60 P3 — inserting one record.
 *
 * A separate control from the `<select>` above, and it has to be: that one is
 * a list of everything embeddable, and records are the one kind that cannot
 * be listed. A table has a handful of perspectives; it has as many records as
 * it has records. So this is a query box, and the host answers it against
 * what this author may actually see.
 *
 * Results replace the list rather than accumulating, and picking one clears
 * the box: this is an action, not a filter left standing.
 */
function RecordPicker({
  editor,
  search,
}: {
  editor: Editor;
  search: (query: string) => Promise<EmbedOption[]>;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<EmbedOption[]>([]);
  const [busy, setBusy] = useState(false);

  // Every search is tagged, and a result is dropped unless it is the newest.
  // Without this a slow early query can land after a fast later one and
  // replace it — the list would show results for something the author has
  // already finished typing over.
  const latest = useRef(0);

  const run = async (next: string) => {
    setQuery(next);
    if (next.trim() === "") {
      setResults([]);
      return;
    }
    const ticket = ++latest.current;
    setBusy(true);
    try {
      const found = await search(next);
      if (latest.current === ticket) setResults(found);
    } catch {
      // A failed lookup shows no results rather than an error inside a
      // toolbar; the author can simply type again.
      if (latest.current === ticket) setResults([]);
    } finally {
      if (latest.current === ticket) setBusy(false);
    }
  };

  const insert = (option: EmbedOption) => {
    editor
      .chain()
      .focus()
      .insertEmbed({ kind: option.kind, id: option.id, typeId: option.typeId })
      .run();
    setQuery("");
    setResults([]);
  };

  return (
    <span className="relative inline-block">
      <input
        type="search"
        className="w-40 rounded border px-2 py-0.5 text-sm"
        placeholder="＋ Embed a record…"
        aria-label="Search records to embed"
        data-testid="record-embed-search"
        value={query}
        onChange={(event) => void run(event.target.value)}
      />
      {query.trim() !== "" && (
        <ul
          className="absolute z-30 mt-1 max-h-60 w-72 overflow-y-auto rounded-lg border bg-white p-1 text-sm shadow-lg dark:bg-gray-900"
          data-testid="record-embed-results"
        >
          {results.map((option) => (
            <li key={`${option.typeId}:${option.id}`}>
              <button
                type="button"
                className="flex w-full flex-col items-start rounded px-2 py-1 text-left hover:bg-gray-100 dark:hover:bg-gray-800"
                onClick={() => insert(option)}
              >
                <span>{option.label}</span>
                {option.group && (
                  <span className="text-gray-500 dark:text-gray-400 text-xs">{option.group}</span>
                )}
              </button>
            </li>
          ))}
          {results.length === 0 && (
            <li className="px-2 py-1 text-gray-500 dark:text-gray-400">
              {busy ? "Searching…" : "No records found."}
            </li>
          )}
        </ul>
      )}
    </span>
  );
}
