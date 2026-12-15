import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { type AppConfig, api, type CollectField, OBJECT_KIND, type TypeNode } from "../api";
import { appColorsCss } from "../appColors";
import { authClient, useSession } from "../auth-client";
import NewEntryForm from "../components/NewEntryForm";
import PublishedPageBody from "../components/PublishedPageBody";
import { effectiveContentLang } from "../contentLang";
import { buildCellContext } from "../fieldContext";
import { SIGN_IN_HREF } from "../frontDoor";
import { LOCALES, useI18n, useT } from "../i18n";
import { clientRegistry } from "../plugins";
import { usePageMeta } from "../seo";
import { shownFields } from "../shownFields";

/**
 * Public app page (legacy open apps): read-only tables behind an optional
 * passphrase, guest submissions when enabled, and a request-to-join button
 * for signed-in visitors.
 */
export default function OpenAppPage() {
  const { workspaceId, appId } = useParams({ from: "/open/$workspaceId/$appId" });
  const queryClient = useQueryClient();
  const session = useSession();
  const [passphrase, setPassphrase] = useState("");
  const [unlocked, setUnlocked] = useState<string | undefined>(undefined);
  const [tableId, setTableId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [joinNote, setJoinNote] = useState<string | null>(null);
  /**
   * B27 P2 — the app's landing, if it has one. Queried independently of the
   * app itself and rendered *before* the passphrase gate: the landing is
   * where a maker explains that there is a passphrase, so putting it behind
   * the passphrase would leave nowhere to say so. `showData` is the visitor
   * stepping past the front door into the app proper.
   */
  const [showData, setShowData] = useState(false);

  const { language } = useI18n();
  const t = useT();

  const app = useQuery({
    queryKey: ["open", workspaceId, appId, unlocked],
    queryFn: () => api.openApp(workspaceId, appId, unlocked),
    retry: false,
  });
  const landing = useQuery({
    queryKey: ["open-landing", workspaceId, appId],
    queryFn: () => api.openAppLanding(workspaceId, appId),
    // 404 is the ordinary answer for an app with no landing, not a failure
    // worth retrying — most apps will never have one.
    retry: false,
  });
  usePageMeta(
    app.data ? `${app.data.name} — Simitless` : null,
    (app.data as { config?: { description?: string | null } } | undefined)?.config?.description ??
      null,
    language,
  );
  const table =
    app.data?.tables.find((candidate) => candidate.id === tableId) ?? app.data?.tables[0];

  // M58 P2 visitor language switcher: ?lang= in the URL seeds the choice
  // (the B25 locale prefix also lands here via the UI language fallback).
  const [chosenLang, setChosenLang] = useState<string | null>(null);
  const urlLang =
    typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("lang");
  const contentLangs = app.data?.contentLangs ?? [];
  const contentLang = effectiveContentLang(urlLang, chosenLang, language, contentLangs);
  const pickLang = (lang: string) => {
    setChosenLang(lang);
    const url = new URL(window.location.href);
    if (lang) url.searchParams.set("lang", lang);
    else url.searchParams.delete("lang");
    window.history.replaceState(null, "", url);
  };

  // B15 guest capture (legacy openAccessIntersticial): the app's config says
  // which visitor details to ask for; the returned token unlocks the data
  // routes and is remembered per app, so the interstitial shows once.
  const [captureToken, setCaptureToken] = useState<string | null>(() =>
    typeof window === "undefined" ? null : localStorage.getItem(`simitless.openCapture.${appId}`),
  );
  const appConfig = (app.data as { config?: AppConfig } | undefined)?.config;
  const collect = appConfig?.collectUserData;
  const captureActive = [collect?.name, collect?.email, collect?.phone].some(
    (mode) => mode === "optional" || mode === "required",
  );
  const needsCapture = captureActive && !captureToken;
  const [visitor, setVisitor] = useState({ name: "", email: "", phone: "" });
  const access = useMutation({
    mutationFn: async () => {
      // legacy addToWorkspace auto-added the guest: that needs an account, so
      // a fully anonymous visitor gets an anonymous one first (claimable
      // later, same flow as the template launcher).
      if (appConfig?.addToWorkspace && !session.data) await authClient.signIn.anonymous();
      return api.openAccess(workspaceId, appId, { passphrase: unlocked, ...visitor });
    },
    onSuccess: ({ token }) => {
      localStorage.setItem(`simitless.openCapture.${appId}`, token);
      setCaptureToken(token);
    },
  });

  const rows = useQuery({
    queryKey: [
      "open",
      workspaceId,
      appId,
      "entries",
      table?.id,
      unlocked,
      contentLang,
      captureToken,
    ],
    queryFn: () =>
      api.openEntries(workspaceId, appId, table!.id, unlocked, contentLang, captureToken),
    enabled: Boolean(table) && !needsCapture,
    retry: false,
  });
  const submit = useMutation({
    mutationFn: (data: Record<string, unknown>) =>
      api.openSubmit(workspaceId, appId, {
        typeId: table!.id,
        data,
        passphrase: unlocked,
        captureToken: captureToken ?? undefined,
      }),
    onSuccess: () => {
      setSubmitting(false);
      void queryClient.invalidateQueries({ queryKey: ["open", workspaceId, appId] });
    },
  });
  const join = useMutation({
    mutationFn: () => api.requestJoin(workspaceId, "via public app page"),
    onSuccess: () => setJoinNote(t("openApp.joinSent")),
  });

  // A stale/revoked capture token comes back as 403 needsCapture on the
  // entries read — drop it so the interstitial shows again.
  const rowsError = rows.error as { status?: number } | null;
  useEffect(() => {
    if (rows.isError && rowsError?.status === 403 && captureToken) {
      localStorage.removeItem(`simitless.openCapture.${appId}`);
      setCaptureToken(null);
    }
  }, [rows.isError, rowsError?.status, captureToken, appId]);

  // The front door, before anything that could turn a visitor away: an app
  // may be private, or passphrase-gated, and still want a public shopfront.
  if (landing.data && !showData) {
    const { title, body, embeds, appName, appIcon, whiteLabel } = landing.data;
    return (
      <div className="mx-auto max-w-3xl px-6 py-10 font-sans" data-testid="app-landing">
        <p className="mb-2 text-gray-500 dark:text-gray-400 text-sm">
          {appIcon && <span className="mr-1">{appIcon}</span>}
          {appName}
        </p>
        <h1 className="mb-6 font-bold text-3xl">{title}</h1>
        <PublishedPageBody body={body} embeds={embeds} />
        <div className="mt-10 flex items-center justify-between border-t pt-4">
          <button
            type="button"
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm text-white"
            onClick={() => setShowData(true)}
          >
            {t("openApp.openApp")}
          </button>
          {/* B32 (legacy `wl`): an app that asked to be unbranded drops the
              attribution on its own public pages too. */}
          {!whiteLabel && <span className="text-gray-300 text-xs">{t("openApp.poweredBy")}</span>}
        </div>
      </div>
    );
  }

  const needsPassphrase =
    app.isError && (app.error as { status?: number } | undefined)?.status === 401;

  if (
    needsPassphrase ||
    (app.isError && unlocked === undefined && app.error.message.includes("passphrase"))
  ) {
    return (
      <div className="mx-auto mt-24 max-w-sm rounded-xl border p-8 font-sans">
        <h1 className="mb-3 text-xl font-bold">{t("openApp.protected")}</h1>
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            setUnlocked(passphrase);
          }}
        >
          <input
            className="flex-1 rounded-lg border px-3 py-2"
            type="password"
            placeholder={t("openApp.passphrase")}
            value={passphrase}
            onChange={(event) => setPassphrase(event.target.value)}
          />
          <button className="rounded-lg bg-blue-600 px-4 py-2 text-white" type="submit">
            {t("openApp.open")}
          </button>
        </form>
      </div>
    );
  }
  if (app.isError)
    return <p className="mx-auto mt-24 max-w-md text-center text-red-600">{app.error.message}</p>;
  if (!app.data)
    return (
      <p className="mx-auto mt-24 max-w-md text-center text-gray-500 dark:text-gray-400">
        {t("openApp.loading")}
      </p>
    );

  // B15 guest capture interstitial (legacy openAccessIntersticial): shown
  // once, before any data — required fields block, optional ones don't.
  if (needsCapture) {
    const captureField = (
      key: "name" | "email" | "phone",
      mode: CollectField | undefined,
      label: string,
      type: string,
    ) =>
      mode === "optional" || mode === "required" ? (
        <label className="block text-sm">
          <span className="text-gray-500">
            {label}
            {mode === "required" && (
              <span className="ml-0.5 text-red-600 dark:text-red-400">*</span>
            )}
          </span>
          <input
            className="mt-1 w-full rounded-lg border px-3 py-2"
            type={type}
            required={mode === "required"}
            value={visitor[key]}
            onChange={(event) =>
              setVisitor((previous) => ({ ...previous, [key]: event.target.value }))
            }
          />
        </label>
      ) : null;
    return (
      <div className="mx-auto mt-24 max-w-sm rounded-xl border p-8 font-sans">
        <h1 className="mb-1 text-xl font-bold">
          {app.data.icon && <span className="mr-1">{String(app.data.icon)}</span>}
          {app.data.name}
        </h1>
        <p className="mb-4 text-sm text-gray-500">{t("openApp.introduceYourself")}</p>
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            access.mutate();
          }}
        >
          {captureField("name", collect?.name, t("openApp.captureName"), "text")}
          {captureField("email", collect?.email, t("openApp.captureEmail"), "email")}
          {captureField("phone", collect?.phone, t("openApp.capturePhone"), "tel")}
          <button
            className="rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
            type="submit"
            disabled={access.isPending}
          >
            {t("openApp.continue")}
          </button>
          {access.isError && <p className="text-sm text-red-600">{access.error.message}</p>}
        </form>
      </div>
    );
  }

  const fields = (table?.fields ?? []) as TypeNode[];
  const visibleFields = shownFields(fields)
    .filter((field) => field.kind !== OBJECT_KIND)
    .slice(0, 6);
  const cellContext = buildCellContext(rows.data?.refs, undefined);

  const openBrand =
    (app.data as { config?: { brandColor?: string | null } }).config?.brandColor ?? null;
  return (
    <div className={`mx-auto max-w-4xl px-4 py-8 font-sans ${openBrand ? "app-brand" : ""}`}>
      {(app.data as { customCss?: string | null }).customCss && (
        <style>{(app.data as { customCss?: string }).customCss}</style>
      )}
      {openBrand && <style>{appColorsCss(openBrand)}</style>}
      {openBrand && <div className="mb-3 h-1 rounded" style={{ backgroundColor: openBrand }} />}
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h1
          className="text-2xl font-bold"
          style={(() => {
            const brand = (app.data as { config?: { brandColor?: string | null } }).config
              ?.brandColor;
            return brand ? { color: brand } : undefined;
          })()}
        >
          {app.data.icon && <span className="mr-1">{String(app.data.icon)}</span>}
          {app.data.name}
        </h1>
        {session.data ? (
          <span className="text-sm">
            {joinNote ?? (
              <button
                className="text-blue-600 hover:underline"
                type="button"
                onClick={() => join.mutate()}
              >
                {t("openApp.requestJoin")}
              </button>
            )}
          </span>
        ) : (
          <a className="text-sm text-blue-600 hover:underline" href={SIGN_IN_HREF}>
            {t("openApp.signInToRequest")}
          </a>
        )}
      </div>

      {(() => {
        const config = (
          app.data as {
            config?: { welcomeMessage?: string | null; description?: string | null };
          }
        ).config;
        const message = config?.welcomeMessage || config?.description;
        return message ? (
          <p className="mb-4 whitespace-pre-line text-gray-600 dark:text-gray-300">{message}</p>
        ) : null;
      })()}

      {contentLangs.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-1 text-sm">
          <span
            className="mr-1 text-gray-500 dark:text-gray-400"
            title={t("openApp.contentLanguage")}
          >
            🌐
          </span>
          <button
            className={`rounded px-2 py-0.5 ${contentLang === null ? "bg-gray-800 text-white" : "text-gray-500 hover:underline"}`}
            type="button"
            onClick={() => pickLang("")}
          >
            {t("openApp.langDefault")}
          </button>
          {contentLangs.map((lang) => (
            <button
              key={lang}
              className={`rounded px-2 py-0.5 ${contentLang === lang ? "bg-gray-800 text-white" : "text-gray-500 hover:underline"}`}
              type="button"
              onClick={() => pickLang(lang)}
            >
              {(LOCALES as Record<string, string>)[lang] ?? lang}
            </button>
          ))}
        </div>
      )}

      <div className="mb-4 flex flex-wrap gap-2">
        {app.data.tables.map((candidate) => (
          <button
            key={candidate.id}
            type="button"
            className={`rounded-lg px-3 py-1.5 text-sm ${
              table?.id === candidate.id ? "bg-gray-800 text-white" : "border hover:bg-gray-50"
            }`}
            onClick={() => setTableId(candidate.id)}
          >
            {candidate.name}
          </button>
        ))}
      </div>

      {app.data.openSubmit && table && (
        <div className="mb-4">
          {submitting ? (
            <NewEntryForm
              fields={fields}
              pending={submit.isPending}
              error={submit.error}
              onSave={(data) => submit.mutate(data)}
              onCancel={() => setSubmitting(false)}
            />
          ) : (
            <button
              className="rounded-lg bg-blue-600 px-4 py-1.5 text-sm text-white"
              type="button"
              onClick={() => setSubmitting(true)}
            >
              {t("openApp.submitEntry")}
            </button>
          )}
          {submit.isSuccess && !submitting && (
            <span className="ml-3 text-sm text-green-700">{t("openApp.entryRecorded")}</span>
          )}
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
              {visibleFields.map((field) => (
                <th key={field.id} className="px-3 py-2">
                  {field.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {(rows.data?.entries ?? []).map((entry) => (
              <tr key={entry.id}>
                {visibleFields.map((field) => {
                  const Cell = clientRegistry.getFieldType(field.kind)?.Cell;
                  return (
                    <td key={field.id} className="px-3 py-2">
                      {Cell ? (
                        <Cell
                          value={entry.data[field.id]}
                          config={field.config}
                          context={cellContext}
                        />
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            ))}
            {rows.data?.entries.length === 0 && (
              <tr>
                <td
                  className="px-3 py-3 text-gray-500 dark:text-gray-400"
                  colSpan={visibleFields.length || 1}
                >
                  {t("openApp.noRecords")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
        {t("openApp.footer")}{" "}
        <Link
          className="hover:underline"
          to="/open/$workspaceId/$appId/legal"
          params={{ workspaceId, appId }}
        >
          {t("openApp.termsLink")}
        </Link>
      </p>
    </div>
  );
}
