import { localZone } from "@simitless/plugin-sdk";
import { shownFields } from "../shownFields";
import { defaultsOf } from "../fieldText";
import AppTheme, { brandOf } from "../components/AppTheme";
import FieldFrame from "../components/FieldFrame";
import { FORM_GRID } from "../fieldLayout";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ApiError, api, type Entry, type TypeNode } from "../api";
import { authClient, useSession } from "../auth-client";
import { buildInputContext } from "../fieldContext";
import { LOCALES, useT } from "../i18n";
import { clientRegistry } from "../plugins";
import {
  type CardMode,
  type Claim,
  invitedAddress,
  openingMode,
  portalView,
  shouldClaim,
} from "../portalAccess";
import HandoverDoor, { useHostKind } from "../components/HandoverDoor";
import PublicNotice from "../components/PublicNotice";
import PublishedPageBody from "../components/PublishedPageBody";
import { clearServiceWorkerCaches } from "../registerServiceWorker";

/**
 * M60 — the pages the maker put in this portal.
 *
 * A knowledge base rather than a notebook: the reader is shown a chosen few
 * pages in a chosen order, not the run of the tree, so there is no hierarchy
 * here and no search. Prose only — an embedded view inside one draws live data
 * only if that view is published in its own right, which is the same rule the
 * public page reader follows and the reason both go through the same body.
 *
 * Rendered above the verification notice, deliberately: verification guards
 * records, and the page that explains what to do about an unverified account is
 * exactly the page an unverified reader needs.
 */
function PortalPages({ workspaceId, appId }: { workspaceId: string; appId: string }) {
  const t = useT();
  const pages = useQuery({
    queryKey: ["portal", workspaceId, appId, "pages"],
    queryFn: () => api.portalPages(workspaceId, appId),
  });
  const [openId, setOpenId] = useState<string | null>(null);
  const page = useQuery({
    queryKey: ["portal", workspaceId, appId, "page", openId],
    queryFn: () => api.portalPage(workspaceId, appId, openId as string),
    enabled: openId !== null,
  });

  const listed = pages.data ?? [];
  if (listed.length === 0) return null;

  if (openId !== null) {
    return (
      <section className="mb-8" data-testid="portal-page">
        <button
          type="button"
          className="mb-4 text-sm text-blue-600 hover:underline"
          onClick={() => setOpenId(null)}
        >
          {t("portal.allPages")}
        </button>
        {page.isLoading && (
          <p className="text-gray-500 dark:text-gray-400">{t("portal.loading")}</p>
        )}
        {page.data && (
          <>
            <h2 className="mb-4 font-bold text-xl">{page.data.title}</h2>
            <PublishedPageBody body={page.data.body} embeds={page.data.embeds} />
          </>
        )}
      </section>
    );
  }

  return (
    <section className="mb-8" data-testid="portal-pages">
      <h2 className="mb-2 font-semibold text-gray-500 dark:text-gray-400 text-xs uppercase tracking-wide">
        {t("portal.pages")}
      </h2>
      <ul className="flex flex-col gap-0.5">
        {listed.map((one) => (
          <li key={one.id}>
            <button
              type="button"
              className="block w-full rounded-lg px-2 py-1 text-left text-blue-600 text-sm hover:bg-gray-50 hover:underline dark:hover:bg-gray-800"
              onClick={() => setOpenId(one.id)}
            >
              📄 {one.title}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Sign-up / log-in card for external portal users. */
function PortalAuth({
  workspaceId,
  appId,
  appName,
  canSignUp,
}: {
  workspaceId: string;
  appId: string;
  /** The app this door belongs to — an unlabelled card is the bug this fixes. */
  appName: string;
  canSignUp: boolean;
}) {
  // Log in first when sign-up is refused here: the tab that cannot work must
  // not be the one the visitor lands on.
  const t = useT();
  const host = useHostKind();
  const elsewhere = host === "custom";
  // B147 — read once: who this visit is for, if it came from an invitation.
  const [invitedAs] = useState(() => invitedAddress(window.location.hash));
  // Null until somebody chooses; until then the card opens on what suits
  // whoever arrived (`openingMode`), which is not known before the portal's
  // description has been read.
  const [picked, setMode] = useState<CardMode | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState(invitedAs ?? "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  /** Set after an out-of-band sign-up: no session yet, check your inbox. */
  const [checkInbox, setCheckInbox] = useState(false);
  // Passwordless is offered only when the deployment can actually send email.
  const signupMode = useQuery({
    queryKey: ["portal", workspaceId, appId, "meta"],
    queryFn: () => api.portalMeta(workspaceId, appId),
  });
  const chosen =
    picked ??
    openingMode({
      invited: invitedAs !== null,
      canMail: signupMode.data?.magicLink ?? false,
      canSignUp,
    });
  /**
   * B135 — on a custom domain there is one way to use this card, the emailed
   * link, whatever was chosen: no password is asked for on a hostname its
   * tenant controls, and the server takes none there
   * (`apps/server/src/auth/passwordHost.ts`). A new customer gets in the
   * same way — the link's route makes the account where the app accepts
   * sign-ups — so nothing is lost with the "create account" tab but the
   * password.
   */
  const mode = elsewhere ? "magic" : chosen;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      if (mode === "magic") {
        // Always the same neutral answer — the inbox knows the rest.
        await api.portalMagicLink(workspaceId, appId, { email, name: name || undefined });
        setCheckInbox(true);
        setPending(false);
        return;
      }
      if (mode === "signup") {
        const result = await api.portalSignup(workspaceId, appId, { name, email, password });
        if (result.pending) {
          // Out-of-band flow: nothing was logged in. The same message shows
          // whether or not the address already had an account — that identical
          // outcome is what stops sign-up leaking which emails are registered.
          setCheckInbox(true);
          setPending(false);
          return;
        }
      } else {
        const result = await authClient.signIn.email({ email, password });
        if (result.error) throw new Error(result.error.message ?? "sign-in failed");
      }
      // The session cookie is now set; reload so the portal loads as this user.
      window.location.reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
      setPending(false);
    }
  };

  // Not known yet whether this is a custom domain: draw nothing, so that a
  // password field is never on screen, even for a moment, where there must
  // not be one (`useHostKind`).
  if (host === undefined) {
    return <p className="p-8 text-gray-500 dark:text-gray-400">{t("portal.loading")}</p>;
  }
  const canMail = signupMode.data?.magicLink ?? false;

  if (checkInbox) {
    return (
      <div className="mx-auto mt-16 max-w-sm rounded-lg border p-6 text-center">
        <div className="mb-2 text-3xl">📬</div>
        <h2 className="mb-2 text-lg font-medium">{t("portal.checkInbox")}</h2>
        <p className="text-sm text-gray-600 dark:text-gray-300">
          {t("portal.checkInboxBody", { email })}
        </p>
        <button
          type="button"
          className="mt-4 text-sm text-blue-600 hover:underline"
          onClick={() => {
            setCheckInbox(false);
            setMode("login");
          }}
        >
          {t("portal.backToLogin")}
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto mt-16 max-w-sm rounded-lg border p-6">
      {/* Whose door this is. The platform's own sign-in card has said so from
        the start; this one did not, so an end user arriving from their
        supplier's email met a "Create account" box for nothing in
        particular. */}
      <h1 className="mb-1 text-xl font-bold" data-testid="portal-app-name">
        {appName}
      </h1>
      <p className="mb-4 text-sm text-gray-500" data-testid="portal-card-intro">
        {invitedAs
          ? t("portal.invitedAs", { email: invitedAs })
          : canSignUp
            ? t("portal.signInOrCreate")
            : t("portal.signInOnly")}
      </p>
      {/* B135 — nothing to choose between on a custom domain: see `mode`. */}
      {!elsewhere && (
        <div className="mb-4 flex gap-4 text-sm font-medium" data-testid="portal-tabs">
          {/* Offered only where it can work: sign-up is per-app, and the server
            refuses it outright for an app that has not enabled it. */}
          {canSignUp && (
            <button
              type="button"
              className={mode === "signup" ? "text-blue-600" : "text-gray-500 dark:text-gray-400"}
              onClick={() => setMode("signup")}
            >
              {t("portal.createAccount")}
            </button>
          )}
          <button
            type="button"
            className={mode === "login" ? "text-blue-600" : "text-gray-500 dark:text-gray-400"}
            onClick={() => setMode("login")}
          >
            {t("portal.logIn")}
          </button>
        </div>
      )}
      {/* On a custom domain the form is the emailed link, so where the
          deployment cannot send mail there is no form, and the door below
          is the way in. */}
      {(!elsewhere || canMail) && (
        <form className="flex flex-col gap-2" onSubmit={submit}>
          {(mode === "signup" || mode === "magic") && (
            <input
              className="rounded-lg border px-3 py-1.5 text-sm"
              placeholder={t("portal.yourName")}
              value={name}
              onChange={(event) => setName(event.target.value)}
              required={mode === "signup"}
            />
          )}
          <input
            className="rounded-lg border px-3 py-1.5 text-sm"
            type="email"
            placeholder={t("portal.email")}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
          {mode !== "magic" && (
            <input
              className="rounded-lg border px-3 py-1.5 text-sm"
              type="password"
              placeholder={t("portal.password")}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          )}
          <button
            className="mt-1 rounded-lg bg-blue-600 px-3 py-1.5 text-sm text-white disabled:opacity-50"
            type="submit"
            disabled={pending}
          >
            {mode === "signup"
              ? t("portal.createAccount")
              : mode === "magic"
                ? t("portal.emailMeALink")
                : t("portal.logIn")}
          </button>
          {signupMode.data?.magicLink && mode !== "magic" && (
            <button
              type="button"
              className="text-left text-xs text-blue-600 hover:underline"
              onClick={() => setMode("magic")}
            >
              {t("portal.noPassword")}
            </button>
          )}
          {mode === "magic" && !elsewhere && (
            <button
              type="button"
              className="text-left text-xs text-gray-500 hover:underline"
              onClick={() => setMode("login")}
            >
              {t("portal.usePassword")}
            </button>
          )}
          {error && <p className="text-sm text-red-600">{error}</p>}
        </form>
      )}
      {/* B134 — a provider's redirect lands on the platform (P-S9), so on a
          custom domain these buttons cannot finish. There the door below
          leads to them, and to every other way in. */}
      {!elsewhere && <SocialButtons providers={signupMode.data?.social ?? []} onError={setError} />}
      <HandoverDoor only={elsewhere && !canMail} />
    </div>
  );
}

/**
 * B28 (M48 P3) — OAuth sign-in for portal end-users.
 *
 * One row of buttons under the form rather than a separate mode, because it is
 * not a third way to *do* the form: it replaces the form. Drawn only for
 * providers this deployment configured (see `config.ts` for why that is
 * deployment-wide), so a portal never offers a door the server cannot open.
 *
 * The redirect comes back to this same portal page, which is what makes the
 * rest work with no new code: the page already claims a portal grant for a
 * signed-in visitor who has none, which is the flow the magic link introduced.
 * A social sign-in is one more way to arrive holding a session, and arriving is
 * all it has to do.
 */
function SocialButtons({
  providers,
  onError,
}: {
  providers: string[];
  onError: (message: string) => void;
}) {
  if (providers.length === 0) return null;
  const label: Record<string, string> = { google: "Google", github: "GitHub" };
  return (
    <div className="mt-4 border-t pt-4" data-testid="portal-social">
      <p className="mb-2 text-center text-gray-500 dark:text-gray-400 text-xs">or continue with</p>
      <div className="flex justify-center gap-2">
        {providers.map((provider) => (
          <button
            key={provider}
            type="button"
            className="rounded-lg border px-3 py-1.5 text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
            onClick={() => {
              void authClient.signIn
                .social({ provider, callbackURL: window.location.href })
                .catch((caught: unknown) =>
                  onError(caught instanceof Error ? caught.message : String(caught)),
                );
            }}
          >
            {label[provider] ?? provider}
          </button>
        ))}
      </div>
    </div>
  );
}

/** A portal table: the user's own records + an add form. */
function PortalTable({
  workspaceId,
  appId,
  table,
}: {
  workspaceId: string;
  appId: string;
  table: {
    id: string;
    name: string;
    access: "own" | "filter" | "all";
    submit: boolean;
    fields: TypeNode[];
  };
}) {
  const t = useT();
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<Record<string, unknown>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<Record<string, unknown>>({});
  const context = buildInputContext(workspaceId, appId, table.id);
  // B108 — what a customer sees and fills in: not the helper fields. The
  // defaults below are still worked out over every field, so a helper with
  // one gets its value whether or not anybody saw it.
  const shown = shownFields(table.fields);

  const entries = useQuery({
    queryKey: ["portal", workspaceId, appId, "entries", table.id],
    queryFn: () => api.portalEntries(workspaceId, appId, table.id),
  });
  const invalidate = () =>
    queryClient.invalidateQueries({
      queryKey: ["portal", workspaceId, appId, "entries", table.id],
    });
  const create = useMutation({
    mutationFn: () => api.portalCreateEntry(workspaceId, appId, { typeId: table.id, data: draft }),
    onSuccess: () => {
      setAdding(false);
      setDraft({});
      void invalidate();
    },
  });
  const update = useMutation({
    mutationFn: () =>
      api.portalUpdateEntry(workspaceId, appId, table.id, editingId as string, editDraft),
    onSuccess: () => {
      setEditingId(null);
      void invalidate();
    },
  });

  const fieldInputs = (
    values: Record<string, unknown>,
    setValues: (updater: (previous: Record<string, unknown>) => Record<string, unknown>) => void,
  ) =>
    shown.map((field) => {
      const Input = clientRegistry.getFieldType(field.kind)?.Input;
      // The same frame as the app's own form (`FieldFrame`): the maker's
      // description, unit, help, width and sections. This form drew its
      // fields itself and so had none of them — for the one audience a maker
      // most wants to guide, the customer filling something in for the first
      // time.
      return (
        <FieldFrame key={field.id} field={field}>
          {Input ? (
            <Input
              value={values[field.id]}
              config={field.config}
              context={context}
              onChange={(value) =>
                setValues((previous) => {
                  const next = { ...previous };
                  if (value === null || value === undefined) delete next[field.id];
                  else next[field.id] = value;
                  return next;
                })
              }
            />
          ) : (
            <span className="text-gray-500 dark:text-gray-400">{field.kind}</span>
          )}
        </FieldFrame>
      );
    });

  return (
    <section className="mb-8">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-lg font-semibold">{table.name}</h2>
        {table.submit && (
          <button
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm text-white"
            type="button"
            onClick={() => {
              // Opens showing each field's default, read off the clock now
              // (fieldText.ts) — what the server would fill in anyway, where
              // the customer can see it and change it.
              if (!adding) {
                setDraft(
                  defaultsOf(table.fields, { now: new Date(), zone: localZone(), userId: null }),
                );
              }
              setAdding(!adding);
            }}
          >
            {adding ? "Cancel" : "Add"}
          </button>
        )}
      </div>

      {adding && (
        <div className={`mb-3 rounded-lg border bg-blue-50/40 p-3 ${FORM_GRID}`}>
          {fieldInputs(draft, setDraft)}
          <div className="sm:col-span-6">
            <button
              className="rounded-lg bg-green-600 px-3 py-1.5 text-sm text-white disabled:opacity-50"
              type="button"
              disabled={create.isPending}
              onClick={() => create.mutate()}
            >
              {t("portal.submit")}
            </button>
            {create.isError && (
              <span className="ml-2 text-sm text-red-600">{create.error.message}</span>
            )}
          </div>
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left">
            <tr>
              {shown.map((field) => (
                <th key={field.id} className="px-3 py-2 font-medium">
                  {field.name}
                </th>
              ))}
              <th className="w-24 px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {(entries.data ?? []).map((entry: Entry) =>
              editingId === entry.id ? (
                <tr key={entry.id} className="bg-blue-50/40 align-top">
                  {shown.map((field) => {
                    const Input = clientRegistry.getFieldType(field.kind)?.Input;
                    return (
                      <td key={field.id} className="px-3 py-2">
                        {Input ? (
                          <Input
                            value={editDraft[field.id]}
                            config={field.config}
                            context={context}
                            onChange={(value) =>
                              setEditDraft((previous) => {
                                const next = { ...previous };
                                if (value === null || value === undefined) delete next[field.id];
                                else next[field.id] = value;
                                return next;
                              })
                            }
                          />
                        ) : null}
                      </td>
                    );
                  })}
                  <td className="whitespace-nowrap px-3 py-2">
                    <button
                      className="mr-2 rounded bg-green-600 px-2 py-1 text-xs text-white disabled:opacity-50"
                      type="button"
                      disabled={update.isPending}
                      onClick={() => update.mutate()}
                    >
                      {t("portal.save")}
                    </button>
                    <button
                      className="text-xs text-gray-500 hover:underline"
                      type="button"
                      onClick={() => setEditingId(null)}
                    >
                      {t("portal.cancel")}
                    </button>
                    {update.isError && (
                      <p className="mt-1 text-xs text-red-600">{update.error.message}</p>
                    )}
                  </td>
                </tr>
              ) : (
                <tr key={entry.id}>
                  {shown.map((field) => {
                    const Cell = clientRegistry.getFieldType(field.kind)?.Cell;
                    return (
                      <td key={field.id} className="px-3 py-2">
                        {Cell ? <Cell value={entry.data[field.id]} config={field.config} /> : null}
                      </td>
                    );
                  })}
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    {table.submit && table.access === "own" && (
                      <button
                        className="text-xs text-blue-600 hover:underline"
                        type="button"
                        onClick={() => {
                          setEditDraft(entry.data);
                          setEditingId(entry.id);
                        }}
                      >
                        {t("portal.edit")}
                      </button>
                    )}
                  </td>
                </tr>
              ),
            )}
            {(entries.data ?? []).length === 0 && (
              <tr>
                <td
                  className="px-3 py-4 text-gray-500 dark:text-gray-400"
                  colSpan={shown.length + 1}
                >
                  {table.access === "own" ? t("portal.emptyOwn") : t("portal.emptyAll")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Public external-user portal for one app (M48). */
/**
 * M48 — who else is in my organisation, for an org admin.
 *
 * Renders nothing for a plain member or somebody in no organisation: the
 * endpoint refuses both, and a heading over an error is worse than silence.
 * It is the role's reason to exist — once an organisation shares records,
 * somebody has to be able to see who that includes.
 */
function PortalOrgPeople({ workspaceId, appId }: { workspaceId: string; appId: string }) {
  const t = useT();
  const org = useQuery({
    queryKey: ["portal", workspaceId, appId, "org"],
    queryFn: () => api.portalOrgMembers(workspaceId, appId),
    retry: false,
  });
  if (!org.data) return null;
  return (
    <section className="mb-6 rounded-lg border p-3 text-sm" data-testid="portal-org">
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
        {t("portal.orgPeople", { org: org.data.org.name })}
      </h2>
      <ul className="divide-y">
        {org.data.members.map((member) => (
          <li key={member.userId} className="flex items-center justify-between gap-2 py-1">
            <span>
              {member.name || member.email}
              <span className="ml-2 text-gray-500 dark:text-gray-400">{member.email}</span>
            </span>
            {member.role === "admin" && (
              <span className="rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-600">
                {t("portal.orgAdmin")}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function PortalPage() {
  const { workspaceId, appId } = useParams({ from: "/portal/$workspaceId/$appId" });
  const t = useT();
  const session = useSession();
  const queryClient = useQueryClient();

  const me = useQuery({
    queryKey: ["portal", workspaceId, appId, "me"],
    queryFn: () => api.portalMe(workspaceId, appId),
    enabled: Boolean(session.data),
    retry: false,
  });

  // Public, and fetched before any session: it is what the sign-in card needs
  // to name the app it belongs to and to offer only the doors this app opens.
  const meta = useQuery({
    queryKey: ["portal", workspaceId, appId, "meta"],
    queryFn: () => api.portalMeta(workspaceId, appId),
    retry: false,
  });

  // M58 P2 — the server re-reads the stored preference on every entries
  // fetch, so a click needs nothing more than storing it and invalidating
  // everything under this portal (the tables re-fetch in the new language).
  const setLang = useMutation({
    mutationFn: (lang: string | null) => api.setPortalLang(workspaceId, appId, lang),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["portal", workspaceId, appId] }),
  });

  /**
   * B138 — what to draw is decided in one place, from what is known
   * (`portalAccess.ts`): signed out, access still being worked out, no
   * access, and "could not find out" are four different answers, and only
   * the first is the sign-in card.
   */
  const [claim, setClaim] = useState<Claim>("idle");
  const signedIn = Boolean(session.data);
  const accessRefusedWith = me.isError
    ? me.error instanceof ApiError
      ? me.error.status
      : 0
    : null;
  const facts = {
    sessionPending: session.isPending,
    signedIn,
    metaLoading: meta.isLoading,
    portalExists: meta.data?.portal,
    accessLoaded: Boolean(me.data) && !me.isError,
    accessRefusedWith,
    claim,
  };

  // An emailed link, the door through the platform, a social sign-in: each
  // lands here holding a session and no access yet. Ask for it once — it is
  // given where the app accepts sign-ups — and read the access again before
  // saying how that went, so that nothing is drawn in between.
  const wantsClaim = shouldClaim(facts);
  useEffect(() => {
    if (!wantsClaim) return;
    setClaim("asking");
    api
      .portalClaim(workspaceId, appId)
      .then(() => queryClient.invalidateQueries({ queryKey: ["portal", workspaceId, appId, "me"] }))
      .then(
        () => setClaim("granted"),
        () => setClaim("refused"),
      );
  }, [wantsClaim, workspaceId, appId, queryClient]);

  const view = portalView(facts);
  if (view === "loading")
    return <p className="p-8 text-gray-500 dark:text-gray-400">{t("portal.loading")}</p>;
  if (view === "unavailable") return <PublicNotice>{t("portal.unavailable")}</PublicNotice>;
  if (view === "sign-in") {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 font-sans">
        <AppTheme look={meta.data?.look} />
        <PortalAuth
          workspaceId={workspaceId}
          appId={appId}
          appName={meta.data?.name ?? ""}
          canSignUp={meta.data?.signup ?? false}
        />
      </div>
    );
  }
  if (view === "failed") {
    return (
      <div className="mx-auto mt-16 max-w-sm px-4 text-center" data-testid="portal-failed">
        <p className="mb-4 text-sm text-gray-600 dark:text-gray-300">{t("portal.loadFailed")}</p>
        <button
          className="rounded-lg border px-3 py-1.5 text-sm"
          type="button"
          onClick={() => void me.refetch()}
        >
          {t("portal.retry")}
        </button>
      </div>
    );
  }
  if (view === "no-access") {
    // Which account, and that this portal has not let it in — and the one
    // thing to do about it from here. Not a form: they are signed in.
    return (
      <div
        className="mx-auto mt-16 max-w-sm rounded-lg border p-6 font-sans"
        data-testid="portal-no-access"
      >
        <AppTheme look={meta.data?.look} />
        <h1 className="mb-2 text-xl font-bold">
          {t("portal.noAccessTitle", { app: meta.data?.name ?? "" })}
        </h1>
        <p className="mb-2 text-sm text-gray-600 dark:text-gray-300">
          {t("portal.noAccessBody", { email: session.data?.user.email ?? "" })}
        </p>
        <p className="mb-5 text-sm text-gray-500 dark:text-gray-400">{t("portal.noAccessHint")}</p>
        {/* B147 — said to anybody whose address is unconfirmed, invited or
            not: an invitation is given to a proved address only, and saying
            so only to the invited would tell whoever signed up with
            somebody's address that it is on the list. */}
        {session.data?.user.emailVerified === false && (
          <p
            className="mb-5 text-sm text-gray-500 dark:text-gray-400"
            data-testid="portal-unconfirmed"
          >
            {t("portal.noAccessUnconfirmed")}
          </p>
        )}
        <button
          className="w-full rounded-lg border px-3 py-1.5 text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
          type="button"
          onClick={() =>
            void authClient
              .signOut()
              .then(() => clearServiceWorkerCaches())
              .then(() => window.location.reload())
          }
        >
          {t("portal.useAnotherAccount")}
        </button>
      </div>
    );
  }
  if (!me.data)
    return <p className="p-8 text-gray-500 dark:text-gray-400">{t("portal.loading")}</p>;

  const brand = brandOf(me.data.appConfig);
  return (
    <div className={`mx-auto max-w-4xl px-4 py-8 font-sans ${brand.className}`}>
      <AppTheme look={me.data.appConfig} />
      {brand.css && <style>{brand.css}</style>}
      {brand.color && <div className="mb-3 h-1 rounded" style={{ backgroundColor: brand.color }} />}
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold" style={brand.title}>
          {me.data.appName}
        </h1>
        <button
          className="text-sm text-blue-600 hover:underline"
          type="button"
          onClick={() =>
            void authClient
              .signOut()
              .then(() => clearServiceWorkerCaches())
              .then(() => window.location.reload())
          }
        >
          {t("portal.logOut")}
        </button>
      </div>
      {me.data.appConfig?.welcomeMessage && (
        <p className="mb-6 whitespace-pre-line text-gray-600">{me.data.appConfig.welcomeMessage}</p>
      )}
      {/* M58 P2 — the same pill row the open page offers, with one difference
          that is the point: a choice here is STORED on my grant, so the
          portal opens in my language next visit, on any device, with no
          ?lang= carried around. The server re-reads the preference on every
          entries fetch — invalidating the queries is all a click needs. */}
      {me.data.contentLangs.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-1 text-sm">
          <span
            className="mr-1 text-gray-500 dark:text-gray-400"
            title={t("openApp.contentLanguage")}
          >
            🌐
          </span>
          <button
            className={`rounded px-2 py-0.5 ${me.data.lang === null ? "bg-gray-800 text-white" : "text-gray-500 hover:underline"}`}
            type="button"
            onClick={() => setLang.mutate(null)}
          >
            {t("openApp.langDefault")}
          </button>
          {me.data.contentLangs.map((lang) => (
            <button
              key={lang}
              className={`rounded px-2 py-0.5 ${me.data.lang === lang ? "bg-gray-800 text-white" : "text-gray-500 hover:underline"}`}
              type="button"
              onClick={() => setLang.mutate(lang)}
            >
              {(LOCALES as Record<string, string>)[lang] ?? lang}
            </button>
          ))}
        </div>
      )}
      <PortalOrgPeople workspaceId={workspaceId} appId={appId} />
      <PortalPages workspaceId={workspaceId} appId={appId} />
      {!me.data.verified ? (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800">
          <p className="font-medium">{t("portal.verifyTitle")}</p>
          <p className="mt-1">{t("portal.verifyBody")}</p>
        </div>
      ) : me.data.tables.length === 0 ? (
        <p className="text-gray-500 dark:text-gray-400">{t("portal.noTables")}</p>
      ) : (
        me.data.tables.map((table) => (
          <PortalTable key={table.id} workspaceId={workspaceId} appId={appId} table={table} />
        ))
      )}
      {/* M48 — the two rights that are mine to exercise without asking:
        a copy of what this app holds about me, and an end to the
        relationship. Last on the page and quiet about it: it is a
        settings-shaped thing, not a call to action. */}
      <section className="mt-8 border-t pt-4 text-sm text-gray-500">
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          {t("portal.yourData")}
        </h2>
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            className="text-blue-600 hover:underline"
            data-testid="portal-export"
            onClick={() => {
              void api.portalExport(workspaceId, appId).then((data) => {
                // Built and revoked here rather than linking straight at the
                // endpoint: the download has to carry the session cookie and
                // land as a named file, and an <a href> to the API would open
                // JSON in a tab instead.
                const url = URL.createObjectURL(
                  new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
                );
                const link = document.createElement("a");
                link.href = url;
                link.download = `${me.data?.appName || "portal"}-my-data.json`;
                link.click();
                URL.revokeObjectURL(url);
              });
            }}
          >
            {t("portal.download")}
          </button>
          <button
            type="button"
            className="text-red-600 hover:underline"
            data-testid="portal-erase"
            onClick={() => {
              if (!window.confirm(t("portal.eraseConfirm"))) return;
              void api.erasePortalMe(workspaceId, appId).then(() => {
                // The grant is gone, so every portal query would now 403 —
                // reload into the signed-in-without-access state, which is
                // the auth card. Nothing is left to invalidate.
                window.location.reload();
              });
            }}
          >
            {t("portal.eraseMe")}
          </button>
        </div>
      </section>
    </div>
  );
}
