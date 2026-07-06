import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { defineClientPlugin, type FieldInputProps } from "@simitless/plugin-sdk/client";

function RichTextInput({ value, onChange }: FieldInputProps) {
  const editor = useEditor({
    extensions: [StarterKit],
    content: typeof value === "string" ? value : "",
    editorProps: {
      attributes: {
        class: "prose prose-sm min-h-20 max-w-none rounded border px-3 py-2 focus:outline-blue-500",
      },
    },
    onUpdate: ({ editor: instance }) => {
      const html = instance.getHTML();
      onChange(instance.isEmpty ? null : html);
    },
  });

  return (
    <div className="w-full min-w-64">
      {editor && (
        <div className="mb-1 flex gap-1 text-sm">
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
        </div>
      )}
      <EditorContent editor={editor} />
    </div>
  );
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
          dangerouslySetInnerHTML={{ __html: typeof value === "string" ? value : "" }}
        />
      ),
    },
  ],
});
