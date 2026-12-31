import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import type { FieldInputContext } from "@simitless/plugin-sdk/client";
import { api, type Entry, type TypeNode } from "../api";
import { clientRegistry } from "../plugins";
import { webmailLinks } from "../webmail";
import { useStepUpGate } from "./StepUpGate";

const FILE_KINDS = new Set(["file", "image", "audio", "video"]);

/** What a grouped email starts from: it has to say what to repeat. */
const EACH_BLOCK = "{{#each}}\n- \n{{/each}}";

/** Bulk actions over selected rows (legacy bulk edit + editEmailSend). */
export default function BulkBar({
  workspaceId,
  appId,
  tableId,
  fields,
  selected,
  rows = [],
  onDone,
  inputContext,
  filterToSelection,
  onToggleFilterToSelection,
}: {
  workspaceId: string;
  appId: string;
  tableId: string;
  fields: TypeNode[];
  selected: string[];
  /** The selected entries' data (for mailto/copy address helpers). */
  rows?: Entry[];
  onDone: () => void;
  inputContext: FieldInputContext;
  /**
   * Legacy `event_toggleFilterInSelected`: is the table narrowed to just these
   * rows? Both are omitted where the surface has no such narrowing — B18's
   * selection is shared with the gallery and kanban views, which page their
   * own way and cannot honour an id list. Without the callback the button is
   * not offered at all, rather than offered and inert.
   */
  filterToSelection?: boolean;
  onToggleFilterToSelection?: () => void;
}) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<"idle" | "set" | "email">("idle");
  const [fieldId, setFieldId] = useState("");
  const [value, setValue] = useState<unknown>(undefined);
  const [emailFieldId, setEmailFieldId] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [asHtml, setAsHtml] = useState(false);
  // B166 — one email per address, and what goes with each.
  const [grouped, setGrouped] = useState(false);
  const [files, setFiles] = useState<{ url: string; name: string; mime?: string }[]>([]);
  const [fileFieldIds, setFileFieldIds] = useState<string[]>([]);
  const [result, setResult] = useState<string | null>(null);

  const selectedAddresses = rows
    .map((row) => row.data[emailFieldId])
    .filter((address): address is string => typeof address === "string" && address.includes("@"));

  // B18 P2: an all-matching selection reaches beyond the loaded page, so
  // actions that need the row DATA client-side only cover what's loaded —
  // they hide rather than silently operate on a subset. Server-side actions
  // (delete / set field / email) work on the full id list.
  const rowsCoverSelection = rows.length === selected.length;

  // B18: templates of this table power "render the selection as documents".
  const docTemplates = useQuery({
    queryKey: ["doc-templates", workspaceId, appId, tableId],
    queryFn: () => api.docTemplates(workspaceId, appId, tableId),
  });

  /** B18 (legacy CSV of selection): client-side — the rows are already here. */
  const downloadSelectionCsv = () => {
    const escapeCsv = (value: unknown) => {
      const text =
        value === null || value === undefined
          ? ""
          : typeof value === "object"
            ? JSON.stringify(value)
            : String(value);
      return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
    };
    const lines = [
      fields.map((field) => escapeCsv(field.name)).join(","),
      ...rows.map((row) => fields.map((field) => escapeCsv(row.data[field.id])).join(",")),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `selection-${selected.length}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["entries", workspaceId, appId, tableId] });

  const bulkDelete = useMutation({
    mutationFn: () => api.bulkDelete(workspaceId, appId, tableId, selected),
    onSuccess: ({ deleted }) => {
      setResult(`${deleted} deleted`);
      void invalidate();
      onDone();
    },
  });
  const bulkSet = useMutation({
    mutationFn: () =>
      api.bulkUpdate(workspaceId, appId, tableId, selected, { [fieldId]: value ?? null }),
    onSuccess: ({ updated, failed }) => {
      setResult(`${updated} updated${failed > 0 ? `, ${failed} failed validation` : ""}`);
      setMode("idle");
      void invalidate();
    },
  });
  const bulkEmail = useMutation({
    mutationFn: () =>
      api.emailEntries(workspaceId, appId, {
        typeId: tableId,
        ids: selected,
        emailFieldId,
        subject,
        body,
        html: asHtml,
        grouped,
        files,
        fileFieldIds,
      }),
    onSuccess: ({ sent, skipped, failed, errors, via }) => {
      const parts = [
        `${sent} sent${via === "app-smtp" ? " as you (app SMTP, incl. your copy)" : ""}`,
      ];
      if (skipped > 0) parts.push(`${skipped} skipped (no address)`);
      if (failed && failed > 0)
        parts.push(`${failed} failed${errors?.[0] ? ` (${errors[0].message})` : ""}`);
      setResult(parts.join(", "));
      // Kept open after a failure, so what was written is not lost with it.
      if (!failed) setMode("idle");
    },
  });
  const attach = useMutation({
    mutationFn: async (picked: File[]) => {
      for (const file of picked) {
        const { url, name, mime } = await api.uploadFile(workspaceId, file, {
          appId,
          typeId: tableId,
        });
        setFiles((before) => [...before, { url, name, mime }]);
      }
    },
  });
  /** At the cursor: a field usually belongs inside the repeated part. */
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const insert = (token: string) => {
    const start = bodyRef.current?.selectionStart ?? body.length;
    const end = bodyRef.current?.selectionEnd ?? start;
    setBody(body.slice(0, start) + token + body.slice(end));
  };

  const setField = fields.find((field) => field.id === fieldId);
  const SetInput = setField ? clientRegistry.getFieldType(setField.kind)?.Input : undefined;
  const emailFields = fields.filter((field) => field.kind === "email");
  const fileFields = fields.filter((field) => FILE_KINDS.has(field.kind));

  // B57 — the prompt in front of the bulk-print link below.
  const stepUp = useStepUpGate();

  return (
    <div className="mb-3 rounded-lg border bg-indigo-50/50 px-3 py-2 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-medium">{selected.length} selected</span>
        <button
          className="text-red-600 hover:underline"
          type="button"
          onClick={() => bulkDelete.mutate()}
        >
          Delete
        </button>
        <button
          className="text-blue-600 hover:underline"
          type="button"
          onClick={() => setMode(mode === "set" ? "idle" : "set")}
        >
          Set field…
        </button>
        {onToggleFilterToSelection && (
          <button
            className={
              filterToSelection ? "font-medium text-indigo-700" : "text-blue-600 hover:underline"
            }
            type="button"
            title="Legacy filter-to-selection: narrow the table to only these rows"
            onClick={onToggleFilterToSelection}
          >
            {filterToSelection ? "Showing only selected ✕" : "Show only selected"}
          </button>
        )}
        {emailFields.length > 0 && (
          <button
            className="text-blue-600 hover:underline"
            type="button"
            onClick={() => {
              setEmailFieldId(emailFields[0]!.id);
              setMode(mode === "email" ? "idle" : "email");
            }}
          >
            Email…
          </button>
        )}
        {rowsCoverSelection && (
          <button
            className="text-blue-600 hover:underline"
            type="button"
            title="Download the selected rows as CSV (legacy export of selection)"
            onClick={downloadSelectionCsv}
          >
            CSV ↓
          </button>
        )}
        {selected.length <= 200 &&
          (docTemplates.data ?? []).map((template) => (
            <a
              key={template.id}
              className="text-blue-600 hover:underline"
              title="Render every selected record through this template — one printable page, page break per record (legacy bulk print/PDF)"
              href={`/api/workspaces/${workspaceId}/applications/${appId}/doc-templates/${template.id}/bulk?entryIds=${selected.join(",")}`}
              // B57: a bulk print is every field of up to 200 records.
              onClick={(event) =>
                stepUp.guard(
                  event,
                  `/api/workspaces/${workspaceId}/applications/${appId}/doc-templates/${template.id}/bulk?entryIds=${selected.join(",")}`,
                )
              }
              target="_blank"
              rel="noreferrer"
            >
              📄 {template.name} ×{selected.length}
            </a>
          ))}
        <button className="ml-auto text-gray-500 hover:underline" type="button" onClick={onDone}>
          Clear selection
        </button>
      </div>

      {mode === "set" && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <select
            className="rounded border px-2 py-1"
            value={fieldId}
            onChange={(event) => {
              setFieldId(event.target.value);
              setValue(undefined);
            }}
          >
            <option value="">field…</option>
            {fields
              .filter((field) => field.kind !== "calculation")
              .map((field) => (
                <option key={field.id} value={field.id}>
                  {field.name}
                </option>
              ))}
          </select>
          {setField && SetInput && (
            <SetInput
              value={value}
              onChange={setValue}
              config={setField.config}
              context={inputContext}
            />
          )}
          <button
            className="rounded bg-blue-600 px-3 py-1 text-white disabled:opacity-50"
            disabled={!fieldId || bulkSet.isPending}
            type="button"
            onClick={() => bulkSet.mutate()}
          >
            Apply to {selected.length}
          </button>
        </div>
      )}

      {mode === "email" && (
        <div className="mt-2 space-y-2">
          <div className="flex flex-wrap gap-2">
            <select
              className="rounded border px-2 py-1"
              value={emailFieldId}
              onChange={(event) => setEmailFieldId(event.target.value)}
            >
              {emailFields.map((field) => (
                <option key={field.id} value={field.id}>
                  to: {field.name}
                </option>
              ))}
            </select>
            <input
              className="flex-1 rounded border px-2 py-1"
              placeholder="Subject — {{fieldId}} placeholders allowed"
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
            />
          </div>
          <textarea
            ref={bodyRef}
            className="w-full rounded border px-2 py-1 font-mono"
            rows={4}
            placeholder={asHtml ? "<p>Rich <strong>HTML</strong> body…</p>" : "Body"}
            value={body}
            onChange={(event) => setBody(event.target.value)}
          />
          <div className="flex flex-wrap items-center gap-3" data-testid="bulk-email-options">
            <select
              aria-label="Insert a field"
              className="rounded border px-2 py-1"
              value=""
              onChange={(event) => insert(event.target.value)}
            >
              <option value="">insert a field…</option>
              {fields.map((field) => (
                <option key={field.id} value={`{{${field.id}}}`}>
                  {field.name}
                </option>
              ))}
              {grouped &&
                fields
                  .filter((field) => ["number", "money", "calculation"].includes(field.kind))
                  .map((field) => (
                    <option key={`sum ${field.id}`} value={`{{sum ${field.id}}}`}>
                      total of {field.name}
                    </option>
                  ))}
              {grouped && <option value="{{count}}">number of records</option>}
            </select>
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={grouped}
                onChange={(event) => {
                  setGrouped(event.target.checked);
                  if (event.target.checked && !body.includes("{{#each}}"))
                    setBody((before) => (before ? `${before}\n${EACH_BLOCK}` : EACH_BLOCK));
                }}
              />
              One email per address, covering all its records
            </label>
            {fileFields.map((field) => (
              <label key={field.id} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={fileFieldIds.includes(field.id)}
                  onChange={(event) =>
                    setFileFieldIds((before) =>
                      event.target.checked
                        ? [...before, field.id]
                        : before.filter((id) => id !== field.id),
                    )
                  }
                />
                Attach each record's {field.name}
              </label>
            ))}
            <label className="cursor-pointer text-blue-600 hover:underline">
              {attach.isPending ? "Uploading…" : "Attach files…"}
              <input
                className="sr-only"
                type="file"
                multiple
                disabled={attach.isPending}
                onChange={(event) => {
                  attach.mutate([...(event.target.files ?? [])]);
                  event.target.value = "";
                }}
              />
            </label>
            {files.map((file) => (
              <span key={file.url} className="rounded bg-gray-100 px-2 py-0.5 dark:bg-gray-800">
                📎 {file.name}{" "}
                <button
                  aria-label={`Remove ${file.name}`}
                  type="button"
                  onClick={() => setFiles((before) => before.filter((one) => one !== file))}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
          {grouped && (
            <p className="text-xs text-gray-500 dark:text-gray-400">
              What is between {"{{#each}}"} and {"{{/each}}"} is written once for each record. The
              rest is written once.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button
              className="rounded bg-blue-600 px-3 py-1 text-white disabled:opacity-50"
              disabled={!subject.trim() || !body.trim() || bulkEmail.isPending || attach.isPending}
              type="button"
              onClick={() => bulkEmail.mutate()}
            >
              Send to {selected.length}
            </button>
            <label className="flex items-center gap-1 text-xs text-gray-500">
              <input
                type="checkbox"
                checked={asHtml}
                onChange={(event) => setAsHtml(event.target.checked)}
              />
              HTML body
            </label>
            {/* Legacy fallbacks for users without SMTP: own mail app / webmail / clipboard. */}
            {rowsCoverSelection && selectedAddresses.length > 0 && (
              <>
                <a
                  className="text-blue-600 hover:underline"
                  href={`mailto:?bcc=${encodeURIComponent(selectedAddresses.join(","))}&subject=${encodeURIComponent(subject)}`}
                >
                  Open in mail app
                </a>
                {webmailLinks({ addresses: selectedAddresses, subject }).map((link) => (
                  <a
                    key={link.name}
                    className="text-blue-600 hover:underline"
                    href={link.href}
                    target="_blank"
                    rel="noreferrer"
                    title={`Compose in ${link.name} (recipients in bcc)`}
                  >
                    {link.name}
                  </a>
                ))}
                <button
                  className="text-blue-600 hover:underline"
                  type="button"
                  onClick={() => {
                    void navigator.clipboard
                      .writeText(selectedAddresses.join("; "))
                      .then(() => setResult(`${selectedAddresses.length} addresses copied`));
                  }}
                >
                  Copy addresses
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {result && <p className="mt-1 text-green-700">{result}</p>}
      {(bulkDelete.error ?? bulkSet.error ?? bulkEmail.error ?? attach.error) && (
        <p className="mt-1 text-red-600">
          {(bulkDelete.error ?? bulkSet.error ?? bulkEmail.error ?? attach.error)?.message}
        </p>
      )}
      {stepUp.dialog}
    </div>
  );
}
