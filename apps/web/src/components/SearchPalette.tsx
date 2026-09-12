import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { useT } from "../i18n";
import { Highlight } from "../highlight";

const KIND_ICON = { app: "📦", table: "🗂", entry: "📄" } as const;

/** M42 global search: ⌘K / Ctrl-K palette over apps, tables and records. */
export default function SearchPalette() {
  const t = useT();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((previous) => !previous);
      }
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (open) inputRef.current?.focus();
    else setQ("");
  }, [open]);

  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(timer);
  }, [q]);

  const results = useQuery({
    queryKey: ["search", debounced],
    queryFn: () => api.globalSearch(debounced),
    enabled: open && debounced.length >= 2,
  });

  const go = (hit: NonNullable<typeof results.data>["hits"][number]) => {
    setOpen(false);
    if (hit.kind === "entry" && hit.entryId && hit.typeId) {
      void navigate({
        to: "/w/$workspaceId/a/$appId/t/$typeId/e/$entryId",
        params: {
          workspaceId: hit.workspaceId,
          appId: hit.appId,
          typeId: hit.typeId,
          entryId: hit.entryId,
        },
      });
    } else {
      void navigate({
        to: "/w/$workspaceId/a/$appId",
        params: { workspaceId: hit.workspaceId, appId: hit.appId },
      });
    }
  };

  return (
    <>
      <button
        className="rounded border px-1.5 py-0.5 text-xs text-gray-500 hover:bg-gray-50"
        type="button"
        title={`${t("search.title")} (Ctrl/⌘ K)`}
        onClick={() => setOpen(true)}
      >
        🔍 <span className="hidden sm:inline">⌘K</span>
      </button>
      {open && (
        // biome-ignore lint/a11y/noStaticElementInteractions: backdrop click-to-close is a mouse-only convenience; Escape (above) already closes it for keyboard/AT users
        // biome-ignore lint/a11y/useKeyWithClickEvents: see above
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/30 pt-[15vh]"
          onClick={() => setOpen(false)}
        >
          {/* biome-ignore lint/a11y/noStaticElementInteractions: only stops the backdrop's click-to-close from firing when clicking inside the palette; not a control of its own */}
          {/* biome-ignore lint/a11y/useKeyWithClickEvents: see above */}
          <div
            className="w-full max-w-lg rounded-xl border bg-white shadow-xl dark:bg-gray-900"
            onClick={(event) => event.stopPropagation()}
          >
            <input
              ref={inputRef}
              className="w-full rounded-t-xl border-b bg-transparent px-4 py-3 outline-none"
              placeholder={t("search.placeholder")}
              value={q}
              onChange={(event) => setQ(event.target.value)}
            />
            <ul className="max-h-80 overflow-y-auto p-2 text-sm">
              {(results.data?.hits ?? []).map((hit, index) => (
                <li key={index}>
                  <button
                    className="flex w-full items-baseline gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-gray-100 dark:hover:bg-gray-800"
                    type="button"
                    onClick={() => go(hit)}
                  >
                    <span>{KIND_ICON[hit.kind]}</span>
                    <span className="truncate font-medium">
                      <Highlight text={hit.label || "(untitled)"} query={debounced} />
                    </span>
                    <span className="ml-auto shrink-0 text-xs text-gray-500 dark:text-gray-400">
                      {hit.workspaceName} · {hit.appName}
                      {hit.kind === "entry" && hit.tableName ? ` · ${hit.tableName}` : ""}
                    </span>
                  </button>
                </li>
              ))}
              {debounced.length >= 2 && results.data?.hits.length === 0 && (
                <li className="px-2 py-2 text-gray-500 dark:text-gray-400">
                  {t("search.noResults")}
                </li>
              )}
              {debounced.length < 2 && (
                <li className="px-2 py-2 text-gray-500 dark:text-gray-400">{t("search.hint")}</li>
              )}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
