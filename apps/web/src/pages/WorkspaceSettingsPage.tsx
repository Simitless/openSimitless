import { CommercialWorkspaceSettings } from "@commercial";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { api, type ExternalPluginManifest } from "../api";
import { useSession } from "../auth-client";
import AiProviderSection from "../components/AiProviderSection";
import BackupsPanel from "../components/BackupsPanel";
import CredentialsPanel from "../components/CredentialsPanel";
import CustomDomains from "../components/CustomDomains";
import MembersPanel from "../components/MembersPanel";
import RolesPanel from "../components/RolesPanel";
import ScimPanel from "../components/ScimPanel";
import SettingsSection from "../components/SettingsSection";
import { LOCALES, useT } from "../i18n";
import { IconPicker, type IconValue } from "../icons";
import { readPluginCatalogue } from "../pluginCatalogue";

/** Pending join requests with approve/reject (M26, legacy requestJoinWorkspace). */
function JoinRequestsPanel({ workspaceId }: { workspaceId: string }) {
  const queryClient = useQueryClient();
  const requests = useQuery({
    queryKey: ["workspaces", workspaceId, "join-requests"],
    queryFn: () => api.joinRequests(workspaceId),
  });
  const decide = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: "approve" | "reject" }) =>
      api.decideJoinRequest(workspaceId, id, decision),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["workspaces", workspaceId] }),
  });
  if (!requests.data || requests.data.length === 0) return null;
  return (
    // Open by default, and first on the page: this section only exists when
    // somebody is waiting on an answer, and a person waiting is not something
    // to make an admin go looking for behind a heading.
    <SettingsSection title="Join requests" defaultOpen>
      <ul className="divide-y text-sm">
        {requests.data.map((joinRequest) => (
          <li
            key={joinRequest.id}
            className="flex flex-wrap items-center justify-between gap-2 py-2"
          >
            <span>
              {joinRequest.name || joinRequest.email}
              <span className="ml-2 text-gray-500 dark:text-gray-400">{joinRequest.email}</span>
              {joinRequest.message && (
                <span className="ml-2 text-gray-500">— “{joinRequest.message}”</span>
              )}
            </span>
            <span className="flex gap-2">
              <button
                className="rounded-lg bg-green-600 px-3 py-1 text-white"
                type="button"
                onClick={() => decide.mutate({ id: joinRequest.id, decision: "approve" })}
              >
                Approve
              </button>
              <button
                className="rounded-lg border px-3 py-1 text-red-600"
                type="button"
                onClick={() => decide.mutate({ id: joinRequest.id, decision: "reject" })}
              >
                Reject
              </button>
            </span>
          </li>
        ))}
      </ul>
    </SettingsSection>
  );
}

/**
 * M37 phase 0 — whether this workspace contributes to the learning corpus.
 *
 * The workspace setting is the authority for what is actually collected; the
 * account preference only seeds it at creation. Admin-only, because it is a
 * decision about everybody's work in here rather than about the person
 * clicking, and absent entirely on a deployment that collects nothing.
 */
function ResearchSection({ workspaceId }: { workspaceId: string }) {
  const t = useT();
  const queryClient = useQueryClient();
  const collects = useQuery({ queryKey: ["terms-meta"], queryFn: api.termsMeta });
  const workspaces = useQuery({ queryKey: ["workspaces"], queryFn: api.workspaces });
  const workspace = workspaces.data?.find((candidate) => candidate.id === workspaceId);
  const set = useMutation({
    mutationFn: (schemaTelemetry: boolean) => api.updateWorkspace(workspaceId, { schemaTelemetry }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["workspaces"] }),
  });
  if (!collects.data?.schemaTelemetry) return null;
  return (
    <SettingsSection title={t("research.title")}>
      <div className="flex flex-col gap-2 text-sm">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            data-testid="workspace-research-toggle"
            checked={workspace?.settings?.schemaTelemetry === true}
            onChange={(event) => set.mutate(event.target.checked)}
          />
          {t("research.workspaceConsent")}
        </label>
        <p className="text-xs text-gray-500 dark:text-gray-400">{t("research.consentHint")}</p>
        <p className="text-xs text-gray-500 dark:text-gray-400">{t("research.withdrawHint")}</p>
        {set.isError && <p className="text-sm text-red-600">{set.error.message}</p>}
      </div>
    </SettingsSection>
  );
}

/**
 * B42 — runtime-installed third-party plugins.
 *
 * The install is the trust decision, so the section carries the whole model
 * in one hint: the plugin's views run in every member's browser (sandboxed,
 * but fed this workspace's records), which is why the button sits behind
 * `workspace.edit` and not behind mere membership. The BROWSER fetches the
 * manifest — the server only ever stores what an admin's client reviewed —
 * so a manifest must be served with open CORS to be installable, which is a
 * plugin author's explicit opt-in.
 */
/**
 * What an installed plugin actually offers, for the summary line. Views and
 * widgets are listed together because from an admin's side they are the same
 * question — "what did installing this put in front of my members".
 */
function offeringsOf(manifest: ExternalPluginManifest): string[] {
  return [
    ...(manifest.views ?? []).map((view) => view.name),
    ...(manifest.widgets ?? []).map((widget) => widget.name),
  ];
}

function PluginsSection({ workspaceId }: { workspaceId: string }) {
  const t = useT();
  const queryClient = useQueryClient();
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const plugins = useQuery({
    queryKey: ["workspace-plugins", workspaceId],
    queryFn: () => api.workspacePlugins(workspaceId),
  });
  /**
   * B42 P2 — the deployment's catalogue, if it has one. Fetched by this
   * browser rather than by the server, exactly like a manifest, so the
   * server never makes an outbound request on an admin's behalf. A
   * catalogue that is unreachable or malformed yields nothing and the
   * section disappears: discovery is a convenience, and losing it must
   * never take install-by-URL down with it.
   */
  const catalogueUrl = useQuery({
    queryKey: ["plugin-catalogue-url"],
    queryFn: api.pluginCatalogueUrl,
  });
  const catalogueQuery = useQuery({
    queryKey: ["plugin-catalogue", catalogueUrl.data],
    queryFn: async () => {
      const response = await fetch(catalogueUrl.data ?? "");
      if (!response.ok) return [];
      return readPluginCatalogue(await response.json());
    },
    enabled: Boolean(catalogueUrl.data),
    retry: false,
    staleTime: 300_000,
  });
  const refresh = () =>
    void queryClient.invalidateQueries({ queryKey: ["workspace-plugins", workspaceId] });
  const install = useMutation({
    mutationFn: async (manifestUrl: string) => {
      let manifest: unknown;
      try {
        const response = await fetch(manifestUrl);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        manifest = await response.json();
      } catch (cause) {
        throw new Error(
          t("plugins.fetchFailed", {
            error: cause instanceof Error ? cause.message : String(cause),
          }),
        );
      }
      return api.installPlugin(workspaceId, manifestUrl, manifest);
    },
    onSuccess: () => {
      setUrl("");
      setError(null);
      refresh();
    },
    onError: (cause) => setError(cause.message),
  });
  const uninstall = useMutation({
    mutationFn: (pluginId: string) => api.uninstallPlugin(workspaceId, pluginId),
    onSuccess: refresh,
  });
  const installed = plugins.data?.plugins ?? [];
  const catalogue = catalogueQuery.data ?? [];
  return (
    <SettingsSection title={t("plugins.title")} testId="plugins-section">
      <p className="mb-3 text-xs text-gray-500 dark:text-gray-400">{t("plugins.hint")}</p>
      {catalogue.length > 0 && (
        <div className="mb-3" data-testid="plugin-catalogue">
          <p className="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
            {t("plugins.catalogue")}
          </p>
          <ul className="flex flex-col gap-1 text-sm">
            {catalogue.map((entry) => {
              const already = installed.some((plugin) => plugin.name === entry.name);
              return (
                <li key={entry.name} className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{entry.displayName}</span>
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    {entry.description}
                  </span>
                  {entry.homepage && (
                    <a
                      className="text-xs text-blue-600 hover:underline"
                      href={entry.homepage}
                      target="_blank"
                      rel="noreferrer noopener"
                    >
                      {t("plugins.about")}
                    </a>
                  )}
                  <button
                    type="button"
                    className="ml-auto rounded-lg border px-2 py-0.5 text-xs disabled:opacity-50"
                    disabled={already || install.isPending}
                    // Choosing a catalogue entry only fills the box: the
                    // install that follows is the same fetch-validate-snapshot
                    // path as a URL typed by hand, and the admin still sees
                    // what the manifest asked for before it is stored.
                    onClick={() => setUrl(entry.manifestUrl)}
                  >
                    {already ? t("plugins.installed") : t("plugins.choose")}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {installed.length === 0 && (
        <p className="text-sm text-gray-500 dark:text-gray-400">{t("plugins.empty")}</p>
      )}
      <ul className="flex flex-col gap-2">
        {installed.map((plugin) => (
          <li
            key={plugin.id}
            className="flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-sm"
            data-testid="installed-plugin"
          >
            <span className="font-medium">{plugin.manifest.displayName}</span>
            <span className="text-xs text-gray-500 dark:text-gray-400">
              {plugin.name} · v{plugin.manifest.version}
              {offeringsOf(plugin.manifest).map((offering) => ` · ${offering}`)}
            </span>
            {/* P2 — a view that writes is the one thing about an installed
                plugin worth seeing without opening anything, so it is a chip
                on the row rather than a detail behind a click. */}
            {(plugin.manifest.views ?? []).some((view) => view.write) && (
              <span
                className="rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-200"
                data-testid="plugin-writes"
              >
                ✎ {t("plugins.writes")}
              </span>
            )}
            <button
              type="button"
              className="ml-auto text-xs text-gray-500 hover:text-red-600"
              onClick={() => uninstall.mutate(plugin.id)}
            >
              {t("plugins.uninstall")}
            </button>
          </li>
        ))}
      </ul>
      <form
        className="mt-3 flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (url.trim()) install.mutate(url.trim());
        }}
      >
        <input
          type="url"
          required
          className="min-w-64 flex-1 rounded-lg border px-3 py-1.5 text-sm"
          placeholder="https://example.com/simitless-plugin.json"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          data-testid="plugin-url"
        />
        <button
          type="submit"
          disabled={install.isPending}
          className="rounded-lg border px-3 py-1.5 text-sm disabled:opacity-50"
        >
          {t("plugins.install")}
        </button>
      </form>
      {error && (
        <p className="mt-2 text-sm text-red-600" data-testid="plugin-install-error">
          {error}
        </p>
      )}
    </SettingsSection>
  );
}

/**
 * The settings themselves, taking the workspace as an argument.
 *
 * M43 follow-up 4 wanted these over the workspace page as a drawer, the way
 * legacy had them, and a component that read its own route param could only
 * ever be a page. The route below is now a four-line wrapper, which is the
 * shape `AppSettingsPanel` already had — the drawer and the page render the
 * same thing rather than two things that must be kept saying it.
 */
export function WorkspaceSettingsPanel({ workspaceId }: { workspaceId: string }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const session = useSession();
  const t = useT();

  const workspaces = useQuery({ queryKey: ["workspaces"], queryFn: api.workspaces });
  const workspace = workspaces.data?.find((candidate) => candidate.id === workspaceId);
  const myRole = workspace?.role ?? "member";
  const isAdmin = myRole === "admin" || myRole === "owner";

  const [name, setName] = useState<string | null>(null);
  const [slug, setSlug] = useState<string | null>(null);
  const [iconVal, setIconVal] = useState<IconValue | null>(null);
  const effectiveIcon: IconValue = iconVal ?? {
    icon: workspace?.settings?.icon ?? null,
    imageUrl: workspace?.settings?.iconUrl ?? null,
  };
  const rename = useMutation({
    mutationFn: () =>
      api.updateWorkspace(workspaceId, {
        name: (name ?? "").trim() || undefined,
        // Only send the slug when the user actually edited it.
        slug: slug !== null ? slug.trim() : undefined,
        icon: (effectiveIcon.icon ?? "").trim() || null,
        iconUrl: effectiveIcon.imageUrl,
      }),
    onSuccess: () => {
      setSlug(null);
      void queryClient.invalidateQueries({ queryKey: ["workspaces"] });
    },
  });
  const remove = useMutation({
    mutationFn: () => api.deleteWorkspace(workspaceId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["workspaces"] });
      void navigate({ to: "/" });
    },
  });

  // Workspace profile (legacy: address, website, support contact, default language).
  const [profile, setProfile] = useState<{
    postalAddress?: string;
    website?: string;
    supportContact?: string;
    defaultLanguage?: string;
    defaultZone?: string;
  } | null>(null);
  const settings = workspace?.settings ?? {};
  const profileValue = <K extends keyof NonNullable<typeof profile>>(key: K): string =>
    profile?.[key] ?? (settings as Record<string, string | undefined>)[key] ?? "";
  const saveProfile = useMutation({
    mutationFn: () =>
      api.updateWorkspace(workspaceId, {
        postalAddress: profileValue("postalAddress").trim() || null,
        website: profileValue("website").trim() || null,
        supportContact: profileValue("supportContact").trim() || null,
        defaultLanguage: profileValue("defaultLanguage").trim() || null,
        defaultZone: profileValue("defaultZone") || null,
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["workspaces"] }),
  });

  if (workspaces.isLoading)
    return <p className="text-gray-500 dark:text-gray-400">{t("shell.loading")}</p>;
  if (!workspace) return <p className="text-red-600">{t("wsSettings.notFound")}</p>;

  return (
    <div className="mx-auto max-w-2xl">
      <Link
        className="text-sm text-blue-600 hover:underline"
        to="/w/$workspaceId"
        params={{ workspaceId }}
      >
        ← {workspace.name}
      </Link>
      <h1 className="mb-6 text-xl font-semibold">{t("wsSettings.title")}</h1>

      {isAdmin && <JoinRequestsPanel workspaceId={workspaceId} />}

      <SettingsSection title={t("wsSettings.general")} defaultOpen>
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            rename.mutate();
          }}
        >
          <IconPicker
            category="workspace"
            workspaceId={workspaceId}
            value={effectiveIcon}
            disabled={!isAdmin}
            onChange={setIconVal}
          />
          <div className="flex flex-wrap items-center gap-2">
            <input
              className="rounded-lg border px-3 py-1.5 text-sm disabled:bg-gray-50"
              aria-label={t("wsSettings.workspaceNameLabel")}
              value={name ?? workspace.name}
              disabled={!isAdmin}
              onChange={(event) => setName(event.target.value)}
            />
            <button
              className="rounded-lg bg-gray-800 px-3 py-1.5 text-sm text-white disabled:opacity-50"
              disabled={!isAdmin || rename.isPending}
              type="submit"
            >
              {t("wsSettings.rename")}
            </button>
            {rename.isSuccess && (
              <span className="text-sm text-gray-500">{t("wsSettings.saved")}</span>
            )}
            {rename.isError && <span className="text-sm text-red-600">{rename.error.message}</span>}
          </div>
          {/* Editable slug (legacy urlid): old slugs keep resolving via past_slugs. */}
          <label className="flex flex-wrap items-center gap-2 text-sm text-gray-500">
            <span className="text-gray-500 dark:text-gray-400">/</span>
            <input
              className="rounded-lg border px-3 py-1.5 text-sm lowercase disabled:bg-gray-50"
              value={slug ?? workspace.slug}
              disabled={!isAdmin}
              spellCheck={false}
              onChange={(event) =>
                setSlug(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))
              }
            />
            <span className="text-xs text-gray-500 dark:text-gray-400">
              URL name — lowercase, letters, numbers, dashes
            </span>
          </label>
        </form>
        <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
          {t("wsSettings.yourRole")} <span className="font-medium">{myRole}</span>
        </p>
      </SettingsSection>

      <MembersPanel workspaceId={workspaceId} myRole={myRole} myUserId={session.data?.user.id} />

      <SettingsSection title={t("wsSettings.profile")}>
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            saveProfile.mutate();
          }}
        >
          <label className="flex flex-col gap-1 text-sm sm:col-span-2">
            <span className="text-gray-500">{t("wsSettings.postalAddress")}</span>
            <textarea
              className="rounded-lg border px-3 py-1.5 text-sm disabled:bg-gray-50"
              rows={2}
              disabled={!isAdmin}
              value={profileValue("postalAddress")}
              onChange={(event) =>
                setProfile((prev) => ({ ...prev, postalAddress: event.target.value }))
              }
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-gray-500">{t("wsSettings.website")}</span>
            <input
              className="rounded-lg border px-3 py-1.5 text-sm disabled:bg-gray-50"
              type="url"
              placeholder="https://…"
              disabled={!isAdmin}
              value={profileValue("website")}
              onChange={(event) => setProfile((prev) => ({ ...prev, website: event.target.value }))}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-gray-500">{t("wsSettings.supportContact")}</span>
            <input
              className="rounded-lg border px-3 py-1.5 text-sm disabled:bg-gray-50"
              placeholder="support@…"
              disabled={!isAdmin}
              value={profileValue("supportContact")}
              onChange={(event) =>
                setProfile((prev) => ({ ...prev, supportContact: event.target.value }))
              }
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-gray-500">{t("wsSettings.defaultLanguage")}</span>
            <select
              className="rounded-lg border px-3 py-1.5 text-sm disabled:bg-gray-50"
              disabled={!isAdmin}
              value={profileValue("defaultLanguage")}
              onChange={(event) =>
                setProfile((prev) => ({ ...prev, defaultLanguage: event.target.value }))
              }
            >
              <option value="">—</option>
              {Object.entries(LOCALES).map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {/* B107 — the workspace's zone. The server has read one since B35
              (`settings.defaultZone`) and nothing on any screen set it, so it
              was unset everywhere and "today" was Greenwich's. A workspace
              made in a browser now starts in its maker's; this is where that
              guess is seen and corrected.

              Every zone the browser knows, in a plain select: four hundred
              names is long, but a select is searched by typing, and a box to
              type a zone into is a box to mistype one into. */}
          <label className="flex flex-col gap-1 text-sm sm:col-span-2">
            <span className="text-gray-500">{t("wsSettings.defaultZone")}</span>
            <span className="flex flex-wrap items-center gap-2">
              <select
                className="min-w-0 flex-1 rounded-lg border px-3 py-1.5 text-sm disabled:bg-gray-50"
                data-testid="workspace-zone"
                disabled={!isAdmin}
                value={profileValue("defaultZone")}
                onChange={(event) =>
                  setProfile((prev) => ({ ...prev, defaultZone: event.target.value }))
                }
              >
                <option value="">{t("wsSettings.zoneUnset")}</option>
                {zoneChoices(profileValue("defaultZone")).map((zone) => (
                  <option key={zone} value={zone}>
                    {zone}
                  </option>
                ))}
              </select>
              {isAdmin && BROWSER_ZONE && profileValue("defaultZone") !== BROWSER_ZONE && (
                <button
                  type="button"
                  className="rounded-lg border px-3 py-1.5 text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
                  data-testid="workspace-zone-mine"
                  onClick={() => setProfile((prev) => ({ ...prev, defaultZone: BROWSER_ZONE }))}
                >
                  {t("wsSettings.useMyZone", { zone: BROWSER_ZONE })}
                </button>
              )}
            </span>
            <span className="text-xs text-gray-500 dark:text-gray-400">
              {t("wsSettings.defaultZoneHint")}
            </span>
          </label>
          <div className="flex items-center gap-2 sm:col-span-2">
            <button
              className="rounded-lg bg-gray-800 px-3 py-1.5 text-sm text-white disabled:opacity-50"
              disabled={!isAdmin || saveProfile.isPending}
              type="submit"
            >
              {t("wsSettings.saveProfile")}
            </button>
            {saveProfile.isSuccess && (
              <span className="text-sm text-gray-500">{t("wsSettings.saved")}</span>
            )}
            {saveProfile.isError && (
              <span className="text-sm text-red-600">{saveProfile.error.message}</span>
            )}
          </div>
        </form>
      </SettingsSection>

      {/* Below here, ordered by how often an admin comes for it rather than by
          the order these features happened to be built in. Everything from
          here down is closed until asked for: Roles, SCIM and Plugins each
          open on a screenful of controls, and the sweep found the page
          leading with two of them. */}
      {isAdmin && <RolesPanel workspaceId={workspaceId} />}

      {/* B109 — every custom domain of the workspace, and where one for the
          whole workspace is made. Admins only: the server asks for
          `workspace.edit` even to list them, since a row carries its
          challenge token. */}
      {isAdmin && (
        <SettingsSection title={t("domains.title")} testId="workspace-domains">
          <CustomDomains workspaceId={workspaceId} />
        </SettingsSection>
      )}

      {isAdmin && <BackupsPanel workspaceId={workspaceId} />}

      {isAdmin && <AiProviderSection workspaceId={workspaceId} />}

      {isAdmin && <CredentialsPanel workspaceId={workspaceId} />}

      {isAdmin && <PluginsSection workspaceId={workspaceId} />}

      {isAdmin && <ScimPanel workspaceId={workspaceId} />}

      {isAdmin && <ResearchSection workspaceId={workspaceId} />}

      {/* Plan and billing, when a commercial build supplies them (M47). */}
      {CommercialWorkspaceSettings && <CommercialWorkspaceSettings workspaceId={workspaceId} />}

      {myRole === "owner" && (
        <SettingsSection title={t("wsSettings.danger")} danger>
          <p className="mb-3 text-sm text-gray-500">{t("wsSettings.dangerBody")}</p>
          <button
            className="rounded-lg border border-red-300 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50"
            disabled={remove.isPending}
            type="button"
            onClick={() => {
              if (window.confirm(t("wsSettings.deleteConfirm", { name: workspace.name })))
                remove.mutate();
            }}
          >
            {t("wsSettings.delete")}
          </button>
          {remove.isError && <p className="mt-2 text-sm text-red-600">{remove.error.message}</p>}
        </SettingsSection>
      )}
    </div>
  );
}

/** The full-page route (`/w/:workspaceId/settings`), still its own address. */
/** Where this browser is, for the "use mine" button; empty if it will not say. */
const BROWSER_ZONE: string = (() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  } catch {
    return "";
  }
})();

const KNOWN_ZONES: readonly string[] = (() => {
  try {
    return Intl.supportedValuesOf("timeZone");
  } catch {
    return [];
  }
})();

/**
 * The zones to offer, always including the one that is set.
 *
 * The browser's list is of canonical names and leaves some valid ones out —
 * `UTC` itself, in Chromium — and the server accepts any zone the runtime
 * recognises. A stored zone missing from the list would show as "not set"
 * and be cleared by the next Save of anything else in the form.
 */
function zoneChoices(current: string): readonly string[] {
  const extra = [current, BROWSER_ZONE].filter((zone) => zone && !KNOWN_ZONES.includes(zone));
  return extra.length > 0 ? [...new Set([...extra, ...KNOWN_ZONES])] : KNOWN_ZONES;
}

export default function WorkspaceSettingsPage() {
  const { workspaceId } = useParams({ from: "/w/$workspaceId/settings" });
  return <WorkspaceSettingsPanel workspaceId={workspaceId} />;
}
