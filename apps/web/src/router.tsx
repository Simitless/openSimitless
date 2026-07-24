import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Outlet,
  useRouterState,
} from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import AuthForm from "./AuthForm";
import { signOut, useSession } from "./auth-client";
import { isLanguage, LOCALES, useI18n } from "./i18n";
import { useTheme } from "./theme";
import Breadcrumbs from "./components/Breadcrumbs";
import NotificationBell from "./components/NotificationBell";
import SearchPalette from "./components/SearchPalette";
import AccountPage from "./pages/AccountPage";
import AdminPage from "./pages/AdminPage";
import AppPage from "./pages/AppPage";
import { lazyRouteComponent } from "@tanstack/react-router";
import EntryPage from "./pages/EntryPage";
import InvitePage from "./pages/InvitePage";
import OpenAppPage from "./pages/OpenAppPage";
import PortalPage from "./pages/PortalPage";
import PublicPerspectivePage from "./pages/PublicPerspectivePage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import WorkflowsPage from "./pages/WorkflowsPage";
import WorkspacePage from "./pages/WorkspacePage";
import WorkspacesPage from "./pages/WorkspacesPage";
import WorkspaceSettingsPage from "./pages/WorkspaceSettingsPage";
import WelcomePage from "./pages/WelcomePage";
import { CommercialLanding } from "@commercial";

/** The branded landing overrides the open /welcome in a pro build (M47). */
const LandingPage = CommercialLanding ?? WelcomePage;
import { useRealtimeInvalidation } from "./useRealtime";

function AuthedShell() {
  const session = useSession();
  const queryClient = useQueryClient();
  const { t } = useI18n();
  useTheme(); // applies the stored/system preference on every page, signed-in or not
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  // Public share, open-app and password-reset pages render without a session
  // or the app chrome.
  if (
    pathname.startsWith("/welcome") ||
    pathname.startsWith("/p/") ||
    pathname.startsWith("/open/") ||
    pathname.startsWith("/portal/") ||
    pathname.startsWith("/reset-password")
  ) {
    return <Outlet />;
  }

  if (session.isPending) {
    return <div className="p-8 text-gray-400">{t("shell.loading")}</div>;
  }
  if (!session.data) {
    return <AuthForm />;
  }
  return <Shell userName={session.data.user.name || session.data.user.email} onSignOut={() => {
    void signOut().then(() => queryClient.clear());
  }} />;
}

function ThemeAndLanguage() {
  const { preference, set } = useTheme();
  const { language, setLanguage, t } = useI18n();
  return (
    <span className="flex items-center gap-1">
      <button
        className="rounded border px-1.5 py-0.5 text-xs text-gray-500 hover:bg-gray-50"
        type="button"
        title={t("theme.toggle")}
        onClick={() =>
          set(preference === "dark" ? "light" : preference === "light" ? "system" : "dark")
        }
      >
        {preference === "dark" ? "🌙" : preference === "light" ? "☀️" : "🌗"}
      </button>
      <select
        className="rounded border bg-transparent px-1 py-0.5 text-xs text-gray-500"
        title={t("lang.label")}
        value={language}
        onChange={(event) => {
          if (isLanguage(event.target.value)) setLanguage(event.target.value);
        }}
      >
        {Object.entries(LOCALES).map(([code, label]) => (
          <option key={code} value={code}>
            {label}
          </option>
        ))}
      </select>
    </span>
  );
}

function Shell({ userName, onSignOut }: { userName: string; onSignOut: () => void }) {
  useRealtimeInvalidation();
  const { t } = useI18n();
  return (
    <div className="min-h-screen font-sans">
      <header className="mb-6 border-b">
        <div className="mx-auto flex max-w-5xl flex-wrap items-baseline justify-between gap-y-2 px-4 py-4 sm:px-6">
          <Link to="/" className="text-xl font-bold">
            Simitless
          </Link>
          <div className="flex flex-wrap items-baseline gap-3 text-sm">
            <SearchPalette />
            <ThemeAndLanguage />
            <NotificationBell />
            <Link to="/account" className="max-w-40 truncate text-gray-500 hover:underline">
              {userName}
            </Link>
            <button className="text-blue-600 hover:underline" type="button" onClick={onSignOut}>
              {t("shell.signOut")}
            </button>
          </div>
        </div>
      </header>
      <Breadcrumbs />
      <main className="px-4 pb-16 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}

const rootRoute = createRootRoute({ component: AuthedShell });

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: WorkspacesPage,
});

const workspaceRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/w/$workspaceId",
  component: WorkspacePage,
});

const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/w/$workspaceId/a/$appId",
  component: AppPage,
});

const dashboardsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/w/$workspaceId/a/$appId/dashboards",
  // Lazy: keeps ECharts (M40) out of the main bundle.
  component: lazyRouteComponent(() => import("./pages/DashboardsPage")),
});

const workflowsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/w/$workspaceId/a/$appId/workflows",
  component: WorkflowsPage,
});

const inviteRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/invite/$token",
  component: InvitePage,
});

const entryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/w/$workspaceId/a/$appId/e/$entryId",
  component: EntryPage,
});

const publicPerspectiveRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/p/$token",
  component: PublicPerspectivePage,
});

const openAppRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/open/$workspaceId/$appId",
  component: OpenAppPage,
});

const portalRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/portal/$workspaceId/$appId",
  component: PortalPage,
});

const resetPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/reset-password",
  component: ResetPasswordPage,
});

const welcomeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/welcome",
  component: LandingPage,
});

const accountRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/account",
  component: AccountPage,
});

const adminRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/admin",
  component: AdminPage,
});

const workspaceSettingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/w/$workspaceId/settings",
  component: WorkspaceSettingsPage,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  workspaceRoute,
  appRoute,
  dashboardsRoute,
  workflowsRoute,
  inviteRoute,
  entryRoute,
  publicPerspectiveRoute,
  openAppRoute,
  portalRoute,
  resetPasswordRoute,
  welcomeRoute,
  accountRoute,
  adminRoute,
  workspaceSettingsRoute,
]);

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
