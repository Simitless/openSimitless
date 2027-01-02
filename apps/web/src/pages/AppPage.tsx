import type { AppViewContext } from "@simitless/plugin-sdk/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import { lazy, type MouseEvent, Suspense, useEffect, useRef, useState } from "react";
import { toPublicPath } from "../addresses";
import { api, OBJECT_KIND, PAGE_KIND } from "../api";
import { brandOf, useLook } from "../components/AppTheme";
import AppSettingsPanel from "../components/AppSettingsPanel";
import AppSmtpPanel from "../components/AppSmtpPanel";
import BuildToggle from "../components/BuildToggle";
import AskAiPanel from "../components/AskAiPanel";
import DocTemplatesPanel from "../components/DocTemplatesPanel";
import EditDrawer from "../components/EditDrawer";
import EntriesArea from "../components/EntriesArea";
import PagesTree from "../components/PagesTree";
import QuickTour from "../components/QuickTour";
import SchemaPanel from "../components/SchemaPanel";
import { useStepUpGate } from "../components/StepUpGate";
import { useT } from "../i18n";
import { EntityIcon } from "../icons";
import { getLicence } from "../licences";
import { clientRegistry } from "../plugins";
import { useUrlEnum } from "../urlState";
import { useAppBuilding } from "../appBuilding";
import NotFoundPage from "./NotFoundPage";

// Lazy so ECharts (used by the `dash` app view) stays out of the main bundle.
const DashboardInline = lazy(() => import("../components/dashboardRender"));

type DrawerSurface = "schema" | "documents" | "email" | "settings";

/**
 * M43 follow-up 2 — the edit panels are addressed by `?edit=`, as legacy's
 * were. A drawer somebody is looking at can be linked to, survives a reload,
 * and closes on Back; see `urlState.ts` for why that is worth a query param.
 */
const DRAWERS = ["schema", "documents", "email", "settings"] as const;

/**
 * M43/M44 layout: entering an app shows its configured **main view** (a
 * pluggable AppView — legacy AppViewsConfig: lists, sun, puzzle, …).
 * Selecting a table switches to that table's data screen. Tables and the
 * app menu live in the left drawer; configuration surfaces open in right
 * slide-overs.
 */
export default function AppPage() {
  // Two routes render this screen — the app, and one table of it — so the
  // params are read loosely and the table's id is simply absent on the first.
  const {
    workspaceId,
    appId,
    typeId: selectedTableId = null,
  } = useParams({ strict: false }) as {
    workspaceId: string;
    appId: string;
    typeId?: string;
  };
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const t = useT();
  // B57 — the prompt in front of the bulk-export link below.
  const stepUp = useStepUpGate();

  const applications = useQuery({
    queryKey: ["applications", workspaceId],
    queryFn: () => api.applications(workspaceId),
  });
  const application = applications.data?.find((candidate) => candidate.id === appId);
  // What it looks like, or what it is about to: a theme being chosen is worn.
  const look = useLook(appId, application?.config);

  const types = useQuery({
    queryKey: ["types", workspaceId, appId],
    queryFn: () => api.types(workspaceId, appId),
  });
  const dashboards = useQuery({
    queryKey: ["dashboards", workspaceId, appId],
    queryFn: () => api.dashboards(workspaceId, appId),
  });

  const allTypes = types.data ?? [];
  const tables = allTypes.filter((node) => node.kind === OBJECT_KIND && node.parentId === null);
  // Use or build — see buildMode.ts. Everything below that changes the app
  // rather than its data asks `building`, and asks `access` which part.
  const { access, canBuild, building, setBuilding } = useAppBuilding(workspaceId, appId);
  const maySchema = (typeId?: string) =>
    building && access.can("schema.edit", { appId, typeId: typeId ?? null });
  const mayApp = (capability: string) => building && access.can(capability, { appId });
  /**
   * Whether a table's records screen offers its schema.
   *
   * While building, yes. In use, only for a table with no fields: that table
   * cannot be used at all yet, and telling the one person who can fix it to
   * "ask somebody with access" would be wrong twice. Opening the panel is a
   * `?edit=` link like any other, so it switches to build on the way.
   */
  const offersSchema = (typeId: string) =>
    access.can("schema.edit", { appId, typeId }) &&
    (building || !allTypes.some((node) => node.parentId === typeId && node.kind !== OBJECT_KIND));
  const hasPageType = allTypes.some((node) => node.kind === PAGE_KIND && node.parentId === null);
  // Workflows is where a guided wizard is started, which is *using* the app —
  // so the link stays in use mode when there is one to start. Only asked
  // then: a builder sees the link regardless.
  const wizards = useQuery({
    queryKey: ["wizards", workspaceId, appId],
    queryFn: () => api.wizards(workspaceId, appId),
    enabled: !building,
  });
  const showDashboards = building || (dashboards.data?.length ?? 0) > 0;
  const showWorkflows = building || (wizards.data?.length ?? 0) > 0;
  // In use mode the "App" heading can have nothing under it; a heading over
  // nothing is a question the reader cannot answer.
  const showAppMenu =
    building ||
    showDashboards ||
    showWorkflows ||
    Boolean(application?.config?.termsUrl) ||
    Boolean(getLicence(application?.config?.licence));
  // null = show the app main view (the landing); otherwise the table's data.
  // M43 follow-up 3 put the selected table in the address bar as `?table=`,
  // which is what let the breadcrumb name it and made a table a link somebody
  // can send. It is a path now (`…/t/projects`, router.tsx): a table is a
  // place, and a query parameter on the app's address said it was an option.
  //
  // `panel` opens an edit drawer on arrival. It travels in the navigation
  // itself rather than as a `setDrawer` afterwards, because `setDrawer` writes
  // to the address of the page being *left* and the navigation then replaces
  // that address — the drawer would open and close in one frame.
  const setSelectedTableId = (
    typeId: string | null,
    panel?: DrawerSurface,
    // `?new=1` opens the table's new-record form on arrival (#523), read by
    // EntriesTable when it mounts, so the same address works in a new tab.
    newRecord = false,
  ) => {
    // `?ppv=` — the saved view a link names (B17) — rides along. On the app's
    // front page the tables are drawn inline with that view applied, and
    // opening one of them properly must not quietly drop it. A view that
    // belongs to some other table is ignored by the table that receives it.
    //
    // Except from one table to another (B100). There the view in the address
    // is the one the table being left wrote for itself, it cannot belong to
    // the table being opened, and a table with no views of its own would
    // keep it in its address for somebody to copy.
    const betweenTables = selectedTableId !== null && typeId !== null && typeId !== selectedTableId;
    const view = betweenTables ? null : new URLSearchParams(window.location.search).get("ppv");
    const search = {
      ...(view ? { ppv: view } : {}),
      ...(panel ? { edit: panel } : {}),
      // A number, not "1": the router writes search values as JSON, and the
      // string came out as `new=%221%22`, which the table did not recognise.
      ...(newRecord ? { new: 1 } : {}),
    };
    if (typeId === null) {
      void navigate({ to: "/w/$workspaceId/a/$appId", params: { workspaceId, appId }, search });
    } else {
      void navigate({
        to: "/w/$workspaceId/a/$appId/t/$typeId",
        params: { workspaceId, appId, typeId },
        search,
      });
    }
  };
  // A place in the sidebar is a link (B90), not a button that navigates: it
  // can be opened in a new tab, copied, bookmarked, and a screen reader says
  // "link". A plain click still goes through `setSelectedTableId`, which is
  // what carries `?ppv=` along. Anything else — a middle click, ctrl, cmd,
  // shift — is the browser's to handle, and what it gets is the readable
  // address (addresses.ts), which arrives cold like any pasted one.
  //
  // The address is worked out here, on every render, rather than by the
  // router's `<Link>`: that keeps the address it built when it was first
  // drawn, and an app entered by id is drawn before its name is known. Its
  // Dashboards link went on saying `/a/app_01…/dashboards` beside table links
  // that said `/a/patients/t/…` (found by B103's test, which asked).
  const linkTo = (path: string, go: () => void) => ({
    href: toPublicPath(path),
    onClick: (event: MouseEvent<HTMLAnchorElement>) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        return;
      event.preventDefault();
      go();
    },
  });
  const placeLink = (typeId: string | null) =>
    linkTo(
      typeId ? `/w/${workspaceId}/a/${appId}/t/${typeId}` : `/w/${workspaceId}/a/${appId}`,
      () => {
        setSelectedTableId(typeId);
        setNavOpen(false);
      },
    );
  const openDashboards = () =>
    void navigate({ to: "/w/$workspaceId/a/$appId/dashboards", params: { workspaceId, appId } });
  const openWorkflows = () =>
    void navigate({ to: "/w/$workspaceId/a/$appId/workflows", params: { workspaceId, appId } });
  const dashboardsLink = linkTo(`/w/${workspaceId}/a/${appId}/dashboards`, openDashboards);
  const workflowsLink = linkTo(`/w/${workspaceId}/a/${appId}/workflows`, openWorkflows);
  const selectedTable = selectedTableId
    ? tables.find((table) => table.id === selectedTableId)
    : undefined;
  const fieldsOf = (typeId: string) =>
    allTypes.filter((node) => node.parentId === typeId && node.kind !== OBJECT_KIND);
  const subTablesOf = (typeId: string) =>
    allTypes.filter((node) => node.parentId === typeId && node.kind === OBJECT_KIND);

  // The table whose config the drawers act on (falls back to the first table).
  const drawerTable = selectedTable ?? tables[0];

  const [newTableName, setNewTableName] = useState("");
  const createTable = useMutation({
    mutationFn: () =>
      api.createType(workspaceId, appId, { kind: OBJECT_KIND, name: newTableName.trim() }),
    onSuccess: (created) => {
      setNewTableName("");
      setSelectedTableId(created.id);
      void queryClient.invalidateQueries({ queryKey: ["types", workspaceId, appId] });
    },
  });

  const [requestedDrawer, setDrawer] = useUrlEnum<DrawerSurface>("edit", DRAWERS);
  // `?edit=schema` is a link into build. For somebody who may build, following
  // one *is* asking to — so it switches the mode on rather than opening a
  // panel over a screen that otherwise says "use". For anybody else the
  // parameter is somebody else's link and opens nothing.
  const drawer = canBuild ? requestedDrawer : null;
  // On a panel *arriving*, not on one being open: "Done" closes the panel by
  // walking history back, which lands a moment after the mode has changed —
  // and a rule that said "a panel is open, so build" would switch it back on.
  const lastDrawer = useRef<DrawerSurface | null>(null);
  useEffect(() => {
    if (drawer && lastDrawer.current !== drawer && !building) setBuilding(true);
    lastDrawer.current = drawer;
  }, [drawer, building, setBuilding]);
  const [navOpen, setNavOpen] = useState(false);

  // Context handed to the app main view plugin.
  const renderTableArea = (typeId: string) => {
    const node = allTypes.find((entry) => entry.id === typeId && entry.kind === OBJECT_KIND);
    if (!node) return null;
    return (
      <EntriesArea
        // An area per table (B100, below): a front page that shows one
        // table at a time, in tabs, draws each of them from this one place.
        key={typeId}
        workspaceId={workspaceId}
        appId={appId}
        table={node}
        fields={fieldsOf(typeId)}
        subTables={subTablesOf(typeId)}
        onEditSchema={offersSchema(typeId) ? () => setSelectedTableId(typeId, "schema") : undefined}
      />
    );
  };
  const appViewContext: AppViewContext = {
    workspaceId,
    appId,
    appName: application?.name ?? "App",
    appIcon: application?.icon ?? null,
    tables: tables.map((table) => ({
      id: table.id,
      name: table.name,
      icon: (table.config?.icon as string | undefined) ?? null,
    })),
    dashboards: (dashboards.data ?? []).map((dashboard) => ({
      id: dashboard.id,
      name: dashboard.name,
    })),
    openTable: (typeId) => {
      setSelectedTableId(typeId);
      setNavOpen(false);
    },
    openDashboards,
    openWorkflows,
    // B103 — the front page's places are links, like the sidebar's (B90).
    tableLink: (typeId) => placeLink(typeId),
    dashboardsLink,
    workflowsLink,
    // #523 — the count is the bounded one the table's paginator shows, asked
    // with a page of one id: the same access rules, and no rows shipped.
    countRecords: (typeId) =>
      api
        .entryIds(
          workspaceId,
          appId,
          typeId,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          1,
        )
        .then((result) => ({ count: result.total, exact: result.totalIsExact !== false })),
    // Offered only where it would work; the server still decides each save.
    newRecordLink: (typeId) =>
      access.can("data.create", { appId, typeId })
        ? {
            ...linkTo(`/w/${workspaceId}/a/${appId}/t/${typeId}`, () => {
              setSelectedTableId(typeId, undefined, true);
              setNavOpen(false);
            }),
            // After the path is made readable, not before: toPublicPath reads
            // a path, and given the query too it encoded the `?` and left the
            // table's id unreadable.
            href: `${toPublicPath(`/w/${workspaceId}/a/${appId}/t/${typeId}`)}?new=1`,
          }
        : undefined,
    renderTable: renderTableArea,
    renderDashboard: (dashboardId) => (
      <Suspense fallback={<p className="text-gray-500 dark:text-gray-400">{t("shell.loading")}</p>}>
        <DashboardInline workspaceId={workspaceId} appId={appId} dashboardId={dashboardId} />
      </Suspense>
    ),
  };

  const mainViewKind = application?.mainView?.kind ?? "lists";
  const mainViewPlugin =
    clientRegistry.getAppView(mainViewKind) ?? clientRegistry.getAppView("lists");
  const MainView = mainViewPlugin?.View;

  const navItem =
    "flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm hover:bg-gray-100 dark:hover:bg-gray-800";
  const appLicence = getLicence(application?.config?.licence);

  const navigation = (
    <nav className="flex w-56 shrink-0 flex-col gap-4" aria-label={t("app.tablesNav")}>
      <div>
        <ul className="flex flex-col gap-0.5">
          <li>
            <a
              className={`${navItem} ${selectedTable ? "" : "bg-gray-800 text-white hover:bg-gray-800 dark:bg-gray-700"}`}
              aria-current={selectedTable ? undefined : "page"}
              {...placeLink(null)}
            >
              🏠 <span className="truncate">{t("app.home")}</span>
            </a>
          </li>
        </ul>
      </div>
      <div>
        <p className="mb-1 px-3 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          {t("app.tables")}
        </p>
        <ul className="flex flex-col gap-0.5">
          {tables.map((table) => (
            <li key={table.id}>
              <a
                className={`${navItem} ${
                  selectedTable?.id === table.id
                    ? "bg-gray-800 text-white hover:bg-gray-800 dark:bg-gray-700"
                    : ""
                }`}
                aria-current={selectedTable?.id === table.id ? "page" : undefined}
                {...placeLink(table.id)}
              >
                {typeof table.config?.color === "string" ? (
                  <span
                    className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: table.config.color as string }}
                  />
                ) : (
                  "🗂"
                )}{" "}
                <span className="truncate">{table.name}</span>
              </a>
            </li>
          ))}
        </ul>
        {maySchema() && (
          <form
            className="mt-2 flex gap-1 px-1"
            onSubmit={(event) => {
              event.preventDefault();
              if (newTableName.trim()) createTable.mutate();
            }}
          >
            <input
              className="min-w-0 flex-1 rounded-lg border px-2 py-1 text-sm"
              placeholder={t("app.newTablePlaceholder")}
              value={newTableName}
              onChange={(event) => setNewTableName(event.target.value)}
            />
            <button
              className="rounded-lg border px-2 py-1 text-sm"
              type="submit"
              title={t("app.addTable")}
            >
              +
            </button>
          </form>
        )}
        {createTable.isError && (
          <p className="mt-1 px-3 text-xs text-red-600">{createTable.error.message}</p>
        )}
      </div>

      <PagesTree
        workspaceId={workspaceId}
        appId={appId}
        allTypes={allTypes}
        navItem={navItem}
        onNavigate={() => setNavOpen(false)}
        // The first page creates the app's page type, which is a schema
        // change; after that a page is content like any record.
        canCreate={hasPageType ? access.can("data.create", { appId }) : maySchema()}
      />

      {showAppMenu && (
        <div>
          <p className="mb-1 px-3 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            {t("app.appMenu")}
          </p>
          <ul className="flex flex-col gap-0.5">
            {showDashboards && (
              <li>
                <a className={navItem} {...dashboardsLink}>
                  📊 {t("app.dashboards")}
                </a>
              </li>
            )}
            {showWorkflows && (
              <li>
                <a className={navItem} {...workflowsLink}>
                  ⚡ {t("app.workflows")}
                </a>
              </li>
            )}
            {maySchema(drawerTable?.id) && (
              <li>
                <button
                  className={navItem}
                  type="button"
                  onClick={() => setDrawer("schema")}
                  disabled={!drawerTable}
                >
                  🛠 {t("app.schema")}
                </button>
              </li>
            )}
            {mayApp("app.edit") && (
              <li>
                <button
                  className={navItem}
                  type="button"
                  onClick={() => setDrawer("documents")}
                  disabled={!drawerTable}
                >
                  📄 {t("app.documents")}
                </button>
              </li>
            )}
            {mayApp("app.smtp") && (
              <li>
                <button className={navItem} type="button" onClick={() => setDrawer("email")}>
                  ✉️ {t("app.email")}
                </button>
              </li>
            )}
            {mayApp("app.edit") && (
              <li>
                <button className={navItem} type="button" onClick={() => setDrawer("settings")}>
                  ⚙️ {t("workspace.settings")}
                </button>
              </li>
            )}
            {mayApp("data.export") && (
              <li>
                {/* B57: a whole app in one zip goes through the step-up gate. */}
                <a
                  className={navItem}
                  href={`/api/workspaces/${workspaceId}/applications/${appId}/export.zip`}
                  onClick={(event) =>
                    stepUp.guard(
                      event,
                      `/api/workspaces/${workspaceId}/applications/${appId}/export.zip`,
                    )
                  }
                  data-testid="export-zip"
                >
                  🗜 {t("app.exportZip")}
                </a>
              </li>
            )}
            {application?.config?.termsUrl && (
              <li>
                <a
                  className={navItem}
                  href={application.config.termsUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  📜 {t("app.terms")}
                </a>
              </li>
            )}
            {appLicence && (
              <li>
                {appLicence.url ? (
                  <a className={navItem} href={appLicence.url} target="_blank" rel="noreferrer">
                    © {t("app.dataLicence")}
                  </a>
                ) : (
                  <span className={`${navItem} cursor-default`} title={appLicence.label}>
                    © {t("app.dataLicence")}
                  </span>
                )}
              </li>
            )}
          </ul>
        </div>
      )}
    </nav>
  );

  const brand = brandOf(look);
  // B32 (legacy `greyhead`): the header goes plain while the brand colour
  // still drives the rest of the palette — a header that reads better without
  // the tint is not a request to give up the colour everywhere else.
  const greyHeader = application?.config?.greyHeader === true;

  // A stale or mistyped address: say so, rather than render an app screen
  // around nothing. Only once the lists have answered — until then "not in
  // the list" just means "not loaded".
  if (applications.isSuccess && !application) return <NotFoundPage />;
  if (selectedTableId && types.isSuccess && !selectedTable) return <NotFoundPage />;

  return (
    <div className={`mx-auto max-w-6xl ${brand.className}`}>
      {/* B16: one brand colour → the full legacy custom-property palette. */}
      {brand.css && <style>{brand.css}</style>}
      {application?.customCss && <style>{application.customCss}</style>}
      {/* The tour is a builder's: its first line sends the reader to the
          Schema panel, which somebody using the app does not have. */}
      {building && <QuickTour />}
      {brand.color && !greyHeader && (
        <div className="mb-3 h-1 rounded" style={{ backgroundColor: brand.color }} />
      )}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-y-1">
        {/* `min-w-0` and a wrapping title: the row already wrapped, but its
          first child could not shrink, so an app called anything longer than
          a word pushed the page sideways on a phone rather than the name
          wrapping. Found by the 2026-08-14 phone walk. */}
        <span className="flex min-w-0 items-center gap-2">
          {/* Below `lg` the app's sidebar is folded away behind this. It was a
              second bare ☰, a few lines under the shell's ☰, and nothing
              said which of the two held the tables. It names where you are
              instead — the table, or Home — which is also what it changes. */}
          <button
            className="flex max-w-[45vw] shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-sm lg:hidden"
            type="button"
            aria-label={t("app.tablesNav")}
            aria-expanded={navOpen}
            data-testid="app-nav-toggle"
            onClick={() => setNavOpen((previous) => !previous)}
          >
            <span className="truncate">{selectedTable?.name ?? t("app.home")}</span>
            <span className="text-xs text-gray-500 dark:text-gray-400">{navOpen ? "▴" : "▾"}</span>
          </button>
          <span className="min-w-0">
            <h1
              className="flex flex-wrap items-center gap-x-2 break-words text-lg font-semibold"
              style={brand.title}
            >
              <EntityIcon
                icon={application?.icon}
                imageUrl={application?.config?.iconUrl}
                size={24}
              />
              {application?.name ?? "App"}
              {selectedTable && !selectedTable.config?.noTitleMain && (
                // From `lg` up. Below it the button beside the title already
                // carries the table's name, and saying it twice wraps the
                // heading onto a second line of a small screen.
                <span className="ml-1 hidden text-gray-500 dark:text-gray-400 lg:inline">
                  · {selectedTable.name}
                </span>
              )}
            </h1>
            {!selectedTable && application?.config?.description && (
              <p className="text-sm text-gray-500">{application.config.description}</p>
            )}
          </span>
        </span>
        <BuildToggle
          workspaceId={workspaceId}
          appId={appId}
          onDone={() => {
            if (drawer) setDrawer(null);
          }}
        />
      </div>
      {building && (
        <p
          className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200"
          data-testid="build-banner"
        >
          {t("build.banner")}
        </p>
      )}

      <div className="flex gap-6">
        <div className={`${navOpen ? "block" : "hidden"} lg:block`}>{navigation}</div>

        <div className="min-w-0 flex-1">
          {selectedTable ? (
            <div className="flex flex-col gap-4">
              <EntriesArea
                // B100 — an area per table, not one that is handed the next
                // table. Everything it holds is about the table it was
                // opened on: which saved view is in force, the filters, the
                // kind of view, the open record. Handed another table it
                // kept all of it, and "apply this table's default view" had
                // already happened, once, for the first.
                key={selectedTable.id}
                workspaceId={workspaceId}
                appId={appId}
                table={selectedTable}
                fields={fieldsOf(selectedTable.id)}
                subTables={subTablesOf(selectedTable.id)}
                // The table that is the screen: its list state is in the
                // address. The front page's inline tables are not.
                addressed
                onEditSchema={
                  offersSchema(selectedTable.id) ? () => setDrawer("schema") : undefined
                }
              />
              <AskAiPanel
                workspaceId={workspaceId}
                appId={appId}
                table={selectedTable}
                fields={fieldsOf(selectedTable.id)}
              />
            </div>
          ) : tables.length === 0 && !types.isLoading ? (
            <p className="text-gray-500 dark:text-gray-400">
              {/* "Add one" is an instruction only a builder can follow. */}
              {maySchema() ? t("app.noTables") : t("app.nothingYet")}
            </p>
          ) : MainView ? (
            <div data-testid="app-front">
              <MainView config={application?.mainView?.config ?? {}} context={appViewContext} />
            </div>
          ) : (
            <p className="text-gray-500 dark:text-gray-400">{t("shell.loading")}</p>
          )}
        </div>
      </div>

      {drawer === "schema" && drawerTable && (
        <EditDrawer
          title={`${t("app.schema")} — ${drawerTable.name}`}
          wide
          onClose={() => setDrawer(null)}
        >
          <SchemaPanel
            workspaceId={workspaceId}
            appId={appId}
            table={drawerTable}
            fields={fieldsOf(drawerTable.id)}
            subTables={subTablesOf(drawerTable.id)}
            allTables={tables.map((node) => ({ id: node.id, name: node.name }))}
            parentFields={drawerTable.parentId ? fieldsOf(drawerTable.parentId) : []}
          />
        </EditDrawer>
      )}
      {drawer === "documents" && drawerTable && (
        <EditDrawer title={t("app.documents")} wide onClose={() => setDrawer(null)}>
          <DocTemplatesPanel
            workspaceId={workspaceId}
            appId={appId}
            table={drawerTable}
            fields={fieldsOf(drawerTable.id)}
            defaultOpen
          />
        </EditDrawer>
      )}
      {drawer === "email" && (
        <EditDrawer title={t("app.email")} onClose={() => setDrawer(null)}>
          <AppSmtpPanel workspaceId={workspaceId} appId={appId} defaultOpen />
        </EditDrawer>
      )}
      {drawer === "settings" && application && (
        <EditDrawer title={t("workspace.settings")} wide onClose={() => setDrawer(null)}>
          <AppSettingsPanel workspaceId={workspaceId} application={application} defaultOpen />
        </EditDrawer>
      )}
      {stepUp.dialog}
    </div>
  );
}
