import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { api, OBJECT_KIND } from "../api";
import { useT } from "../i18n";
import { EntityIcon } from "../icons";
import { useUrlParam } from "../urlState";
import { useAppBuilding } from "../appBuilding";

/**
 * M43 (legacy pageBreadcrumbs): workspace / app / table trail under the header.
 * Renders nothing on top-level pages.
 *
 * The **table** crumb and the app's **[⋮] menu** are M43's follow-ups 3, and
 * they arrived together for one reason: both need the screen's state to be in
 * the address bar. The breadcrumb lives in the shell, above every page, and
 * cannot see a `useState` inside one — so the table is part of the path
 * (`…/t/projects`, once `?table=`) and the edit panels are `?edit=` (see
 * `urlState.ts`), which also makes each of them a link somebody can send.
 *
 * The table crumb is a link, and it shows on a record's page too: the record's
 * address is the table's with `/e/…` on the end, so "up one" is always there.
 *
 * The menu is legacy's app hub: the shortcuts that belong to an application
 * rather than to whatever is on screen. It is on the crumb because that is
 * where legacy put it and because the crumb is the one part of the chrome that
 * is always about the app you are in.
 */
export default function Breadcrumbs() {
  const params = useParams({ strict: false }) as {
    workspaceId?: string;
    appId?: string;
    typeId?: string;
    entryId?: string;
  };
  const tableId = params.typeId ?? null;
  const { building } = useAppBuilding(params.workspaceId, params.appId);
  const navigate = useNavigate();
  const t = useT();
  const [menuOpen, setMenuOpen] = useState(false);
  const [, setDrawer] = useUrlParam("edit");

  const workspaces = useQuery({
    queryKey: ["workspaces"],
    queryFn: api.workspaces,
    enabled: Boolean(params.workspaceId),
  });
  const applications = useQuery({
    queryKey: ["applications", params.workspaceId],
    queryFn: () => api.applications(params.workspaceId!),
    enabled: Boolean(params.workspaceId && params.appId),
  });
  const types = useQuery({
    queryKey: ["types", params.workspaceId, params.appId],
    queryFn: () => api.types(params.workspaceId!, params.appId!),
    enabled: Boolean(params.workspaceId && params.appId && tableId),
  });

  if (!params.workspaceId) return null;
  const workspace = workspaces.data?.find((candidate) => candidate.id === params.workspaceId);
  const application = applications.data?.find((candidate) => candidate.id === params.appId);
  const table = (types.data ?? []).find(
    (node) => node.id === tableId && node.kind === OBJECT_KIND && node.parentId === null,
  );

  const link = "hover:text-gray-600 hover:underline dark:hover:text-gray-200";
  const menuItem =
    "block w-full px-3 py-1.5 text-left text-sm hover:bg-gray-100 dark:hover:bg-gray-800";
  const shortcut = (surface: string) => () => {
    setMenuOpen(false);
    setDrawer(surface);
  };

  return (
    /* Wraps. Three names — workspace, app, table — in one unwrapping row are
      wider than a phone as soon as any of them is more than a word or two,
      and the trail then dragged the whole page sideways rather than being
      truncated or wrapped. Found by the 2026-08-14 phone walk. */
    <nav
      className="mx-auto -mt-3 mb-3 flex max-w-6xl flex-wrap items-center gap-x-1 gap-y-0.5 px-4 text-sm text-gray-500 dark:text-gray-400 sm:px-6"
      data-testid="breadcrumbs"
      /* B76 — named, because an app screen carries two navigation landmarks
         and a screen reader offering "navigation, navigation" has told the
         reader nothing. The name says what this one is for rather than what
         it is called: "breadcrumb" is a developer's word. */
      aria-label={t("breadcrumbs.label")}
    >
      <Link className={link} to="/">
        ⌂
      </Link>
      <span>/</span>
      <Link className={link} to="/w/$workspaceId" params={{ workspaceId: params.workspaceId }}>
        <EntityIcon
          icon={workspace?.settings?.icon}
          imageUrl={workspace?.settings?.iconUrl}
          size={16}
          className="mr-1"
        />
        {workspace?.name ?? "…"}
      </Link>
      {params.appId && (
        <>
          <span>/</span>
          <Link
            className={link}
            to="/w/$workspaceId/a/$appId"
            params={{ workspaceId: params.workspaceId, appId: params.appId }}
          >
            <EntityIcon
              icon={application?.icon}
              imageUrl={application?.config?.iconUrl}
              size={16}
              className="mr-1"
            />
            {application?.name ?? "…"}
          </Link>
          {/* The hub is all build shortcuts but two, so it is a builder's
              menu and shows while building. Dashboards and workflows are in
              the app's own sidebar for everybody else. */}
          {building && (
            <div className="relative">
              <button
                type="button"
                aria-label={t("breadcrumbs.appMenu")}
                aria-expanded={menuOpen}
                className="px-1 hover:text-gray-600 dark:hover:text-gray-200"
                data-testid="crumb-app-menu"
                onClick={() => setMenuOpen((open) => !open)}
              >
                ⋮
              </button>
              {menuOpen && (
                <>
                  {/* Click anywhere to dismiss: a menu that only closes on its own
                    button is one people leave open by accident. */}
                  <button
                    type="button"
                    aria-hidden
                    tabIndex={-1}
                    className="fixed inset-0 z-10 cursor-default"
                    onClick={() => setMenuOpen(false)}
                  />
                  <div className="absolute left-0 z-20 mt-1 w-48 rounded-lg border bg-white py-1 shadow-lg dark:bg-gray-900">
                    <button type="button" className={menuItem} onClick={shortcut("schema")}>
                      {t("app.schema")}
                    </button>
                    <button type="button" className={menuItem} onClick={shortcut("documents")}>
                      {t("app.documents")}
                    </button>
                    <button type="button" className={menuItem} onClick={shortcut("email")}>
                      {t("app.email")}
                    </button>
                    <button type="button" className={menuItem} onClick={shortcut("settings")}>
                      {t("workspace.settings")}
                    </button>
                    <div className="my-1 border-t" />
                    <button
                      type="button"
                      className={menuItem}
                      onClick={() => {
                        setMenuOpen(false);
                        void navigate({
                          to: "/w/$workspaceId/a/$appId/dashboards",
                          params: {
                            workspaceId: params.workspaceId as string,
                            appId: params.appId as string,
                          },
                        });
                      }}
                    >
                      {t("app.dashboards")}
                    </button>
                    <button
                      type="button"
                      className={menuItem}
                      onClick={() => {
                        setMenuOpen(false);
                        void navigate({
                          to: "/w/$workspaceId/a/$appId/workflows",
                          params: {
                            workspaceId: params.workspaceId as string,
                            appId: params.appId as string,
                          },
                        });
                      }}
                    >
                      {t("app.workflows")}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </>
      )}
      {table && (
        <>
          <span>/</span>
          <Link
            className={`text-gray-500 dark:text-gray-300 ${link}`}
            to="/w/$workspaceId/a/$appId/t/$typeId"
            params={{
              workspaceId: params.workspaceId,
              appId: params.appId as string,
              typeId: table.id,
            }}
            // On the table itself the crumb is where you are, not somewhere to go.
            aria-current={params.entryId ? undefined : "page"}
          >
            <EntityIcon
              icon={table.config?.icon as string | undefined}
              size={16}
              className="mr-1"
            />
            {table.name}
          </Link>
        </>
      )}
    </nav>
  );
}
