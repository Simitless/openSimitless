import { useState } from "react";
import type { FieldInputContext } from "@simitless/plugin-sdk/client";
import { ApiError, type TypeNode } from "../api";
import { clientRegistry } from "../plugins";
import LockableField from "./LockableField";
import { useEntryFieldLocks } from "../useEntryFieldLocks";

/** Standalone (non-table) entry editor used by plugin views. */
export default function EntryFormPanel({
  fields,
  initial,
  pending,
  error,
  onSave,
  onCancel,
  context,
  lockScope,
}: {
  fields: TypeNode[];
  initial: Record<string, unknown>;
  pending: boolean;
  error: Error | null;
  onSave: (data: Record<string, unknown>) => void;
  onCancel: () => void;
  context?: FieldInputContext;
  /** When editing an existing entry: enables per-field locks (legacy fieldLocker). */
  lockScope?: { workspaceId: string; appId: string; entryId: string };
}) {
  const [data, setData] = useState<Record<string, unknown>>(initial);
  const fieldErrors = error instanceof ApiError ? error.fieldErrors : [];
  const fieldLocks = useEntryFieldLocks(
    lockScope?.workspaceId ?? "",
    lockScope?.appId ?? "",
    lockScope?.entryId ?? null,
  );

  return (
    <div className="mb-4 rounded-lg border bg-blue-50/40 p-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {fields.map((field) => {
          const fieldType = clientRegistry.getFieldType(field.kind);
          const fieldError = fieldErrors.find((candidate) => candidate.fieldId === field.id);
          const Input = fieldType?.Input;
          return (
            <label key={field.id} className="block text-sm">
              <span className="text-gray-500">
                {field.name}
                {field.config.required === true && <span className="text-red-500">*</span>}
              </span>
              <div className="mt-1">
                {Input ? (
                  lockScope ? (
                    <LockableField
                      fieldId={field.id}
                      holderId={fieldLocks.locks[field.id]}
                      holderName={fieldLocks.nameOf(fieldLocks.locks[field.id] ?? "")}
                      myId={fieldLocks.myId}
                      acquire={fieldLocks.acquire}
                      release={fieldLocks.release}
                    >
                      <Input
                        value={data[field.id]}
                        config={field.config}
                        context={context}
                        onChange={(value) =>
                          setData((previous) => {
                            const next = { ...previous };
                            if (value === null || value === undefined) delete next[field.id];
                            else next[field.id] = value;
                            return next;
                          })
                        }
                      />
                    </LockableField>
                  ) : (
                    <Input
                      value={data[field.id]}
                      config={field.config}
                      context={context}
                      onChange={(value) =>
                        setData((previous) => {
                          const next = { ...previous };
                          if (value === null || value === undefined) delete next[field.id];
                          else next[field.id] = value;
                          return next;
                        })
                      }
                    />
                  )
                ) : (
                  <span className="text-gray-400">unsupported: {field.kind}</span>
                )}
              </div>
              {fieldError && <p className="mt-1 text-xs text-red-600">{fieldError.message}</p>}
            </label>
          );
        })}
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button
          className="rounded bg-blue-600 px-4 py-1.5 text-sm text-white disabled:opacity-50"
          disabled={pending}
          type="button"
          onClick={() => onSave(data)}
        >
          Save
        </button>
        <button className="text-sm text-gray-500 hover:underline" type="button" onClick={onCancel}>
          Cancel
        </button>
        {error && fieldErrors.length === 0 && (
          <span className="text-sm text-red-600">{error.message}</span>
        )}
      </div>
    </div>
  );
}
