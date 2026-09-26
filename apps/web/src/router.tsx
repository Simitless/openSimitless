import { CommercialLanding } from "@commercial";
import { DateFormatProvider } from "@simitless/plugin-sdk/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  lazyRouteComponent,
  Outlet,
  useRouterState,
} from "@tanstack/react-router";
import { type ReactNode, useEffect } from "react";
import AuthForm from "./AuthForm";
import { api } from "./api";
import { signOut, useSession } from "./auth-client";
import Breadcrumbs from "./components/Breadcrumbs";
import FeedbackWidget from "./components/FeedbackWidget";
import FilePreviewHost from "./components/FilePreview";
import InvitationsLink from "./components/InvitationsLink";
import NavDrawer from "./components/NavDrawer";
import NotificationBell from "./components/NotificationBell";
import SearchPalette from "./components/SearchPalette";
import TermsBanner from "./components/TermsBanner";
import { dateFormatOf, useAppliedDisplayPrefs } from "./displayPrefs";
import { isLanguage, LOCALES, translateIn, useI18n } from "./i18n";
import AccountPage from "./pages/AccountPage";
import AdminPage from "./pages/AdminPage";
import AppPage from "./pages/AppPage";
import CreateLinkPage from "./pages/CreateLinkPage";
import EntryPage from "./pages/EntryPage";
import InvitationsPage from "./pages/InvitationsPage";
import ClaimPage from "./pages/ClaimPage";
import InvitePage from "./pages/InvitePage";
import { PrivacyPage, TermsPage } from "./pages/LegalPage";
import HowWeComparePage from "./pages/HowWeComparePage";
import SecurityPage from "./pages/SecurityPage";
import YourDataPage from "./pages/YourDataPage";
import MarketplaceListingPage from "./pages/MarketplaceListingPage";
import MarketplacePage from "./pages/MarketplacePage";
import NotificationsPage from "./pages/NotificationsPage";
import OpenAppPage from "./pages/OpenAppPage";
import OpenLegalPage from "./pages/OpenLegalPage";
import PortalPage from "./pages/PortalPage";
import PublicPagePage from "./pages/PublicPagePage";
import PublicPerspectivePage from "./pages/PublicPerspectivePage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import TemplateDemoPage from "./pages/TemplateDemoPage";
import TemplatesPage from "./pages/TemplatesPage";
import WelcomePage from "./pages/WelcomePage";
import WorkspacePage from "./pages/WorkspacePage";
import WorkspaceSettingsPage from "./pages/WorkspaceSettingsPage";
import WorkspacesPage from "./pages/WorkspacesPage";
import { clearServiceWorkerCaches } from "./registerServiceWorker";
import { applyLocalePrefix } from "./seo";
import { useTheme } from "./theme";
import { trackingCentrale, useBackgroundTracking } from "./tracking";
import { useOnlineStatus } from "./useOnlineStatus";
import { useUpdateAvailable } from "./useUpdateCheck";

/** The branded landing overrides the open /welcome in a pro build (M47). */
const LandingPage = CommercialLanding ?? WelcomePage;

import { useRealtimeInvalidation } from "./useRealtime";

/**
 * B34 — apply the account's display preferences, and expose the date format.
 *
 * Modelled on `LanguageSync` below: read the same `me/prefs` query, push the
 * result where it has to go. The class-toggling half runs against `<html>`,
 * which the cached mirror has already set before React mounted (main.tsx), so
 * this only ever *corrects* a first frame rather than producing one.
 *
 * It wraps the whole tree, not just the signed-in half. A portal or a
 * published perspective is often opened by somebody who *does* have an account
 * and has set a date format; `useAppliedDisplayPrefs` falls back to the mirror
 * while the query is disabled, so those pages honour it too. Anonymous readers
 * have an empty mirror and get their locale's own format, as before.
 */
function DisplayPrefsSync({ children }: { children: ReactNode }) {
  const session = useSession();
  const prefs = useQuery({
    queryKey: ["me", "prefs"],
    queryFn: api.mePrefs,
    enabled: Boolean(session.data),
  });
  const applied = useAppliedDisplayPrefs(prefs.data?.displayPrefs);
  return <DateFormatProvider preference={dateFormatOf(applied)}>{children}</DateFormatProvider>;
}

/** The root component: display preferences outside, app chrome inside. */
function RootShell() {
  return (
    <DisplayPrefsSync>
      <AuthedShell />
    </DisplayPrefsSync>
  );
}

function AuthedShell() {
  const session = useSession();
  const queryClient = useQueryClient();
  const { t } = useI18n();
  useTheme(); // applies the stored/system preference on every page, signed-in or not
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  // `/?signup=1` is where a landing page's "Start free" lands: somebody who
  // has just decided to try the product should meet the sign-up form, not a
  // sign-in form with a small link underneath (the default suits the app's
  // own door, where most arrivals already have an account).
  const wantsSignUp = useRouterState({
    select: (state) => String((state.location.search as Record<string, unknown>).signup) === "1",
  });

  // Public share, open-app and password-reset pages render without a session
  // or the app chrome (the file-preview overlay still applies — public
  // tables show files too).
  if (
    pathname.startsWith("/welcome") ||
    pathname.startsWith("/templates") ||
    pathname.startsWith("/marketplace") ||
    pathname.startsWith("/p/") ||
    pathname.startsWith("/open/") ||
    pathname.startsWith("/create/") ||
    // B38: a hand-over link must render its offer to somebody with no session
    // — that is the whole audience. The page carries its own sign-up form.
    pathname.startsWith("/claim/") ||
    pathname.startsWith("/portal/") ||
    pathname.startsWith("/reset-password") ||
    pathname.startsWith("/terms") ||
    pathname.startsWith("/privacy") ||
    pathname.startsWith("/security") ||
    pathname.startsWith("/your-data") ||
    pathname.startsWith("/how-to-compare")
  ) {
    return (
      <>
        <FilePreviewHost />
        <TrackingPill />
        <Outlet />
      </>
    );
  }

  if (session.isPending) {
    return <div className="p-8 text-gray-500 dark:text-gray-400">{t("shell.loading")}</div>;
  }
  if (!session.data) {
    /**
     * An emailed invitation is the one signed-out arrival with something to
     * say before the sign-in form: which workspace, and as what. It renders
     * its own auth card underneath, so the page keeps its context instead of
     * being replaced by a generic "Sign in to your account" that mentions
     * neither — which is what a new colleague clicking their first link used
     * to get (2026-08-14 visitor sweep).
     *
     * Signed IN, it stays inside the app chrome below: accepting lands you in
     * the workspace, and the nav on the way there is not in the way.
     *
     * B76 — the landmark for this state lives here rather than in `AuthForm`,
     * and that is the whole reason it is not simply a `<main>` inside the
     * component: the card is the entire page at the front door and one panel
     * among others on an invitation or a claim, where the page already has a
     * `<main>` of its own. A component declaring its own would be a second one
     * there, which is the violation rather than the fix.
     */
    return (
      <main>
        {pathname.startsWith("/invite/") ? (
          <Outlet />
        ) : (
          <AuthForm initialMode={wantsSignUp ? "signup" : "signin"} />
        )}
      </main>
    );
  }
  return (
    <Shell
      userName={session.data.user.name || session.data.user.email}
      onSignOut={() => {
        trackingCentrale.stop(); // a signed-out session must not keep writing positions
        void signOut().then(() => {
          queryClient.clear();
          void clearServiceWorkerCaches();
        });
      }}
    />
  );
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

/**
 * Legacy profile-language behaviour, the polite version: after sign-in the
 * account's saved locale is reconciled with this device — adopted silently
 * when the device never chose, offered as a one-line banner (in the
 * *suggested* language, or it defeats itself) when it conflicts with an
 * explicit device choice. Suggest, never force.
 */
function LanguageSync() {
  const { syncAccountLocale, suggestion, acceptSuggestion, dismissSuggestion } = useI18n();
  const prefs = useQuery({ queryKey: ["me", "prefs"], queryFn: api.mePrefs });
  const accountLocale = prefs.data?.locale;
  useEffect(() => {
    if (accountLocale !== undefined) syncAccountLocale(accountLocale);
  }, [accountLocale, syncAccountLocale]);
  if (!suggestion) return null;
  return (
    <div className="border-b bg-indigo-50 px-4 py-2 text-center text-sm text-indigo-900">
      {translateIn(suggestion, "lang.suggest", { language: LOCALES[suggestion] })}{" "}
      <button className="mx-1 font-semibold underline" type="button" onClick={acceptSuggestion}>
        {translateIn(suggestion, "lang.switch")}
      </button>
      <button className="mx-1 text-indigo-600 underline" type="button" onClick={dismissSuggestion}>
        {translateIn(suggestion, "lang.keep")}
      </button>
    </div>
  );
}

/**
 * B21 P2 — the centrale's floating pill (legacy positionTrackingButton):
 * shows what's being position-tracked, from anywhere in the app, with
 * reopen + stop. SPA navigation (not a reload) so tracking survives.
 */
function TrackingPill() {
  const tracking = useBackgroundTracking();
  if (!tracking) return null;
  return (
    <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-full border border-red-300 bg-white px-3 py-1.5 text-sm shadow-lg dark:bg-gray-900">
      <span
        className="size-2 animate-pulse rounded-full bg-red-500"
        title="Position tracking active"
      />
      <button
        className="max-w-48 truncate font-medium hover:underline"
        type="button"
        title="Reopen the tracked record"
        onClick={() => router.history.push(tracking.path)}
      >
        {tracking.label}
      </button>
      <span className="tabular-nums text-xs text-gray-500 dark:text-gray-400">
        {tracking.points} fix{tracking.points === 1 ? "" : "es"}
        {tracking.lastAt ? ` · ${new Date(tracking.lastAt).toLocaleTimeString()}` : ""}
      </span>
      {tracking.lastError && (
        <span className="text-xs text-red-600" title={tracking.lastError}>
          ⚠
        </span>
      )}
      <button
        className="text-xs text-red-600 hover:underline"
        type="button"
        onClick={() => trackingCentrale.stop()}
      >
        Stop
      </button>
    </div>
  );
}

/** B26: a deploy happened under this tab — offer a reload, never force one. */
function UpdateBanner() {
  const available = useUpdateAvailable();
  if (!available) return null;
  return (
    <div className="border-b bg-amber-50 px-4 py-2 text-center text-sm text-amber-900">
      A new version of Simitless is available.{" "}
      <button
        className="mx-1 font-semibold underline"
        type="button"
        onClick={() => window.location.reload()}
      >
        Reload
      </button>
    </div>
  );
}

/** PWA/offline shell: navigator.onLine is coarse, so this only explains the common case — see useOnlineStatus.ts. */
function OfflineBanner() {
  const online = useOnlineStatus();
  if (online) return null;
  return (
    <div className="border-b bg-gray-100 px-4 py-2 text-center text-sm text-gray-600 dark:bg-gray-800 dark:text-gray-300">
      You're offline. Some data may be out of date until you're back online.
    </div>
  );
}

function Shell({ userName, onSignOut }: { userName: string; onSignOut: () => void }) {
  useRealtimeInvalidation();
  const { t } = useI18n();
  return (
    <div className="min-h-screen font-sans">
      <OfflineBanner />
      <UpdateBanner />
      <LanguageSync />
      <TermsBanner />
      <FilePreviewHost />
      <TrackingPill />
      <header className="mb-6 border-b">
        <div className="mx-auto flex max-w-5xl flex-wrap items-baseline justify-between gap-y-2 px-4 py-4 sm:px-6">
          <span className="flex items-center gap-2">
            {/* M43 item 7 — below `sm` the row's tail lives in a drawer, so a
              phone spends one line on chrome instead of three. */}
            <NavDrawer>
              <SearchPalette />
              <ThemeAndLanguage />
              <FeedbackWidget />
              <InvitationsLink />
              <Link to="/account" className="truncate text-gray-500 hover:underline">
                {userName}
              </Link>
              <button
                className="text-left text-blue-600 hover:underline"
                type="button"
                onClick={onSignOut}
              >
                {t("shell.signOut")}
              </button>
            </NavDrawer>
            <Link to="/" className="text-xl font-bold">
              Simitless
            </Link>
          </span>
          <div className="flex flex-wrap items-baseline gap-3 text-sm">
            {/* The same controls at `sm` and above, unchanged. Two renders of
              one list rather than one that moves: a drawer that is merely
              CSS-hidden still holds focusable controls and a duplicate ⌘K
              handler, and the bell below must stay outside either way. */}
            <span className="hidden items-baseline gap-3 sm:flex">
              <SearchPalette />
              <ThemeAndLanguage />
              <FeedbackWidget />
              <InvitationsLink />
            </span>
            {/* Always in the header, phone included: its job is to carry a
              badge, and a badge nobody sees until they open a drawer is not
              a badge. */}
            <NotificationBell />
            <Link
              to="/account"
              className="hidden max-w-40 truncate text-gray-500 hover:underline sm:inline"
            >
              {userName}
            </Link>
            <button
              className="hidden text-blue-600 hover:underline sm:inline"
              type="button"
              onClick={onSignOut}
            >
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

const rootRoute = createRootRoute({ component: RootShell });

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
  // Lazy: keeps react-flow (M45's canvas) out of the main bundle.
  component: lazyRouteComponent(() => import("./pages/WorkflowsPage")),
});

const inviteRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/invite/$token",
  component: InvitePage,
});

/**
 * A record's address carries its table.
 *
 * With one table per type the server cannot read a record from its id alone
 * (docs/DESIGN-STORAGE.md §10 Q3), so the type travels with it. Every way in —
 * the table's Open link, ⌘K, a backlink chip — already knows which table it is
 * pointing at.
 */
const entryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/w/$workspaceId/a/$appId/t/$typeId/e/$entryId",
  component: EntryPage,
});

/** M60 P1: one notebook page (an entry of the app's `page`-kind type). */
const pageRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/w/$workspaceId/a/$appId/pages/$pageId",
  // Lazy: keeps TipTap/Yjs (the richtext editor) out of the main bundle.
  component: lazyRouteComponent(() => import("./pages/PagePage")),
});

/**
 * B38 — a guest account's work, handed over. Public like `/invite/$token`:
 * the token is the grant, and the page shows what is on offer before asking
 * anybody to sign in.
 */
const claimRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/claim/$token",
  component: ClaimPage,
});

const publicPerspectiveRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/p/$token",
  component: PublicPerspectivePage,
});

/**
 * B27 — a published page. Under `/p/` beside the perspective share because it
 * is the same kind of thing (an unguessable token IS the grant), and declared
 * before it so the literal `page` segment is not eaten by `$token`.
 */
const publicPageRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/p/page/$token",
  component: PublicPagePage,
});

const createLinkRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/create/$workspaceId/$secret",
  component: CreateLinkPage,
});

const openAppRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/open/$workspaceId/$appId",
  component: OpenAppPage,
});

/** B25 auto T&C for open apps (legacy app/legal). */
const openLegalRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/open/$workspaceId/$appId/legal",
  component: OpenLegalPage,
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

/** B33 built-in platform legal pages; operator URLs override the links to them. */
const termsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/terms",
  component: TermsPage,
});

const privacyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/privacy",
  component: PrivacyPage,
});

/** POSITION.md §3.5 — the security posture, where a prospect can find it. */
const securityRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/security",
  component: SecurityPage,
});

/** POSITION.md §4.2 — start here, leave whenever, keep everything. */
const yourDataRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/your-data",
  component: YourDataPage,
});

/** POSITION.md §3.5's comparison page, written as questions — see the page. */
const howToCompareRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/how-to-compare",
  component: HowWeComparePage,
});

/** M32 public template catalogue + one demo page per template. */
const templatesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/templates",
  component: TemplatesPage,
});

const templateDemoRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/templates/$slug",
  component: TemplateDemoPage,
});

/** B29 public marketplace gallery + one listing page per published app. */
const marketplaceRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/marketplace",
  component: MarketplacePage,
});

const marketplaceListingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/marketplace/$id",
  component: MarketplaceListingPage,
});

const accountRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/account",
  component: AccountPage,
});

/** B32: the full notification history, and where replies are written. */
const notificationsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/notifications",
  component: NotificationsPage,
});

/** B32: every invitation waiting on this account, wherever it came from. */
const invitationsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/invitations",
  component: InvitationsPage,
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
  claimRoute,
  notificationsRoute,
  invitationsRoute,
  entryRoute,
  pageRoute,
  publicPageRoute,
  publicPerspectiveRoute,
  openAppRoute,
  openLegalRoute,
  createLinkRoute,
  portalRoute,
  resetPasswordRoute,
  welcomeRoute,
  termsRoute,
  privacyRoute,
  securityRoute,
  yourDataRoute,
  howToCompareRoute,
  templatesRoute,
  templateDemoRoute,
  marketplaceRoute,
  marketplaceListingRoute,
  accountRoute,
  adminRoute,
  workspaceSettingsRoute,
]);

// B25: a leading locale segment on public URLs selects the language and is
// stripped before the router reads the location.
applyLocalePrefix();

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
