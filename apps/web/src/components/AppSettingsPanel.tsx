import { publicPageUrl } from "../addresses";
import { useAppsOrigin } from "../appsOrigin";
import CustomDomains from "./CustomDomains";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ApiError, type Application, api, OBJECT_KIND } from "../api";
import { addressAfterDelete, deleteAppQuestion } from "../deleteAppQuestion";
import { useHostTarget } from "../hostTarget";
import { LOCALES } from "../i18n";
import { IconPicker, type IconValue } from "../icons";
import { getLicence } from "../licences";
import { clientRegistry } from "../plugins";
import { LicencePicker } from "./LicenceControls";
import PortalInvitations from "./PortalInvitations";
import ThemeSection from "./ThemeSection";
import WhoIsWorkingPanel from "./WhoIsWorkingPanel";

/** M44: choose the app's landing view (a pluggable AppView) + its config. */
function MainViewSection({
  workspaceId,
  application,
}: {
  workspaceId: string;
  application: Application;
}) {
  const queryClient = useQueryClient();
  const appViews = clientRegistry.listAppViews();
  const [kind, setKind] = useState(application.mainView?.kind ?? "lists");
  const [config, setConfig] = useState<Record<string, unknown>>(application.mainView?.config ?? {});

  const types = useQuery({
    queryKey: ["types", workspaceId, application.id],
    queryFn: () => api.types(workspaceId, application.id),
  });
  const dashboards = useQuery({
    queryKey: ["dashboards", workspaceId, application.id],
    queryFn: () => api.dashboards(workspaceId, application.id),
  });
  const tables = (types.data ?? [])
    .filter((node) => node.kind === OBJECT_KIND && node.parentId === null)
    .map((node) => ({ id: node.id, name: node.name, icon: null }));
  const dashboardSummaries = (dashboards.data ?? []).map((d) => ({ id: d.id, name: d.name }));

  const save = useMutation({
    mutationFn: () =>
      api.updateApplication(workspaceId, application.id, { mainView: { kind, config } }),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["applications", workspaceId] }),
  });

  const ConfigEditor = clientRegistry.getAppView(kind)?.ConfigEditor;

  return (
    <div className="rounded-lg border p-3">
      <p className="mb-2 font-medium text-gray-600">Home view</p>
      <div className="flex flex-col gap-2 text-sm">
        <label className="flex items-center gap-2">
          Layout
          <select
            className="rounded-lg border px-2 py-1"
            value={kind}
            onChange={(event) => {
              setKind(event.target.value);
              setConfig({});
            }}
          >
            {appViews.map((view) => (
              <option key={view.kind} value={view.kind}>
                {view.icon ? `${view.icon} ` : ""}
                {view.name}
              </option>
            ))}
          </select>
        </label>
        {ConfigEditor && (
          <ConfigEditor
            config={config}
            onChange={setConfig}
            tables={tables}
            dashboards={dashboardSummaries}
          />
        )}
        <span>
          <button
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-white disabled:opacity-50"
            type="button"
            disabled={save.isPending}
            onClick={() => save.mutate()}
          >
            Save home view
          </button>
          {save.isSuccess && <span className="ml-2 text-green-700">Saved.</span>}
          {save.isError && <span className="ml-2 text-red-600">{save.error.message}</span>}
        </span>
      </div>
    </div>
  );
}

/**
 * Configuration history: the version trail of this app's configuration, with
 * restore. The counterpart of a record's history — schema/dashboard/workflow
 * changes used to leave only an activity-log line.
 */
function ConfigHistorySection({
  workspaceId,
  application,
}: {
  workspaceId: string;
  application: Application;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const versions = useQuery({
    queryKey: ["config-history", workspaceId, application.id],
    queryFn: () => api.configHistory(workspaceId, application.id),
    enabled: open,
  });
  const restore = useMutation({
    mutationFn: ({ versionId, force }: { versionId: string; force: boolean }) =>
      api.restoreConfigVersion(workspaceId, application.id, versionId, force),
    onSuccess: () => {
      // A restore rewrites the schema and app config — refresh everything.
      void queryClient.invalidateQueries();
    },
  });

  const onRestore = (versionId: string) => {
    if (
      !window.confirm(
        "Restore this configuration version? The current configuration is kept in the history, so this can be undone.",
      )
    )
      return;
    restore.mutate(
      { versionId, force: false },
      {
        onError: (error) => {
          // 409 = the restore would remove tables that still hold records.
          const conflict = error instanceof ApiError && error.status === 409;
          if (
            conflict &&
            window.confirm(
              `${error.message}\n\nDelete those records and restore anyway? This cannot be undone.`,
            )
          ) {
            restore.mutate({ versionId, force: true });
          }
        },
      },
    );
  };

  return (
    <div className="rounded-lg border p-3">
      <div className="flex items-center justify-between">
        <p className="font-medium text-gray-600">Configuration history</p>
        <button
          type="button"
          className="text-sm text-blue-600 hover:underline"
          onClick={() => setOpen(!open)}
        >
          {open ? "Hide" : "Show"}
        </button>
      </div>
      <p className="mt-1 text-xs text-gray-500">
        Every schema, dashboard, workflow or app-setting change is recorded and can be restored.
      </p>
      {open && (
        <div className="mt-2">
          {versions.isPending && (
            <p className="text-xs text-gray-500 dark:text-gray-400">Loading…</p>
          )}
          {versions.isError && <p className="text-xs text-red-600">{versions.error.message}</p>}
          <ul className="divide-y text-sm">
            {(versions.data ?? []).map((version, index) => (
              <li key={version.id} className="flex items-center justify-between gap-2 py-1.5">
                <span className="min-w-0">
                  <span className="font-medium">{version.action}</span>{" "}
                  <span className="text-gray-500">
                    {new Date(version.changedAt).toLocaleString()}
                  </span>
                  <br />
                  <span
                    className="font-mono text-[0.6875rem] text-gray-500 dark:text-gray-400"
                    title={version.digest}
                  >
                    {version.digest.slice(0, 12)}…
                  </span>
                </span>
                {index === 0 ? (
                  <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-500 dark:bg-gray-800">
                    current
                  </span>
                ) : (
                  <button
                    type="button"
                    className="shrink-0 rounded border px-2 py-0.5 text-xs"
                    disabled={restore.isPending}
                    onClick={() => onRestore(version.id)}
                  >
                    Restore
                  </button>
                )}
              </li>
            ))}
          </ul>
          {versions.data?.length === 0 && (
            <p className="text-xs text-gray-500 dark:text-gray-400">No changes recorded yet.</p>
          )}
          {restore.isError && <p className="mt-1 text-xs text-red-600">{restore.error.message}</p>}
        </div>
      )}
    </div>
  );
}

/** M41: lock the configuration, show the attestation, export the bundle. */
function CertificationSection({
  workspaceId,
  application,
}: {
  workspaceId: string;
  application: Application;
}) {
  const queryClient = useQueryClient();
  const certification = useQuery({
    queryKey: ["certification", workspaceId, application.id],
    queryFn: () => api.appCertification(workspaceId, application.id),
  });
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["certification", workspaceId, application.id] });
  const lock = useMutation({
    mutationFn: (level: "schema" | "full") => api.lockApp(workspaceId, application.id, level),
    onSuccess: () => void invalidate(),
  });
  const unlock = useMutation({
    mutationFn: () => api.unlockApp(workspaceId, application.id),
    onSuccess: () => void invalidate(),
  });
  const state = certification.data;

  return (
    <div className="rounded-lg border p-3">
      <p className="mb-2 font-medium text-gray-600">Locking &amp; certification</p>
      {state?.locked && state.lock ? (
        <div className="flex flex-col gap-2">
          <p>
            <span className="mr-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">
              {state.lock.level === "full" ? "fully locked" : "schema locked"}
            </span>
            since {new Date(state.lock.lockedAt).toLocaleString()}
            {state.intact === true && (
              <span className="ml-2 text-green-700 dark:text-green-400">
                ✓ configuration intact
              </span>
            )}
            {state.intact === false && (
              <span className="ml-2 text-red-600">
                ✗ configuration drifted from the attestation!
              </span>
            )}
          </p>
          <p
            className="break-all font-mono text-xs text-gray-500 dark:text-gray-400"
            title="configuration fingerprint"
          >
            {state.lock.digest}
          </p>
          <span className="flex flex-wrap gap-2">
            <a
              className="rounded-lg border px-3 py-1.5 text-blue-600 hover:bg-blue-50"
              href={`/api/workspaces/${workspaceId}/applications/${application.id}/audit-bundle`}
              download
            >
              Download audit bundle ↓
            </a>
            <button
              className="rounded-lg border px-3 py-1.5 disabled:opacity-50"
              disabled={unlock.isPending}
              type="button"
              onClick={() => {
                if (window.confirm("Unlock this app? The unlock is recorded in the audit log."))
                  unlock.mutate();
              }}
            >
              Unlock (owner)
            </button>
          </span>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-gray-500">
            Locking freezes the app's configuration and records a SHA-256 fingerprint of it (the
            attestation) — the basis for audits and certification. <b>Schema lock</b> freezes the
            structure; <b>full lock</b> also freezes views, workflows and settings and forbids
            deleting records (append-only). Records stay editable and every change is hash-chained
            in the history.
          </p>
          <span className="flex flex-wrap gap-2">
            <button
              className="rounded-lg border px-3 py-1.5 disabled:opacity-50"
              disabled={lock.isPending}
              type="button"
              onClick={() => lock.mutate("schema")}
            >
              🔒 Lock schema (owner)
            </button>
            <button
              className="rounded-lg border px-3 py-1.5 disabled:opacity-50"
              disabled={lock.isPending}
              type="button"
              onClick={() => lock.mutate("full")}
            >
              🔒 Full lock (owner)
            </button>
          </span>
        </div>
      )}
      {lock.isError && <p className="mt-2 text-red-600">{lock.error.message}</p>}
      {unlock.isError && <p className="mt-2 text-red-600">{unlock.error.message}</p>}
    </div>
  );
}

/** Public/open access controls (M26, legacy open apps + passphrase). */
/**
 * B15 guest capture (legacy require/optional Name·Email·Phone +
 * addToWorkspace): what an open app asks a visitor before showing data,
 * plus the captured-leads list that capture produces.
 */
function GuestCaptureControls({
  workspaceId,
  application,
}: {
  workspaceId: string;
  application: Application;
}) {
  const queryClient = useQueryClient();
  const [showLeads, setShowLeads] = useState(false);
  const collect = application.config?.collectUserData ?? {};
  const save = useMutation({
    mutationFn: (config: Record<string, unknown>) =>
      api.updateApplication(workspaceId, application.id, { config }),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["applications", workspaceId] }),
  });
  const leads = useQuery({
    queryKey: ["prospects", workspaceId, application.id],
    queryFn: () => api.prospects(workspaceId, application.id),
    enabled: showLeads,
  });

  return (
    <div className="ml-6 flex flex-col gap-2 border-l pl-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
        Ask visitors to introduce themselves
      </p>
      <div className="flex flex-wrap gap-4">
        {(["name", "email", "phone"] as const).map((key) => (
          <label key={key} className="flex items-center gap-1.5">
            {key}
            <select
              className="rounded-lg border px-2 py-1"
              value={collect[key] ?? "off"}
              onChange={(event) =>
                save.mutate({
                  collectUserData: { ...collect, [key]: event.target.value },
                })
              }
            >
              <option value="off">off</option>
              <option value="optional">optional</option>
              <option value="required">required</option>
            </select>
          </label>
        ))}
      </div>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={application.config?.addToWorkspace === true}
          onChange={(event) => save.mutate({ addToWorkspace: event.target.checked })}
        />
        Also add captured visitors to the workspace (as read-only viewers)
      </label>
      <button
        className="self-start text-blue-600 hover:underline"
        type="button"
        onClick={() => setShowLeads((previous) => !previous)}
      >
        {showLeads ? "Hide" : "Show"} captured visitors
      </button>
      {showLeads && (
        <ul className="divide-y rounded-lg border text-xs">
          {(leads.data ?? []).map((lead) => (
            <li key={lead.id} className="flex flex-wrap items-center gap-2 px-2 py-1.5">
              <span className="font-medium">{lead.name || "—"}</span>
              <span className="text-gray-500">{lead.email || "—"}</span>
              <span className="text-gray-500">{lead.phone || "—"}</span>
              <span className="ml-auto text-gray-500 dark:text-gray-400">
                {new Date(lead.createdAt).toLocaleString()}
              </span>
            </li>
          ))}
          {leads.data?.length === 0 && (
            <li className="px-2 py-1.5 text-gray-500 dark:text-gray-400">
              No visitors captured yet.
            </li>
          )}
        </ul>
      )}
      {save.isError && <p className="text-red-600">{save.error.message}</p>}
    </div>
  );
}

function PublicAccessSection({
  workspaceId,
  application,
}: {
  workspaceId: string;
  application: Application;
}) {
  const queryClient = useQueryClient();
  const [passphrase, setPassphrase] = useState("");
  const save = useMutation({
    mutationFn: (input: { open?: boolean; openSubmit?: boolean; openPassphrase?: string | null }) =>
      api.updateApplication(workspaceId, application.id, input),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["applications", workspaceId] }),
  });
  // The address in names (addresses.ts): this is the link that goes on a
  // poster. The ids keep working, so one copied before today still does.
  const appsOrigin = useAppsOrigin(workspaceId);
  const publicUrl = publicPageUrl(
    "open",
    workspaceId,
    application.id,
    appsOrigin,
    window.location.origin,
  );

  return (
    <div className="rounded-lg border p-3">
      <p className="mb-2 font-medium text-gray-600">Public access</p>
      <div className="flex flex-col gap-2">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={application.open === true}
            onChange={(event) => save.mutate({ open: event.target.checked })}
          />
          Publicly viewable (read-only) at{" "}
          <a
            className="text-blue-600 hover:underline"
            href={publicUrl}
            target="_blank"
            rel="noreferrer"
          >
            {publicUrl}
          </a>
        </label>
        {application.open && (
          <>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={application.openSubmit === true}
                onChange={(event) => save.mutate({ openSubmit: event.target.checked })}
              />
              Allow public submissions (guests can add records)
            </label>
            <GuestCaptureControls workspaceId={workspaceId} application={application} />
            <span className="flex items-center gap-2">
              <input
                className="rounded-lg border px-3 py-1.5"
                type="password"
                autoComplete="new-password"
                placeholder={
                  application.hasOpenPassphrase
                    ? "passphrase set — type to replace"
                    : "optional passphrase"
                }
                value={passphrase}
                onChange={(event) => setPassphrase(event.target.value)}
              />
              <button
                className="rounded-lg border px-3 py-1.5"
                type="button"
                onClick={() => {
                  save.mutate({ openPassphrase: passphrase || null });
                  setPassphrase("");
                }}
              >
                {passphrase ? "Set passphrase" : "Clear passphrase"}
              </button>
            </span>
          </>
        )}
        {save.isError && <p className="text-red-600">{save.error.message}</p>}
      </div>
    </div>
  );
}

/**
 * B29 — publish this app as an installable copy in the marketplace. Free (no
 * payments); a listing is a snapshot of the current definition, refreshed on
 * republish. Legacy's `market` flag just linked visitors to the live app —
 * this is a real install, so the schema panel opens on it deliberately.
 */
function MarketplaceSection({
  workspaceId,
  application,
}: {
  workspaceId: string;
  application: Application;
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("other");
  const status = useQuery({
    queryKey: ["marketplace-listing-status", workspaceId, application.id],
    queryFn: () => api.marketplaceListingStatus(workspaceId, application.id),
  });
  const invalidate = () =>
    queryClient.invalidateQueries({
      queryKey: ["marketplace-listing-status", workspaceId, application.id],
    });
  const publish = useMutation({
    mutationFn: () =>
      api.publishToMarketplace(workspaceId, application.id, { title, description, category }),
    onSuccess: () => void invalidate(),
  });
  const unpublish = useMutation({
    mutationFn: () => api.unpublishFromMarketplace(workspaceId, application.id),
    onSuccess: () => void invalidate(),
  });

  if (status.isLoading) return null;
  const listing = status.data;

  return (
    <div className="rounded-lg border p-3">
      <p className="mb-2 font-medium text-gray-600">Marketplace</p>
      {listing?.published ? (
        <div className="flex flex-col gap-2">
          <p className="text-gray-500">
            Published as <span className="font-medium text-gray-700">{listing.title}</span> —{" "}
            {listing.installCount} install{listing.installCount === 1 ? "" : "s"}.{" "}
            <a
              className="text-blue-600 hover:underline"
              href={`/marketplace/${listing.id}`}
              target="_blank"
              rel="noreferrer"
            >
              View listing
            </a>
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Republishing refreshes the listing from the app's current schema (tables, fields, views,
            dashboards, automations — no records).
          </p>
          <div className="flex items-center gap-2">
            <button
              className="rounded-lg border px-3 py-1.5 disabled:opacity-50"
              type="button"
              disabled={publish.isPending}
              onClick={() => {
                setTitle(listing.title);
                setDescription(listing.description);
                setCategory(listing.category);
                publish.mutate();
              }}
            >
              Republish
            </button>
            <button
              className="rounded-lg border border-red-300 px-3 py-1.5 text-red-600 hover:bg-red-50 disabled:opacity-50"
              type="button"
              disabled={unpublish.isPending}
              onClick={() => unpublish.mutate()}
            >
              Unpublish
            </button>
          </div>
        </div>
      ) : (
        <form
          className="flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (title.trim()) publish.mutate();
          }}
        >
          <input
            className="rounded-lg border px-3 py-1.5"
            placeholder="Listing title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
          <textarea
            className="rounded-lg border px-3 py-1.5"
            placeholder="Description (optional)"
            rows={2}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
          <select
            className="rounded-lg border px-3 py-1.5"
            aria-label="Marketplace category"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            {[
              "other",
              "sales",
              "operations",
              "projects",
              "hr",
              "marketing",
              "finance",
              "support",
            ].map((candidate) => (
              <option key={candidate} value={candidate}>
                {candidate}
              </option>
            ))}
          </select>
          <button
            className="self-start rounded-lg bg-gray-800 px-3 py-1.5 text-white disabled:opacity-50"
            type="submit"
            disabled={publish.isPending || !title.trim()}
          >
            Publish to marketplace
          </button>
        </form>
      )}
      {(publish.isError || unpublish.isError) && (
        <p className="mt-1 text-red-600">{(publish.error ?? unpublish.error)?.message}</p>
      )}
    </div>
  );
}

/** Member allow-list (M26, legacy per-app role groups simplified). */
function RestrictedAccessSection({
  workspaceId,
  application,
}: {
  workspaceId: string;
  application: Application;
}) {
  const queryClient = useQueryClient();
  const members = useQuery({
    queryKey: ["workspaces", workspaceId, "members"],
    queryFn: () => api.members(workspaceId),
  });
  const save = useMutation({
    mutationFn: (restrictedTo: string[] | null) =>
      api.updateApplication(workspaceId, application.id, { restrictedTo }),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["applications", workspaceId] }),
  });
  const allowList = Array.isArray(application.restrictedTo) ? application.restrictedTo : null;

  return (
    <div className="rounded-lg border p-3">
      <p className="mb-2 font-medium text-gray-600">Member access</p>
      <label className="mb-2 flex items-center gap-2">
        <input
          type="checkbox"
          checked={allowList !== null}
          onChange={(event) => save.mutate(event.target.checked ? [] : null)}
        />
        Restrict to selected members (admins always have access)
      </label>
      {allowList !== null && (
        <div className="flex flex-wrap gap-3">
          {(members.data ?? [])
            .filter((member) => member.role !== "admin" && member.role !== "owner")
            .map((member) => (
              <label key={member.userId} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={allowList.includes(member.userId)}
                  onChange={(event) =>
                    save.mutate(
                      event.target.checked
                        ? [...allowList, member.userId]
                        : allowList.filter((id) => id !== member.userId),
                    )
                  }
                />
                {member.name || member.email}
              </label>
            ))}
        </div>
      )}
      {save.isError && <p className="text-red-600">{save.error.message}</p>}
    </div>
  );
}

/** M52: app-edition presentation + landing options (legacy App Edition screen). */
/**
 * Category labels: group a workspace's apps (e.g. "HR", "Client work") so the
 * workspace list can filter by them once there are many apps.
 */
function LabelsSection({
  workspaceId,
  application,
}: {
  workspaceId: string;
  application: Application;
}) {
  const queryClient = useQueryClient();
  const labels = application.labels ?? [];
  const [draft, setDraft] = useState("");
  const save = useMutation({
    mutationFn: (next: string[]) =>
      api.updateApplication(workspaceId, application.id, { labels: next }),
    onSuccess: () => {
      setDraft("");
      void queryClient.invalidateQueries({ queryKey: ["applications", workspaceId] });
    },
  });
  const add = () => {
    const value = draft.trim();
    if (!value) return;
    if (labels.some((label) => label.toLowerCase() === value.toLowerCase())) {
      setDraft("");
      return;
    }
    save.mutate([...labels, value]);
  };
  return (
    <div className="rounded-lg border p-3">
      <p className="mb-2 font-medium text-gray-600">Labels</p>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {labels.map((label) => (
          <span
            key={label}
            className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-700 dark:bg-gray-800 dark:text-gray-200"
          >
            {label}
            <button
              type="button"
              title="Remove label"
              className="text-gray-500 dark:text-gray-400 hover:text-red-600"
              onClick={() => save.mutate(labels.filter((other) => other !== label))}
            >
              ✕
            </button>
          </span>
        ))}
        {labels.length === 0 && (
          <span className="text-xs text-gray-500 dark:text-gray-400">No labels yet.</span>
        )}
      </div>
      <div className="flex gap-2">
        <input
          className="flex-1 rounded border px-2 py-1 text-sm"
          placeholder="Add a label (e.g. HR)…"
          value={draft}
          maxLength={40}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add();
            }
          }}
        />
        <button
          type="button"
          className="rounded border px-2 py-1 text-sm"
          disabled={save.isPending}
          onClick={add}
        >
          Add
        </button>
      </div>
      <p className="mt-1 text-xs text-gray-500">
        Used to group and filter apps in the workspace list.
      </p>
      {save.isError && <p className="text-red-600">{save.error.message}</p>}
    </div>
  );
}

function AppearanceSection({
  workspaceId,
  application,
}: {
  workspaceId: string;
  application: Application;
}) {
  const queryClient = useQueryClient();
  const config = application.config ?? {};
  const save = useMutation({
    mutationFn: (patch: Record<string, unknown>) =>
      api.updateApplication(workspaceId, application.id, { config: patch }),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["applications", workspaceId] }),
  });
  const [terms, setTerms] = useState<string | null>(null);
  const [welcome, setWelcome] = useState<string | null>(null);

  const toggle = (
    key: "hideBreadcrumbs" | "hideFooter" | "useAppIcon" | "greyHeader" | "whiteLabel",
    label: string,
  ) => (
    <label className="flex items-center gap-2">
      <input
        type="checkbox"
        checked={config[key] === true}
        onChange={(event) => save.mutate({ [key]: event.target.checked })}
      />
      {label}
    </label>
  );

  return (
    <div className="rounded-lg border p-3">
      <p className="mb-2 font-medium text-gray-600">Appearance &amp; landing</p>
      <div className="flex flex-col gap-2">
        {/* A theme has a main colour, and it is this one: chosen there. */}
        <label className={`items-center gap-2 ${config.theme ? "hidden" : "flex"}`}>
          Brand colour
          <input
            type="color"
            className="h-7 w-10 rounded border"
            value={config.brandColor ?? "#2563eb"}
            onChange={(event) => save.mutate({ brandColor: event.target.value })}
          />
          {config.brandColor && (
            <button
              type="button"
              className="text-xs text-gray-500 hover:underline"
              onClick={() => save.mutate({ brandColor: null })}
            >
              reset
            </button>
          )}
        </label>
        {toggle("hideBreadcrumbs", "Hide breadcrumbs")}
        {toggle("hideFooter", "Hide footer")}
        {toggle("greyHeader", "Plain header (no brand tint)")}
        {toggle("whiteLabel", "No platform attribution on public pages")}
        {toggle("useAppIcon", "Use the app icon instead of the workspace icon")}
        <div>
          <span className="text-gray-500">
            Content languages — records of this app can carry translations of translatable fields
            (M58); public pages serve them via <code>?lang=</code>
          </span>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {Object.entries(LOCALES).map(([code, label]) => {
              const langs = Array.isArray(config.contentLangs)
                ? (config.contentLangs as string[])
                : [];
              const active = langs.includes(code);
              return (
                <button
                  key={code}
                  type="button"
                  className={`rounded-full border px-2.5 py-0.5 text-xs ${
                    active
                      ? "border-indigo-400 bg-indigo-50 text-indigo-800"
                      : "text-gray-500 hover:bg-gray-50"
                  }`}
                  onClick={() =>
                    save.mutate({
                      contentLangs: active
                        ? langs.filter((lang) => lang !== code)
                        : [...langs, code],
                    })
                  }
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
        <label className="flex flex-col gap-1">
          <span className="text-gray-500">Terms &amp; Conditions link (shown in the app menu)</span>
          <span className="flex gap-2">
            <input
              className="flex-1 rounded-lg border px-3 py-1.5"
              type="url"
              placeholder="https://…"
              value={terms ?? config.termsUrl ?? ""}
              onChange={(event) => setTerms(event.target.value)}
            />
            <button
              className="rounded-lg border px-3 py-1.5"
              type="button"
              onClick={() =>
                save.mutate({ termsUrl: (terms ?? config.termsUrl ?? "").trim() || null })
              }
            >
              Save
            </button>
          </span>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-gray-500">Public landing welcome message</span>
          <span className="flex gap-2">
            <textarea
              className="flex-1 rounded-lg border px-3 py-1.5"
              rows={2}
              placeholder="Welcome! Use this app to…"
              value={welcome ?? config.welcomeMessage ?? ""}
              onChange={(event) => setWelcome(event.target.value)}
            />
            <button
              className="self-start rounded-lg border px-3 py-1.5"
              type="button"
              onClick={() =>
                save.mutate({
                  welcomeMessage: (welcome ?? config.welcomeMessage ?? "").trim() || null,
                })
              }
            >
              Save
            </button>
          </span>
        </label>
        {save.isError && <p className="text-red-600">{save.error.message}</p>}
      </div>
    </div>
  );
}

/** M53: default data licence for the app's records (legacy app/licence). */
function DataLicenceSection({
  workspaceId,
  application,
}: {
  workspaceId: string;
  application: Application;
}) {
  const queryClient = useQueryClient();
  const current = application.config?.licence ?? null;
  const save = useMutation({
    mutationFn: (licence: string | null) =>
      api.updateApplication(workspaceId, application.id, { config: { licence } }),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["applications", workspaceId] }),
  });
  const licence = getLicence(current);
  return (
    <div className="rounded-lg border p-3">
      <p className="mb-2 font-medium text-gray-600">Data licence</p>
      <div className="flex flex-col gap-2">
        <label className="flex flex-wrap items-center gap-2" htmlFor="app-default-licence">
          Default licence for this app's data
          <LicencePicker
            id="app-default-licence"
            value={current}
            onChange={(id) => save.mutate(id)}
          />
        </label>
        {licence && (
          <p className="text-xs text-gray-500">
            {licence.url ? (
              <a
                className="text-blue-600 hover:underline"
                href={licence.url}
                target="_blank"
                rel="noreferrer"
              >
                Read the full licence ↗
              </a>
            ) : (
              "A Simitless custom authorisation — the creator retains control."
            )}
            {" · "}
            {[
              licence.permissions.attribution && "attribution",
              licence.permissions.commercial ? "commercial ok" : "non-commercial",
              licence.permissions.modifications ? "modifiable" : "no derivatives",
              licence.permissions.shareAlike && "share-alike",
            ]
              .filter(Boolean)
              .join(", ")}
          </p>
        )}
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Shown on records and public pages. A data type can override this in its schema.
        </p>
        {save.isError && <p className="text-red-600">{save.error.message}</p>}
      </div>
    </div>
  );
}

/** M48: external end-user portal — allow public sign-up + show the portal URL. */
function PortalSection({
  workspaceId,
  application,
}: {
  workspaceId: string;
  application: Application;
}) {
  const queryClient = useQueryClient();
  const on = application.config?.portalSignup === true;
  const save = useMutation({
    mutationFn: (portalSignup: boolean) =>
      api.updateApplication(workspaceId, application.id, { config: { portalSignup } }),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["applications", workspaceId] }),
  });
  // B147 — where the portal is and who has been invited to it. Asked here as
  // well as by the invitations below (one request; the key is shared) for
  // the address: the server knows which of the workspace's domains is this
  // portal's, and an address built from this page's own host is wrong for a
  // maker reading it on the platform when their customers use a domain.
  const invitations = useQuery({
    queryKey: ["portal-invitations", workspaceId, application.id],
    queryFn: () => api.portalInvitations(workspaceId, application.id),
  });
  const appsOrigin = useAppsOrigin(workspaceId);
  const portalUrl =
    invitations.data?.address ??
    publicPageUrl("portal", workspaceId, application.id, appsOrigin, window.location.origin);
  // Sign-up runs the secure "verify your email" flow only when the deployment
  // can send mail; otherwise it falls back to instant sign-up, which lets an
  // attacker probe which email addresses already have an account.
  const signupMode = useQuery({
    queryKey: ["portal-meta", workspaceId, application.id],
    queryFn: () => api.portalMeta(workspaceId, application.id),
    enabled: on,
  });
  return (
    <div className="rounded-lg border p-3">
      <p className="mb-2 font-medium text-gray-600">External user portal</p>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={on}
          onChange={(event) => save.mutate(event.target.checked)}
        />
        Let external users sign up and manage their own records
      </label>
      {on && signupMode.data?.mode === "instant" && (
        <p className="mt-2 rounded border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
          ⚠️ <span className="font-medium">No email server configured.</span> Sign-up logs people in
          immediately instead of emailing a confirmation link. That also means the sign-up form
          reveals whether an email address already has an account. Set <code>SMTP_URL</code> on the
          server to switch to the secure confirm-by-email flow.
        </p>
      )}
      {on && signupMode.data?.mode === "verify-email" && (
        <p className="mt-2 text-xs text-gray-500">
          ✅ Sign-ups are confirmed by email before the account can be used.
        </p>
      )}
      {on && (
        <p className="mt-2 text-xs text-gray-500">
          Portal at{" "}
          <a
            className="text-blue-600 hover:underline"
            href={portalUrl}
            target="_blank"
            rel="noreferrer"
          >
            {portalUrl}
          </a>
          . External users see tables you mark as{" "}
          <span className="font-medium">portal-visible</span> in the schema editor — by default only
          records they created; each table can instead expose rows matching rules (e.g. an email
          field equal to <code>{"{{me.email}}"}</code>) or all rows.
        </p>
      )}
      {save.isError && <p className="text-red-600">{save.error.message}</p>}
      <PortalInvitations workspaceId={workspaceId} appId={application.id} />
      <PortalUsersList
        workspaceId={workspaceId}
        appId={application.id}
        hasPortal={invitations.data?.portal === true}
      />
    </div>
  );
}

/**
 * Who has access to this app's portal (admin+), with revoke, and the
 * organisations they are grouped in.
 *
 * `hasPortal` is what shows the organisations before anybody has arrived:
 * since B147 people are invited *into* an organisation, so one has to be
 * creatable while the list of people is still empty.
 */
function PortalUsersList({
  workspaceId,
  appId,
  hasPortal,
}: {
  workspaceId: string;
  appId: string;
  hasPortal: boolean;
}) {
  const queryClient = useQueryClient();
  const portalUsers = useQuery({
    queryKey: ["portal-users", workspaceId, appId],
    queryFn: () => api.portalUsers(workspaceId, appId),
  });
  const revoke = useMutation({
    mutationFn: (userId: string) => api.revokePortalUser(workspaceId, appId, userId),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["portal-users", workspaceId, appId] }),
  });
  // M48 — organisations, and each end-user's place in one. Loaded here
  // rather than in a section of its own: an org exists to group these
  // people, and a list of empty groups above a list of ungrouped people
  // would be two screens for one idea.
  const orgs = useQuery({
    queryKey: ["portal-orgs", workspaceId, appId],
    queryFn: () => api.portalOrgs(workspaceId, appId),
  });
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["portal-users", workspaceId, appId] });
    void queryClient.invalidateQueries({ queryKey: ["portal-orgs", workspaceId, appId] });
  };
  const setGrant = useMutation({
    mutationFn: (input: {
      userId: string;
      patch: { orgId?: string | null; role?: "admin" | "member" };
    }) => api.setPortalGrant(workspaceId, appId, input.userId, input.patch),
    onSuccess: refresh,
  });
  const addOrg = useMutation({
    mutationFn: (name: string) => api.createPortalOrg(workspaceId, appId, name),
    onSuccess: refresh,
  });
  const people = portalUsers.data ?? [];
  if (people.length === 0 && !hasPortal) return null;
  return (
    <div className="mt-3">
      {people.length > 0 && (
        <p className="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
          Portal users ({people.length})
        </p>
      )}
      {people.length > 0 && (
        <ul className="divide-y rounded-lg border text-xs">
          {people.map((portalUser) => (
            <li
              key={portalUser.userId}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5"
            >
              <span>
                {portalUser.name || portalUser.email}
                <span className="ml-2 text-gray-500 dark:text-gray-400">{portalUser.email}</span>
                {!portalUser.emailVerified && (
                  <span className="ml-2 rounded bg-amber-50 px-1.5 py-0.5 text-amber-700">
                    unverified
                  </span>
                )}
              </span>
              <span className="flex items-center gap-2">
                {/* M48 — the group whose records this person shares, and what
                they may do in it. Both are the maker's call: an end-user
                never chooses their own scope. */}
                <select
                  className="rounded border px-1.5 py-0.5"
                  data-testid="portal-user-org"
                  value={portalUser.orgId ?? ""}
                  onChange={(event) =>
                    setGrant.mutate({
                      userId: portalUser.userId,
                      patch: { orgId: event.target.value || null },
                    })
                  }
                >
                  <option value="">no organisation</option>
                  {(orgs.data ?? []).map((org) => (
                    <option key={org.id} value={org.id}>
                      {org.name}
                    </option>
                  ))}
                </select>
                <select
                  className="rounded border px-1.5 py-0.5"
                  data-testid="portal-user-role"
                  value={portalUser.role === "admin" ? "admin" : "member"}
                  onChange={(event) =>
                    setGrant.mutate({
                      userId: portalUser.userId,
                      patch: { role: event.target.value as "admin" | "member" },
                    })
                  }
                >
                  <option value="member">member</option>
                  <option value="admin">org admin</option>
                </select>
                <button
                  type="button"
                  className="text-red-600 dark:text-red-400 hover:underline"
                  onClick={() => {
                    if (window.confirm(`Revoke portal access for ${portalUser.email}?`))
                      revoke.mutate(portalUser.userId);
                  }}
                >
                  Revoke
                </button>
              </span>
            </li>
          ))}
          {revoke.isError && <li className="px-3 py-1.5 text-red-600">{revoke.error.message}</li>}
          {setGrant.isError && (
            <li className="px-3 py-1.5 text-red-600">{setGrant.error.message}</li>
          )}
        </ul>
      )}
      <form
        className="mt-2 flex items-center gap-2 text-xs"
        onSubmit={(event) => {
          event.preventDefault();
          const input = event.currentTarget.elements.namedItem("orgName") as HTMLInputElement;
          if (input.value.trim()) {
            addOrg.mutate(input.value.trim());
            input.value = "";
          }
        }}
      >
        <input
          name="orgName"
          className="rounded border px-2 py-1"
          placeholder="New organisation"
          data-testid="portal-org-name"
        />
        <button type="submit" className="rounded border px-2 py-1 hover:bg-gray-50">
          Add
        </button>
      </form>
    </div>
  );
}

/** Per-app stylesheet (M27, legacy updateAppCss). */
function CustomCssSection({
  workspaceId,
  application,
}: {
  workspaceId: string;
  application: Application;
}) {
  const queryClient = useQueryClient();
  const [css, setCss] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: () =>
      api.updateApplication(workspaceId, application.id, {
        customCss: (css ?? application.customCss ?? "").trim() || null,
      }),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["applications", workspaceId] }),
  });
  return (
    <div className="rounded-lg border p-3">
      <p className="mb-2 font-medium text-gray-600">Custom CSS</p>
      <textarea
        className="h-24 w-full rounded-lg border p-2 font-mono text-xs"
        placeholder={".my-app h2 { color: rebeccapurple }"}
        value={css ?? application.customCss ?? ""}
        onChange={(event) => setCss(event.target.value)}
      />
      <button
        className="mt-1 rounded-lg bg-gray-800 px-3 py-1.5 text-white disabled:opacity-50"
        disabled={save.isPending}
        type="button"
        onClick={() => save.mutate()}
      >
        Save CSS
      </button>
      <span className="ml-2 text-xs text-gray-500 dark:text-gray-400">
        applied to this app's pages, including the public one
      </span>
      {save.isError && <p className="text-red-600">{save.error.message}</p>}
    </div>
  );
}

/** App settings (M24): rename, icon, export definition, danger-zone delete. */
export default function AppSettingsPanel({
  workspaceId,
  application,
  defaultOpen = false,
}: {
  workspaceId: string;
  application: Application;
  defaultOpen?: boolean;
}) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(defaultOpen);
  const [name, setName] = useState<string | null>(null);
  const [slug, setSlug] = useState<string | null>(null);
  const [iconVal, setIconVal] = useState<IconValue | null>(null);
  const [description, setDescription] = useState<string | null>(null);
  const effectiveIcon: IconValue = iconVal ?? {
    icon: application.icon ?? null,
    imageUrl: application.config?.iconUrl ?? null,
  };

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["applications", workspaceId] });
  const save = useMutation({
    mutationFn: () =>
      api.updateApplication(workspaceId, application.id, {
        name: (name ?? application.name).trim(),
        // Only send the slug when the user actually edited it.
        slug: slug !== null ? slug.trim() : undefined,
        icon: (effectiveIcon.icon ?? "").trim() || null,
        config: {
          description: (description ?? application.config?.description ?? "").trim() || null,
          iconUrl: effectiveIcon.imageUrl,
        },
      }),
    onSuccess: () => {
      setSlug(null);
      void invalidate();
    },
  });
  // The same key the domains section below reads by, so this is its answer
  // and not a second request. Wanted for what deleting the app is about to
  // cost (`deleteAppQuestion`).
  const domains = useQuery({
    queryKey: ["domains", workspaceId, application.id],
    queryFn: () => api.domains(workspaceId, application.id),
    enabled: open,
  });
  // B150 — and whether it is in the marketplace, which deleting it ends.
  // The marketplace section's own key, so this is its answer too.
  const listing = useQuery({
    queryKey: ["marketplace-listing-status", workspaceId, application.id],
    queryFn: () => api.marketplaceListingStatus(workspaceId, application.id),
    enabled: open,
  });
  // What this hostname opens, and where the platform is when it opens this
  // very app: the domain goes with the app, and the page cannot stay on it
  // (`addressAfterDelete`). Asked for before the button is pressed, because
  // afterwards this host is nobody's to ask.
  const here = useHostTarget(true).data;
  const authMeta = useQuery({
    queryKey: ["auth-meta"],
    queryFn: api.authMeta,
    enabled: open && here?.appId === application.id,
  });
  const remove = useMutation({
    mutationFn: () => api.deleteApplication(workspaceId, application.id),
    onSuccess: () => {
      const elsewhere = addressAfterDelete(
        here,
        application.id,
        authMeta.data?.platformUrl,
        workspaceId,
      );
      if (elsewhere) {
        // A whole navigation and not the router's: it is another origin.
        window.location.assign(elsewhere);
        return;
      }
      void invalidate();
      void navigate({ to: "/w/$workspaceId", params: { workspaceId } });
    },
  });

  return (
    <section className="rounded-lg border p-4">
      <button
        className="text-sm font-semibold uppercase tracking-wide text-gray-500 hover:text-gray-700"
        type="button"
        onClick={() => setOpen((previous) => !previous)}
      >
        {open ? "▾" : "▸"} App settings
      </button>
      {open && (
        <div className="mt-3 space-y-3 text-sm">
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              if ((name ?? application.name).trim()) save.mutate();
            }}
          >
            <IconPicker
              category="app"
              workspaceId={workspaceId}
              appId={application.id}
              value={effectiveIcon}
              onChange={setIconVal}
            />
            <div className="flex flex-wrap items-center gap-2">
              <input
                className="rounded-lg border px-3 py-1.5"
                // B76 — only the Save button beside it says what this is, and
                // a screen reader reaches an unnamed box. The table's name box
                // and the workspace's were named in B75; this one lives in a
                // drawer nothing scanned. English, like the rest of this panel.
                aria-label="Application name"
                value={name ?? application.name}
                onChange={(event) => setName(event.target.value)}
              />
              <button
                className="rounded-lg bg-gray-800 px-3 py-1.5 text-white disabled:opacity-50"
                disabled={save.isPending}
                type="submit"
              >
                Save
              </button>
            </div>
            {/* Editable slug (legacy urlid): old slugs keep resolving via past_slugs. */}
            <label className="flex flex-wrap items-center gap-2 text-gray-500">
              <span className="text-gray-500 dark:text-gray-400">/</span>
              <input
                className="rounded-lg border px-3 py-1.5 lowercase"
                value={slug ?? application.slug}
                spellCheck={false}
                onChange={(event) =>
                  setSlug(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))
                }
              />
              <span className="text-xs text-gray-500 dark:text-gray-400">
                URL name — lowercase, letters, numbers, dashes
              </span>
            </label>
            {save.isSuccess && <span className="text-green-700">Saved.</span>}
            {save.isError && <span className="text-red-600">{save.error.message}</span>}
          </form>

          <label className="flex flex-col gap-1">
            <span className="text-gray-500">Description (shown on the app + public landing)</span>
            <textarea
              className="w-full rounded-lg border px-3 py-1.5"
              rows={2}
              placeholder="What this app is for…"
              value={description ?? application.config?.description ?? ""}
              onChange={(event) => setDescription(event.target.value)}
              onBlur={() => {
                const next = (description ?? "").trim();
                if (description !== null && next !== (application.config?.description ?? ""))
                  save.mutate();
              }}
            />
          </label>

          <p>
            <a
              className="text-blue-600 hover:underline"
              href={`/api/workspaces/${workspaceId}/applications/${application.id}/definition`}
            >
              Export app definition (.json) ↓
            </a>
            <span className="ml-2 text-gray-500 dark:text-gray-400">
              schema, views, dashboards and workflows — no records
            </span>
          </p>

          <WhoIsWorkingPanel workspaceId={workspaceId} appId={application.id} />
          <MainViewSection workspaceId={workspaceId} application={application} />
          <ThemeSection workspaceId={workspaceId} application={application} />
          <AppearanceSection workspaceId={workspaceId} application={application} />
          <LabelsSection workspaceId={workspaceId} application={application} />
          <DataLicenceSection workspaceId={workspaceId} application={application} />
          <PortalSection workspaceId={workspaceId} application={application} />
          <CustomDomains workspaceId={workspaceId} application={application} />
          <PublicAccessSection workspaceId={workspaceId} application={application} />
          <RestrictedAccessSection workspaceId={workspaceId} application={application} />
          <CustomCssSection workspaceId={workspaceId} application={application} />
          <MarketplaceSection workspaceId={workspaceId} application={application} />
          <CertificationSection workspaceId={workspaceId} application={application} />
          <ConfigHistorySection workspaceId={workspaceId} application={application} />

          <div className="rounded-lg border border-red-200 p-3">
            <p className="mb-2 text-gray-500">
              Deleting this app permanently removes its tables, records, views, dashboards and
              workflows, along with any custom domain that opens it and its listing in the
              marketplace.
            </p>
            <button
              className="rounded-lg border border-red-300 px-3 py-1.5 text-red-600 hover:bg-red-50 disabled:opacity-50"
              disabled={remove.isPending}
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    deleteAppQuestion(
                      application.name,
                      // Not `data ?? []`: a list that was not read is not an
                      // empty one, and the question says which it has.
                      domains.isSuccess ? domains.data.map((each) => each.domain) : undefined,
                      // The same three answers: published, not, and not known.
                      listing.isSuccess
                        ? listing.data.published
                          ? { title: listing.data.title }
                          : null
                        : undefined,
                    ),
                  )
                )
                  remove.mutate();
              }}
            >
              Delete this app
            </button>
            {remove.isError && <p className="mt-2 text-red-600">{remove.error.message}</p>}
          </div>
        </div>
      )}
    </section>
  );
}
