import { CommercialLanding, CommercialWordmark } from "@commercial";
import { DateFormatProvider } from "@simitless/plugin-sdk/client";
import { type QueryClient, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  lazyRouteComponent,
  Navigate,
  Outlet,
  useRouterState,
} from "@tanstack/react-router";
import { type ReactNode, useEffect, useState } from "react";
import AuthForm from "./AuthForm";
import {
  canonicalAddress,
  firstUnresolvedRef,
  hasNamesFor,
  hostHomePath,
  mayBeHostAddress,
  onAddressesLearned,
  publicRefs,
  toInternalPath,
  toPublicPath,
} from "./addresses";
import { api, setReaderZone } from "./api";
import { signOut, useSession } from "./auth-client";
import AccountElsewhere from "./components/AccountElsewhere";
import AppTheme, { useLook } from "./components/AppTheme";
import Breadcrumbs from "./components/Breadcrumbs";
import FeedbackWidget from "./components/FeedbackWidget";
import FilePreviewHost from "./components/FilePreview";
import InvitationsLink from "./components/InvitationsLink";
import NavDrawer from "./components/NavDrawer";
import NotificationBell from "./components/NotificationBell";
import SearchPalette from "./components/SearchPalette";
import GuestBanner from "./components/GuestBanner";
import TermsBanner from "./components/TermsBanner";
import { type Confinement, confinementOf, isAccountPath } from "./confinement";
import { dateFormatOf, useAppliedDisplayPrefs } from "./displayPrefs";
import { sendsVisitorToLanding } from "./frontDoor";
import { homeFor, hostAnswerIsOld, primeHostScope, useHostTarget } from "./hostTarget";
import { isLanguage, LOCALES, translateIn, useI18n } from "./i18n";
import AccountPage from "./pages/AccountPage";
import AdminPage from "./pages/AdminPage";
import AppPage from "./pages/AppPage";
import ClaimPage from "./pages/ClaimPage";
import CreateLinkPage from "./pages/CreateLinkPage";
import EntryPage from "./pages/EntryPage";
import HandoverPage from "./pages/HandoverPage";
import HowWeComparePage from "./pages/HowWeComparePage";
import InvitationsPage from "./pages/InvitationsPage";
import InvitePage from "./pages/InvitePage";
import { PrivacyPage, TermsPage } from "./pages/LegalPage";
import MarketplaceListingPage from "./pages/MarketplaceListingPage";
import MarketplacePage from "./pages/MarketplacePage";
import NotFoundPage from "./pages/NotFoundPage";
import NotificationsPage from "./pages/NotificationsPage";
import OpenAppPage from "./pages/OpenAppPage";
import OpenLegalPage from "./pages/OpenLegalPage";
import PortalPage from "./pages/PortalPage";
import PublicPagePage from "./pages/PublicPagePage";
import PublicPerspectivePage from "./pages/PublicPerspectivePage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import SecurityPage from "./pages/SecurityPage";
import TemplateDemoPage from "./pages/TemplateDemoPage";
import TemplatesPage from "./pages/TemplatesPage";
import WelcomePage from "./pages/WelcomePage";
import WorkspacePage from "./pages/WorkspacePage";
import WorkspaceSettingsPage from "./pages/WorkspaceSettingsPage";
import WorkspacesPage from "./pages/WorkspacesPage";
import YourDataPage from "./pages/YourDataPage";
import { clearServiceWorkerCaches } from "./registerServiceWorker";
import { applyLocalePrefix } from "./seo";
import { useTheme } from "./theme";
import { trackingCentrale, useBackgroundTracking } from "./tracking";
import { useOnlineStatus } from "./useOnlineStatus";
import { useUpdateAvailable } from "./useUpdateCheck";

/** The branded landing overrides the open /welcome in a pro build (M47). */
const LandingPage = CommercialLanding ?? WelcomePage;

import { tabStore, takePending } from "./handover";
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
  // The reader's own zone, for every request that is not a switched view's
  // (api.ts). Remembered (☆) if they set one, else this device's. This is the
  // only place it is set.
  useEffect(() => setReaderZone(applied.zone), [applied.zone]);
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
  // On a custom domain `/` is read as the page the domain names (B121), so
  // that page is the front door there. `/` itself still is wherever the
  // host's target was not known when the address was read.
  const atHostHome = pathname === hostHomePath();
  // B152 — the whole search string, for frontDoor.ts: `?signin=1` and
  // `?signup=1` are how an address asks for the form at `/`.
  const searchStr = useRouterState({ select: (state) => state.location.searchStr });
  const atFrontDoor = pathname === "/" || atHostHome;
  // B121 — an address that could be a short one on a custom domain
  // (`crm.acme.com/t/customers`) and reached the router unlengthened: what
  // this host is was not known when the address was read. Ask before anything
  // else decides what the page is — the sign-in wall included, which would
  // otherwise frame an address the router could not match. On the platform's
  // own host no route starts with these words, so this asks only where the
  // answer used to be "not found".
  const hostAddress = mayBeHostAddress(pathname);
  // Addresses were read on the strength of an old answer (`primeHostScope`):
  // check it, without holding anything up.
  const [recheckHost] = useState(hostAnswerIsOld);
  const hostTarget = useHostTarget(atFrontDoor || hostAddress || recheckHost);
  const nowReadable = hostAddress && !hostTarget.isPending && toInternalPath(pathname) !== pathname;
  useEffect(() => {
    // Same address, read again: the host's prefix goes back on this time.
    if (nowReadable) router.history.replace(router.history.location.href);
  }, [nowReadable]);
  // B134 — a hand-over to a custom domain that a sign-in interrupted: single
  // sign-on and a social provider bring the browser back here, to `/`, and
  // not to the page that was sending it on (`handover.ts`). Signed in now,
  // so go back and finish. Once: taking it forgets it.
  const signedIn = Boolean(session.data);
  useEffect(() => {
    if (pathname !== "/" || !signedIn) return;
    const pending = takePending(tabStore(), Date.now());
    if (pending) window.location.replace(pending);
  }, [pathname, signedIn]);
  // Whether this person is in the workspace the host belongs to. The same
  // list, under the same key, that the front page fetches anyway.
  const memberships = useQuery({
    queryKey: ["workspaces"],
    queryFn: api.workspaces,
    enabled: atFrontDoor && Boolean(session.data) && Boolean(hostTarget.data),
  });

  if (hostAddress && (hostTarget.isPending || nowReadable)) {
    return <div className="p-8 text-gray-500 dark:text-gray-400">{t("shell.loading")}</div>;
  }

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
    // B134: the platform's half of signing in on a custom domain. It says
    // what the sign-in is for before asking for it, and has no use for the
    // app's chrome either way — it is a page people pass through.
    pathname === "/handover" ||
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
        {/* An open app or a portal reached by name: the gate turns the names
            into ids before the page asks the API for anything. */}
        <AddressGate>
          <PublicAddressNames pathname={pathname} />
          <Outlet />
        </AddressGate>
      </>
    );
  }

  if (session.isPending) {
    return <div className="p-8 text-gray-500 dark:text-gray-400">{t("shell.loading")}</div>;
  }
  // B109 — on a custom domain, `/` is whatever the domain was pointed at
  // (hostTarget.ts). Asked for at the front door only, and decided here,
  // before the sign-in wall, because one of the answers is a public page that
  // has to render for somebody with no session.
  if (atFrontDoor) {
    if (hostTarget.isPending || (session.data && hostTarget.data && memberships.isPending)) {
      return <div className="p-8 text-gray-500 dark:text-gray-400">{t("shell.loading")}</div>;
    }
    const home = homeFor(hostTarget.data ?? null, {
      signedIn: Boolean(session.data),
      memberOf: (memberships.data ?? []).map((workspace) => workspace.id),
    });
    // `replace`: the front door is not somewhere to come back to, and Back
    // from the app would otherwise land on it and be sent forward again.
    // Not when the answer is the page already being opened — a member, on
    // the page the domain names — which is rendered, not navigated to.
    const alreadyThere = atHostHome && home?.to.startsWith("/w/");
    if (home && !alreadyThere) return <Navigate {...home} replace />;
  }
  if (!session.data) {
    // B152 — in a build with a branded landing, `/` is where strangers
    // arrive, and the landing is what they came to read. The sign-in is one
    // click from it (`?signin=1`). `replace`, as for the front door above.
    if (
      sendsVisitorToLanding({
        pathname,
        search: searchStr,
        hasLanding: CommercialLanding !== null,
        hostTarget: hostTarget.data ?? null,
      })
    ) {
      return <Navigate to="/welcome" replace />;
    }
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
  const guest = (session.data.user as { isAnonymous?: boolean | null }).isAnonymous === true;
  return (
    <Shell
      confinement={confinementOf(session.data)}
      userName={session.data.user.name || session.data.user.email}
      guest={guest}
      onSignOut={() => {
        // B160 — a guest has no way back in: no address, no password. Signing
        // out is the end of the workspace for them, so it is asked, not done.
        if (guest && !window.confirm(t("guest.signOutConfirm"))) return;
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

function Shell({
  userName,
  onSignOut,
  confinement,
  guest,
}: {
  userName: string;
  onSignOut: () => void;
  /** B160 — a guest session, made by "try it" with no account behind it. */
  guest: boolean;
  /** B130 — set when this session is one made on a custom domain. */
  confinement: Confinement | null;
}) {
  useRealtimeInvalidation();
  const { t } = useI18n();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  // B130 — a session made on a custom domain opens that domain's workspace
  // and nothing else, so what asks about the account is left out (each would
  // only be refused) and the account's own pages say where they are instead.
  const account = !confinement;
  return (
    <div className="min-h-screen font-sans">
      <OfflineBanner />
      <UpdateBanner />
      <LanguageSync />
      <TermsBanner />
      <GuestBanner guest={guest} />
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
              {account && <InvitationsLink />}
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
            {/* Plain text in the open build, as it always was; a pro build's
              registered logo when it has one. Until this read the hook, the
              signed-in header was the one place simitless.com still said
              "Simitless" in the default font. */}
            <Link to="/" className="text-xl font-bold">
              {CommercialWordmark ? <CommercialWordmark size={36} /> : "Simitless"}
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
              {account && <InvitationsLink />}
            </span>
            {/* Always in the header, phone included: its job is to carry a
              badge, and a badge nobody sees until they open a drawer is not
              a badge. */}
            {account && <NotificationBell />}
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
      <AddressGate>
        <OpenAppTheme />
        <Breadcrumbs />
        <main className="px-4 pb-16 sm:px-6">
          {confinement && isAccountPath(pathname) ? (
            <AccountElsewhere domain={confinement.domain} />
          ) : (
            <Outlet />
          )}
        </main>
      </AddressGate>
    </div>
  );
}

/**
 * B180 — the theme of the app the address is in, on every one of its pages:
 * its tables, a record, a dashboard, a page. Here once and not on each of
 * them. Read from the list the page asks for anyway.
 */
function OpenAppTheme() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [, workspaceId = "", appId = ""] = /^\/w\/([^/]+)\/a\/([^/]+)/.exec(pathname) ?? [];
  const applications = useQuery({
    queryKey: ["applications", workspaceId],
    queryFn: () => api.applications(workspaceId),
    enabled: appId !== "",
  });
  const config = applications.data?.find((application) => application.id === appId)?.config;
  return <AppTheme look={useLook(appId, config)} />;
}

/**
 * Fetch whatever turns the names in `internalPath` into ids.
 *
 * One list per step, left to right, because each scope is only known once the
 * one before it is: the workspace list names the workspace, that workspace's
 * applications name the app, the app's types name the table. `api.*` teaches
 * `addresses.ts` as it returns, so "did that help" is simply translating
 * again. Through the query client rather than bare calls so the page that
 * renders next finds the same lists already in the cache.
 *
 * Null means the address names something that does not exist — or that this
 * account cannot see, which the reader is deliberately not told apart.
 */
async function resolveAddress(
  internalPath: string,
  queryClient: QueryClient,
): Promise<string | null> {
  // A public address (`/open/acme/crm`) is resolved by a lookup anybody may
  // ask, in one step: the visitor has no lists to learn its names from, and a
  // member of some other workspace has the wrong ones.
  const publicApp = publicRefs(internalPath);
  if (publicApp) {
    try {
      await api.publicAddress(publicApp.workspaceRef, publicApp.appRef);
    } catch {
      return null;
    }
    const resolved = toInternalPath(internalPath);
    return firstUnresolvedRef(resolved) ? null : resolved;
  }
  let path = internalPath;
  // Three named levels at most; the bound is against a mistake, not a need.
  for (let step = 0; step < 4; step += 1) {
    const ref = firstUnresolvedRef(path);
    if (!ref) return path;
    const { workspaceId, applicationId } = ref;
    try {
      if (ref.kind === "workspace") {
        await queryClient.fetchQuery({ queryKey: ["workspaces"], queryFn: api.workspaces });
      } else if (ref.kind === "application" && workspaceId) {
        await queryClient.fetchQuery({
          queryKey: ["applications", workspaceId],
          queryFn: () => api.applications(workspaceId),
        });
      } else if (ref.kind === "table" && workspaceId && applicationId) {
        await queryClient.fetchQuery({
          queryKey: ["types", workspaceId, applicationId],
          queryFn: () => api.types(workspaceId, applicationId),
        });
      } else if (ref.kind === "dashboard" && workspaceId && applicationId) {
        await queryClient.fetchQuery({
          queryKey: ["dashboards", workspaceId, applicationId],
          queryFn: () => api.dashboards(workspaceId, applicationId),
        });
      } else {
        return null;
      }
    } catch {
      return null;
    }
    const next = toInternalPath(path);
    if (next === path) return null;
    path = next;
  }
  return firstUnresolvedRef(path) ? null : path;
}

/**
 * Hold the page back while an address written in names is turned into ids.
 *
 * A pasted or reloaded `/w/acme/a/crm` reaches the router before anything has
 * been fetched, so the route matches with `acme` where every page below
 * expects `ws_…` (see `addresses.ts`). Rendering the page anyway would send
 * that name to the API as an id. So the gate stands where the page would be,
 * resolves, and then asks the router to read the same address again — which
 * now translates, and the page renders with ids as it always has.
 *
 * In the signed-in shell only. Signed out, the same address shows the sign-in
 * form, and this runs once there is a session to ask with.
 */
function AddressGate({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const unresolved = firstUnresolvedRef(pathname) !== null;
  // The router moves its location first and its matched route a moment
  // later. So when the names have just been resolved, the location is
  // already in ids while the match — which is where a page reads its params
  // from — still holds the names it was first matched with. Opening on the
  // location alone let the page through for that moment: it rendered with
  // `acme` as a workspace id, asked the API for it, and was then rendered
  // again properly. Inside the app that was a wasted 404 nobody saw. On the
  // public pages it was a 500 in the server's error log and a visitor's
  // remembered access looked up under the wrong key (found 2026-11-16, the
  // day those pages got names). The gate opens when both have caught up.
  const matchedPath = useRouterState({
    select: (state) => state.matches[state.matches.length - 1]?.pathname ?? "",
  });
  const settling = firstUnresolvedRef(matchedPath) !== null;
  const [missing, setMissing] = useState<string | null>(null);

  useEffect(() => {
    if (!unresolved) return;
    let cancelled = false;
    void resolveAddress(pathname, queryClient).then((resolved) => {
      if (cancelled) return;
      if (resolved === null) setMissing(pathname);
      // Same address, read again: the names in it are known now.
      else router.history.replace(router.history.location.href);
    });
    return () => {
      cancelled = true;
    };
  }, [pathname, unresolved, queryClient]);

  if (!unresolved && !settling) return <>{children}</>;
  if (missing === pathname) return <NotFoundPage />;
  return <div className="p-8 text-gray-500 dark:text-gray-400">{t("shell.loading")}</div>;
}

/**
 * A public address that arrived in ids — the link in a portal's sign-in
 * email, an old bookmark — learns its names in the background, and
 * `tidyAddress` then rewrites the bar. Nothing waits on it: the page already
 * has the ids it needs, and an app that is not public simply keeps the
 * address it came with.
 */
function PublicAddressNames({ pathname }: { pathname: string }) {
  useEffect(() => {
    const refs = publicRefs(pathname);
    if (!refs || firstUnresolvedRef(pathname)) return;
    if (hasNamesFor(pathname)) return;
    void api.publicAddress(refs.workspaceRef, refs.appRef).catch(() => {});
  }, [pathname]);
  return null;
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

/**
 * One table of an app. The same screen as the app itself with a table
 * selected — which used to be `?table=`, a query parameter on the app's
 * address. As a path it can be trimmed back to the app, reads as what it is
 * (`/w/acme/a/crm/t/projects`), and is the natural parent of a record's
 * address just below.
 */
const tableRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/w/$workspaceId/a/$appId/t/$typeId",
  component: AppPage,
});

const dashboardsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/w/$workspaceId/a/$appId/dashboards",
  // Lazy: keeps ECharts (M40) out of the main bundle.
  component: lazyRouteComponent(() => import("./pages/DashboardsPage")),
});

/** One dashboard, by address — so a dashboard is something that can be sent. */
const dashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/w/$workspaceId/a/$appId/dashboards/$dashboardId",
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

/** B134 — where a custom domain sends a browser to be signed in. */
const handoverRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/handover",
  component: HandoverPage,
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
  tableRoute,
  dashboardsRoute,
  dashboardRoute,
  workflowsRoute,
  inviteRoute,
  claimRoute,
  handoverRoute,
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

// B121: what this host was when last asked, before the router reads the
// address the page was opened on.
primeHostScope();

export const router = createRouter({
  routeTree,
  // Names in the address bar, ids in the router — see `addresses.ts`.
  rewrite: {
    input: ({ url }) => {
      url.pathname = toInternalPath(url.pathname);
      return url;
    },
    output: ({ url }) => {
      url.pathname = toPublicPath(url.pathname);
      return url;
    },
  },
  // An address that matches no route. Inside the shell when signed in, so the
  // way back is the header it already has.
  defaultNotFoundComponent: NotFoundPage,
});

/**
 * Bring the address bar up to date with what is known.
 *
 * The router writes the best address it can at the moment of navigating, and
 * that moment is often too early: a link built from ids is followed before
 * the list that names them has arrived, so the bar shows `/w/ws_…`. This
 * rewrites it in place once the name is known. Replacing rather than
 * navigating — it is the same page, and Back must not have to step over an
 * entry that only ever differed in spelling.
 */
function tidyAddress(): void {
  const canonical = canonicalAddress(window.location.pathname);
  if (canonical === null) return;
  window.history.replaceState(
    window.history.state,
    "",
    canonical + window.location.search + window.location.hash,
  );
}
if (typeof window !== "undefined") {
  onAddressesLearned(tidyAddress);
  router.subscribe("onResolved", tidyAddress);
}

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
