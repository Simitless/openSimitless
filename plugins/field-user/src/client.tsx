import { useEffect, useState } from "react";
import {
  defineClientPlugin,
  type EntryRef,
  type FieldInputProps,
  type FieldTypeClientPlugin,
} from "@simitless/plugin-sdk/client";

function useMembers(context: FieldInputProps["context"]): EntryRef[] {
  const [members, setMembers] = useState<EntryRef[]>([]);
  const list = context?.listMembers;
  useEffect(() => {
    if (!list) return;
    let cancelled = false;
    list()
      .then((found) => {
        if (!cancelled) setMembers(found);
      })
      .catch(() => setMembers([]));
    return () => {
      cancelled = true;
    };
  }, [list]);
  return members;
}

const userselect: FieldTypeClientPlugin = {
  kind: "userselect",
  Input: ({ value, onChange, context }) => {
    const members = useMembers(context);
    if (!context?.listMembers)
      return <span className="text-sm text-gray-500 dark:text-gray-400">members unavailable</span>;
    return (
      <select
        className="rounded border px-2 py-1 text-sm"
        value={typeof value === "string" ? value : ""}
        onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
      >
        <option value="">—</option>
        {members.map((member) => (
          <option key={member.id} value={member.id}>
            {member.label}
          </option>
        ))}
      </select>
    );
  },
  Cell: ({ value, context }) => {
    if (typeof value !== "string" || !value) return <span />;
    const label = context?.resolveUser?.(value) ?? `${value.slice(0, 8)}…`;
    return (
      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-sm text-emerald-800">
        {label}
      </span>
    );
  },
};

const userstags: FieldTypeClientPlugin = {
  kind: "userstags",
  Input: ({ value, onChange, context }) => {
    const members = useMembers(context);
    const ids = Array.isArray(value) ? (value as string[]) : [];
    if (!context?.listMembers)
      return <span className="text-sm text-gray-500 dark:text-gray-400">members unavailable</span>;
    return (
      <span className="flex flex-wrap items-center gap-1">
        {ids.map((id) => (
          <span
            key={id}
            className="flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-sm text-emerald-800"
          >
            {members.find((member) => member.id === id)?.label ?? `${id.slice(0, 8)}…`}
            <button
              type="button"
              className="text-emerald-300 hover:text-red-600 dark:text-red-400"
              onClick={() => {
                const next = ids.filter((candidate) => candidate !== id);
                onChange(next.length > 0 ? next : null);
              }}
            >
              ×
            </button>
          </span>
        ))}
        <select
          className="rounded border px-2 py-0.5 text-sm"
          value=""
          onChange={(event) => {
            const id = event.target.value;
            if (id && !ids.includes(id)) onChange([...ids, id]);
          }}
        >
          <option value="">Add…</option>
          {members
            .filter((member) => !ids.includes(member.id))
            .map((member) => (
              <option key={member.id} value={member.id}>
                {member.label}
              </option>
            ))}
        </select>
      </span>
    );
  },
  Cell: ({ value, context }) => {
    const ids = Array.isArray(value) ? (value as string[]) : [];
    return (
      <span className="flex flex-wrap gap-1">
        {ids.map((id) => (
          <span
            key={id}
            className="rounded-full bg-emerald-50 px-2 py-0.5 text-sm text-emerald-800"
          >
            {context?.resolveUser?.(id) ?? `${id.slice(0, 8)}…`}
          </span>
        ))}
      </span>
    );
  },
};

export default defineClientPlugin({
  name: "@simitless/field-user",
  fieldTypes: [userselect, userstags],
});
