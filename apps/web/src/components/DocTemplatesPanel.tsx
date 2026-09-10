import { HelpTip } from "@simitless/plugin-sdk/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, type TypeNode } from "../api";

/**
 * Document templates (legacy transformmodels): author HTML with {{fieldId}}
 * tags and {{#each:containerId:templateId}} blocks; render any record into a
 * printable page (invoices, labels, letters).
 */
export default function DocTemplatesPanel({
  workspaceId,
  appId,
  table,
  fields,
  defaultOpen = false,
}: {
  workspaceId: string;
  appId: string;
  table: TypeNode;
  fields: TypeNode[];
  defaultOpen?: boolean;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(defaultOpen);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [body, setBody] = useState("");

  const templates = useQuery({
    queryKey: ["doc-templates", workspaceId, appId, table.id],
    queryFn: () => api.docTemplates(workspaceId, appId, table.id),
    enabled: open,
  });
  const containers = useQuery({
    queryKey: ["doc-templates", workspaceId, appId, table.id, "containers"],
    queryFn: () => api.docTemplateContainers(workspaceId, appId, table.id),
    enabled: open,
  });
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["doc-templates", workspaceId, appId] });

  const save = useMutation({
    mutationFn: () =>
      editingId
        ? api.updateDocTemplate(workspaceId, appId, editingId, { name: name.trim(), body })
        : api.createDocTemplate(workspaceId, appId, {
            typeId: table.id,
            name: name.trim() || `${table.name} document`,
            body,
          }),
    onSuccess: () => {
      setEditingId(null);
      setName("");
      setBody("");
      void invalidate();
    },
  });
  const remove = useMutation({
    mutationFn: (templateId: string) => api.deleteDocTemplate(workspaceId, appId, templateId),
    onSuccess: () => void invalidate(),
  });

  const insertTag = (tag: string) => setBody((previous) => previous + tag);

  return (
    <section className="rounded-lg border p-4">
      <button
        className="text-sm font-semibold uppercase tracking-wide text-gray-500 hover:text-gray-700"
        type="button"
        onClick={() => setOpen((previous) => !previous)}
      >
        {open ? "▾" : "▸"} Documents — {table.name}
      </button>
      {open && (
        <div className="mt-3 space-y-3 text-sm">
          <ul className="flex flex-wrap gap-2">
            {(templates.data ?? []).map((template) => (
              <li
                key={template.id}
                className="flex items-center gap-1 rounded-full bg-gray-100 px-3 py-1"
              >
                {template.name}
                <button
                  className="text-blue-600 hover:underline"
                  type="button"
                  onClick={() => {
                    setEditingId(template.id);
                    setName(template.name);
                    setBody(template.body);
                  }}
                >
                  edit
                </button>
                <button
                  className="text-red-600 dark:text-red-400 hover:underline"
                  type="button"
                  onClick={() => remove.mutate(template.id)}
                >
                  ×
                </button>
              </li>
            ))}
            {templates.data?.length === 0 && (
              <li className="text-gray-500 dark:text-gray-400">
                No templates yet — create one below.
              </li>
            )}
          </ul>

          <div className="flex flex-wrap items-center gap-2">
            <input
              className="rounded-lg border px-3 py-1.5"
              placeholder="Template name (e.g. Invoice)"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <button
              className="rounded-lg bg-gray-800 px-3 py-1.5 text-white disabled:opacity-50"
              disabled={save.isPending}
              type="button"
              onClick={() => save.mutate()}
            >
              {editingId ? "Save changes" : "Create template"}
            </button>
            {editingId && (
              <button
                className="text-gray-500 hover:underline"
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setName("");
                  setBody("");
                }}
              >
                cancel
              </button>
            )}
          </div>

          <textarea
            className="h-48 w-full rounded-lg border p-2 font-mono text-xs"
            placeholder="<h1>Invoice</h1>\n<p>Customer: {{fieldId}}</p>…"
            value={body}
            onChange={(event) => setBody(event.target.value)}
          />

          <div className="flex flex-wrap items-center gap-1 text-xs text-gray-500">
            insert:
            {fields.map((field) => (
              <button
                key={field.id}
                className="rounded-full border px-2 py-0.5 hover:bg-gray-50"
                type="button"
                title={`{{${field.id}}}`}
                onClick={() => insertTag(`{{${field.id}}}`)}
              >
                {field.name}
              </button>
            ))}
            {(containers.data ?? []).map((container) => (
              <span key={container.id} className="inline-flex items-center gap-1">
                <button
                  className="rounded-full border border-indigo-200 px-2 py-0.5 text-indigo-700 hover:bg-indigo-50"
                  type="button"
                  onClick={() => insertTag(`{{#each:${container.id}:TEMPLATE_ID}}`)}
                >
                  each {container.name}
                </button>
                <HelpTip label={`Help about repeating ${container.name}`}>
                  Repeats a sub-template once for every related record — replace TEMPLATE_ID with
                  the id of another template (the ids are listed below).
                </HelpTip>
              </span>
            ))}
          </div>
          {(templates.data ?? []).length > 0 && (
            <p className="text-xs text-gray-500 dark:text-gray-400">
              template ids:{" "}
              {(templates.data ?? [])
                .map((template) => `${template.name} = ${template.id}`)
                .join(" · ")}
            </p>
          )}
          {save.isError && <p className="text-red-600">{save.error.message}</p>}
        </div>
      )}
    </section>
  );
}
