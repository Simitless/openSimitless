import { EmbedHostProvider } from "@simitless/plugin-sdk/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { api, PAGE_KIND } from "../api";
import EntryFormPanel from "../components/EntryFormPanel";
import { usePageEmbedHost } from "../components/PageEmbeds";
import { useT } from "../i18n";

/**
 * M60 P1: one notebook page — a title + rich-text body, edited through the
 * same `EntryFormPanel` any other record uses (so collab, field locks and
 * ACL all apply unchanged), with its sub-pages listed below.
 *
 * M60 P2 adds the embed host around it. It wraps only the page's own form:
 * the same `richtext` field in an ordinary table has no host and behaves
 * exactly as it did — prose that can contain live data is a notebook feature,
 * not a change to every rich-text field in the platform.
 */
export default function PagePage() {
  const { workspaceId, appId, pageId } = useParams({
    from: "/w/$workspaceId/a/$appId/pages/$pageId",
  });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const t = useT();

  const types = useQuery({
    queryKey: ["types", workspaceId, appId],
    queryFn: () => api.types(workspaceId, appId),
  });
  const pageType = (types.data ?? []).find(
    (node) => node.kind === PAGE_KIND && node.parentId === null,
  );
  const titleField = pageType
    ? types.data?.find((node) => node.parentId === pageType.id && node.kind === "text")
    : undefined;
  const bodyField = pageType
    ? types.data?.find((node) => node.parentId === pageType.id && node.kind === "richtext")
    : undefined;
  const fields = [titleField, bodyField].filter((field) => field !== undefined);

  const detail = useQuery({
    queryKey: ["entries", workspaceId, appId, pageType?.id, pageId],
    queryFn: () => api.entry(workspaceId, appId, pageType!.id, pageId),
    enabled: Boolean(pageType),
  });

  const subPages = useQuery({
    queryKey: ["entries", workspaceId, appId, pageType?.id, "children", pageId],
    queryFn: () => api.entries(workspaceId, appId, pageType!.id, undefined, undefined, pageId),
    enabled: Boolean(pageType),
  });

  const embedHost = usePageEmbedHost(workspaceId, appId);

  const invalidateEntries = () =>
    void queryClient.invalidateQueries({ queryKey: ["entries", workspaceId, appId] });

  // `EntryFormPanel` seeds its edit buffer from `initial` once, at mount —
  // bumping this key remounts it, either to discard an unsaved edit (Cancel)
  // or to pick up the server-normalized value after a save (e.g. sanitized
  // richtext HTML).
  const [resetKey, setResetKey] = useState(0);

  const update = useMutation({
    mutationFn: (data: Record<string, unknown>) =>
      api.updateEntry(workspaceId, appId, pageType!.id, pageId, data),
    onSuccess: () => {
      invalidateEntries();
      setResetKey((key) => key + 1);
    },
  });
  const remove = useMutation({
    mutationFn: () => api.deleteEntry(workspaceId, appId, pageType!.id, pageId),
    onSuccess: () => {
      invalidateEntries();
      void navigate({ to: "/w/$workspaceId/a/$appId", params: { workspaceId, appId } });
    },
  });
  const addSubPage = useMutation({
    mutationFn: () =>
      api.createEntry(workspaceId, appId, {
        typeId: pageType!.id,
        parentId: pageId,
        data: titleField ? { [titleField.id]: t("page.untitled") } : {},
      }),
    onSuccess: (created) => {
      invalidateEntries();
      void navigate({
        to: "/w/$workspaceId/a/$appId/pages/$pageId",
        params: { workspaceId, appId, pageId: created.id },
      });
    },
  });

  const entry = detail.data?.entry;
  const title =
    titleField && entry && typeof entry.data[titleField.id] === "string"
      ? (entry.data[titleField.id] as string) || t("page.untitled")
      : t("page.untitled");

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <Link
        className="mb-4 inline-block text-sm text-blue-600 hover:underline"
        to="/w/$workspaceId/a/$appId"
        params={{ workspaceId, appId }}
      >
        ← {t("page.back")}
      </Link>
      {!entry ? (
        <p className="text-gray-400">…</p>
      ) : (
        <>
          <h1 className="mb-4 text-2xl font-bold">{title}</h1>
          <EmbedHostProvider host={embedHost}>
            <EntryFormPanel
              key={resetKey}
              fields={fields}
              initial={entry.data}
              pending={update.isPending}
              error={update.error}
              onSave={(data) => update.mutate(data)}
              onCancel={() => setResetKey((key) => key + 1)}
              lockScope={{ workspaceId, appId, typeId: pageType!.id, entryId: pageId }}
            />
          </EmbedHostProvider>

          <div className="mt-6 border-t pt-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
              {t("page.subpages")}
            </p>
            <ul className="mb-2 flex flex-col gap-0.5">
              {(subPages.data ?? []).map((sub) => (
                <li key={sub.id}>
                  <Link
                    className="block rounded-lg px-2 py-1 text-sm hover:bg-gray-100 dark:hover:bg-gray-800"
                    to="/w/$workspaceId/a/$appId/pages/$pageId"
                    params={{ workspaceId, appId, pageId: sub.id }}
                  >
                    📄{" "}
                    {titleField && typeof sub.data[titleField.id] === "string"
                      ? (sub.data[titleField.id] as string) || t("page.untitled")
                      : t("page.untitled")}
                  </Link>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="rounded-lg border px-3 py-1 text-sm disabled:opacity-50"
              disabled={addSubPage.isPending}
              onClick={() => addSubPage.mutate()}
            >
              {t("page.addSubpage")}
            </button>
          </div>

          <div className="mt-6 border-t pt-4">
            <button
              type="button"
              className="text-sm text-red-600 hover:underline disabled:opacity-50"
              disabled={remove.isPending}
              onClick={() => {
                if (window.confirm(t("page.deleteConfirm"))) remove.mutate();
              }}
            >
              {t("page.delete")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
