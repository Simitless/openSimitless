import { invalidateSoon } from "../invalidateSoon";
import { publicPageUrl } from "../addresses";
import { useAppsOrigin } from "../appsOrigin";
import { EmbedHostProvider } from "@simitless/plugin-sdk/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { api, PAGE_KIND } from "../api";
import { authClient } from "../auth-client";
import CommentsPanel from "../components/CommentsPanel";
import EmbedSnippet from "../components/EmbedSnippet";
import EntryFormPanel from "../components/EntryFormPanel";
import LinkedFrom from "../components/LinkedFrom";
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
  const session = authClient.useSession();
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
        <p className="text-gray-500 dark:text-gray-400">…</p>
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
              // B82 P2 — a page is written, not submitted. It saves as it is
              // typed, like every other existing record; the form is the
              // page, so there is no Done.
              onAutosave={async (data) => {
                await api.updateEntry(workspaceId, appId, pageType!.id, pageId, data);
                // With the server's announcement of it, not before it.
                invalidateSoon(queryClient, ["entries", workspaceId, appId]);
              }}
              alwaysOpen
              onCancel={() => setResetKey((key) => key + 1)}
              lockScope={{ workspaceId, appId, typeId: pageType!.id, entryId: pageId }}
            />
          </EmbedHostProvider>

          <div className="mt-6 border-t pt-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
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

          <PublishControl workspaceId={workspaceId} appId={appId} pageId={pageId} />
          <LandingControl workspaceId={workspaceId} appId={appId} pageId={pageId} />
          <PortalControl workspaceId={workspaceId} appId={appId} pageId={pageId} />

          {/* M60 P2 — a page is a record, so it gets the record's backlinks
              and the record's thread. */}
          {pageType && (
            <LinkedFrom
              workspaceId={workspaceId}
              appId={appId}
              entryId={pageId}
              typeId={pageType.id}
            />
          )}

          {pageType && (
            <CommentsPanel
              workspaceId={workspaceId}
              appId={appId}
              entryId={pageId}
              typeId={pageType.id}
              currentUserId={session.data?.user?.id ?? null}
            />
          )}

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

/**
 * B27 — publishing a page.
 *
 * M60 P2 built the server half of this and no UI for it, which left the
 * capability, the route and the public boundary all correct and all
 * unreachable. The control is deliberately plain: an unguessable token IS the
 * grant, so the only two states worth showing are "not published" and "here is
 * the link, and here is how to take it back".
 */
function PublishControl({
  workspaceId,
  appId,
  pageId,
}: {
  workspaceId: string;
  appId: string;
  pageId: string;
}) {
  const queryClient = useQueryClient();
  const key = ["page-share", workspaceId, appId, pageId];
  const share = useQuery({
    queryKey: key,
    queryFn: () => api.pageShare(workspaceId, appId, pageId),
  });
  const invalidate = () => void queryClient.invalidateQueries({ queryKey: key });
  const publish = useMutation({
    mutationFn: () => api.sharePage(workspaceId, appId, pageId),
    onSuccess: invalidate,
  });
  const revoke = useMutation({
    mutationFn: () => api.revokePageShare(workspaceId, appId, pageId),
    onSuccess: invalidate,
  });

  const token = share.data?.token ?? null;
  const url = token ? `${window.location.origin}/p/page/${token}` : null;

  return (
    <div className="mt-6 border-t pt-4" data-testid="page-publish">
      <p className="mb-2 font-semibold text-gray-500 dark:text-gray-400 text-xs uppercase tracking-wide">
        Publish
      </p>
      {!token ? (
        <>
          <button
            type="button"
            className="rounded-lg border px-3 py-1 text-sm disabled:opacity-50"
            disabled={publish.isPending}
            onClick={() => publish.mutate()}
          >
            Publish to a public link
          </button>
          <p className="mt-1 text-gray-500 dark:text-gray-400 text-xs">
            Anyone with the link can read this page. Embedded views appear only if you have
            published them in their own right.
          </p>
          {publish.isError && <p className="mt-1 text-red-600 text-xs">{publish.error.message}</p>}
        </>
      ) : (
        <div className="text-sm">
          <p className="mb-1 break-all">
            <a
              className="text-blue-600 underline"
              href={url ?? "#"}
              target="_blank"
              rel="noreferrer"
            >
              {url}
            </a>
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className="text-blue-600 text-xs hover:underline"
              onClick={() => void navigator.clipboard?.writeText(url ?? "")}
            >
              Copy link
            </button>
            <button
              type="button"
              className="text-red-600 text-xs hover:underline disabled:opacity-50"
              disabled={revoke.isPending}
              onClick={() => revoke.mutate()}
            >
              Unpublish
            </button>
          </div>
          {url && <EmbedSnippet url={url} title="Published page" />}
        </div>
      )}
    </div>
  );
}

/**
 * B27 P2 — nominate this page as the app's landing.
 *
 * Independent of the share above, and deliberately so: a landing is reached
 * at the app's own public URL, with no token. A share token is unguessable by
 * design, which is exactly wrong for the URL you put on a business card.
 *
 * One page per app, so this is a radio rather than a toggle in spirit —
 * nominating this page replaces whichever page held it before. Saying that in
 * the copy is cheaper than a confirmation nobody reads.
 */
function LandingControl({
  workspaceId,
  appId,
  pageId,
}: {
  workspaceId: string;
  appId: string;
  pageId: string;
}) {
  const queryClient = useQueryClient();
  const apps = useQuery({
    queryKey: ["applications", workspaceId],
    queryFn: () => api.applications(workspaceId),
  });
  const application = (apps.data ?? []).find((one) => one.id === appId);
  const current = application?.config?.landingPageId ?? null;
  const isLanding = current === pageId;

  const setLanding = useMutation({
    mutationFn: (landingPageId: string | null) =>
      api.updateApplication(workspaceId, appId, { config: { landingPageId } }),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["applications", workspaceId] }),
    onError: () => setIntent(null),
  });

  /**
   * What the box shows while the write is in flight.
   *
   * It is controlled by a server query, so a plain `checked={isLanding}` snaps
   * back to the old state the instant it is clicked and only moves when the
   * round trip lands. To a person that reads as a control that does not work;
   * to Playwright it reads as "clicking the checkbox did not change its state",
   * which is how it was found.
   *
   * Held here rather than derived from the mutation's own pending flag,
   * deliberately: the flag lives in React Query's store and the re-render it
   * causes is *scheduled*, so the paint immediately after the click can still
   * carry the old value. A state update made inside the change handler is part
   * of the same render pass as the click. The intent is dropped as soon as the
   * server agrees with it, so a failed write falls back to the truth rather
   * than leaving the box lying.
   */
  const [intent, setIntent] = useState<boolean | null>(null);
  const checked = intent ?? isLanding;
  if (intent !== null && intent === isLanding) setIntent(null);

  const appsOrigin = useAppsOrigin(workspaceId);
  const landingUrl = publicPageUrl("open", workspaceId, appId, appsOrigin, window.location.origin);

  return (
    <div className="mt-4 border-t pt-3" data-testid="page-landing">
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-1"
          checked={checked}
          disabled={setLanding.isPending || apps.isLoading}
          onChange={(event) => {
            setIntent(event.target.checked);
            setLanding.mutate(event.target.checked ? pageId : null);
          }}
        />
        <span>
          Use as this app's landing page
          <span className="block text-gray-500 dark:text-gray-400 text-xs">
            Shown to anyone visiting{" "}
            <a className="underline" href={landingUrl} target="_blank" rel="noreferrer">
              {landingUrl}
            </a>
            {current && !isLanding ? " — replacing the page that holds it now." : "."}
          </span>
        </span>
      </label>
      {setLanding.isError && (
        <p className="mt-1 text-red-600 text-xs">{setLanding.error.message}</p>
      )}
    </div>
  );
}

/**
 * M60 — showing a page to the app's portal end-users.
 *
 * The third of the three ways a page can leave the maker's workspace, and they
 * are deliberately three rather than one: a **share** hands a stranger an
 * unguessable URL, a **landing** puts a page at the app's own front door, and
 * this one shows it to the people who signed in to the portal. Each answers a
 * different question about who, so each is its own control rather than a
 * "visibility" dropdown that would make them look like settings of one thing.
 *
 * The list lives on the app (`config.portalPageIds`) rather than as a flag on
 * the page, which is what lets the portal build its navigation from one read —
 * and what lets the maker put the pages in the order a reader should meet them.
 * This control appends and removes; ordering is the app-settings screen's job
 * if it is ever wanted.
 */
function PortalControl({
  workspaceId,
  appId,
  pageId,
}: {
  workspaceId: string;
  appId: string;
  pageId: string;
}) {
  const queryClient = useQueryClient();
  const apps = useQuery({
    queryKey: ["applications", workspaceId],
    queryFn: () => api.applications(workspaceId),
  });
  const application = (apps.data ?? []).find((one) => one.id === appId);
  const chosen = application?.config?.portalPageIds ?? [];
  const inPortal = chosen.includes(pageId);

  const setPortal = useMutation({
    mutationFn: (next: boolean) =>
      api.updateApplication(workspaceId, appId, {
        config: {
          portalPageIds: next ? [...chosen, pageId] : chosen.filter((id) => id !== pageId),
        },
      }),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["applications", workspaceId] }),
    onError: () => setIntent(null),
  });

  // Same sentinel as the landing box above, for the same reason: the checkbox
  // is controlled by a server query, so without it a click reads as a control
  // that does nothing until the round trip lands.
  const [intent, setIntent] = useState<boolean | null>(null);
  const checked = intent ?? inPortal;
  if (intent !== null && intent === inPortal) setIntent(null);

  return (
    <div className="mt-4 border-t pt-3" data-testid="page-portal">
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-1"
          checked={checked}
          disabled={setPortal.isPending || apps.isLoading}
          onChange={(event) => {
            setIntent(event.target.checked);
            setPortal.mutate(event.target.checked);
          }}
        />
        <span>
          Show in this app's portal
          <span className="block text-gray-500 dark:text-gray-400 text-xs">
            Readable by the end-users who have signed in to the portal — prose only, no records. An
            embedded view draws live data only if that view is published in its own right.
          </span>
        </span>
      </label>
      {setPortal.isError && <p className="mt-1 text-red-600 text-xs">{setPortal.error.message}</p>}
    </div>
  );
}
