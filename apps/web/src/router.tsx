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
import NotificationBell from "./components/NotificationBell";
import AccountPage from "./pages/AccountPage";
import AppPage from "./pages/AppPage";
import DashboardsPage from "./pages/DashboardsPage";
import EntryPage from "./pages/EntryPage";
import InvitePage from "./pages/InvitePage";
import PublicPerspectivePage from "./pages/PublicPerspectivePage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import WorkflowsPage from "./pages/WorkflowsPage";
import WorkspacePage from "./pages/WorkspacePage";
import WorkspacesPage from "./pages/WorkspacesPage";
import WorkspaceSettingsPage from "./pages/WorkspaceSettingsPage";
import { useRealtimeInvalidation } from "./useRealtime";

function AuthedShell() {
  const session = useSession();
  const queryClient = useQueryClient();
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  // Public share and password-reset pages render without a session or the app chrome.
  if (pathname.startsWith("/p/") || pathname.startsWith("/reset-password")) {
    return <Outlet />;
  }

  if (session.isPending) {
    return <div className="p-8 text-gray-400">Loading…</div>;
  }
  if (!session.data) {
    return <AuthForm />;
  }
  return <Shell userName={session.data.user.name || session.data.user.email} onSignOut={() => {
    void signOut().then(() => queryClient.clear());
  }} />;
}

function Shell({ userName, onSignOut }: { userName: string; onSignOut: () => void }) {
  useRealtimeInvalidation();
  return (
    <div className="min-h-screen font-sans">
      <header className="mb-6 border-b">
        <div className="mx-auto flex max-w-5xl items-baseline justify-between px-6 py-4">
          <Link to="/" className="text-xl font-bold">
            Simitless
          </Link>
          <div className="flex items-baseline gap-3 text-sm">
            <NotificationBell />
            <Link to="/account" className="text-gray-500 hover:underline">
              {userName}
            </Link>
            <button className="text-blue-600 hover:underline" type="button" onClick={onSignOut}>
              Sign out
            </button>
          </div>
        </div>
      </header>
      <main className="px-6 pb-16">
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
  component: DashboardsPage,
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

const resetPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/reset-password",
  component: ResetPasswordPage,
});

const accountRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/account",
  component: AccountPage,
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
  resetPasswordRoute,
  accountRoute,
  workspaceSettingsRoute,
]);

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
