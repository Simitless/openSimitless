import { formatDate } from "@simitless/plugin-sdk/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { api, type UserProfile } from "../api";
import {
  changePassword,
  deleteUser,
  listSessions,
  revokeOtherSessions,
  revokeSession,
  sendVerificationEmail,
  signUp,
  passkeyApi,
  twoFactorApi,
  updateUser,
  useSession,
} from "../auth-client";
import { Avatar } from "../components/Avatar";
import { useStepUpGate } from "../components/StepUpGate";
import {
  type DisplayPrefs,
  type DisplayPrefsUpdate,
  dateFormatOf,
  withPref,
} from "../displayPrefs";
import { useT } from "../i18n";
import { imageToAvatarDataUri } from "../imageTools";
import BuildStamp from "../components/BuildStamp";
import { deviceLabel } from "../userAgent";

interface ApiToken {
  id: string;
  name: string;
  workspaceId?: string | null;
  readOnly?: boolean;
  createdAt: string;
  lastUsedAt: string | null;
  token?: string;
}

/** Personal API tokens (M33, scopes M38): machine access for agents/MCP. */
function ApiTokensSection() {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [scopeWorkspaceId, setScopeWorkspaceId] = useState("");
  const [readOnly, setReadOnly] = useState(false);
  const [freshToken, setFreshToken] = useState<string | null>(null);
  const workspaces = useQuery({ queryKey: ["workspaces"], queryFn: api.workspaces });
  const tokens = useQuery({
    queryKey: ["me", "tokens"],
    queryFn: async () => {
      const response = await fetch("/api/me/tokens");
      if (!response.ok) throw new Error(`${response.status}`);
      return (await response.json()) as ApiToken[];
    },
  });
  const create = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/me/tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim() || "token",
          workspaceId: scopeWorkspaceId || null,
          readOnly,
        }),
      });
      if (!response.ok)
        throw new Error(((await response.json()) as { error?: string }).error ?? "failed");
      return (await response.json()) as ApiToken;
    },
    onSuccess: (created) => {
      setName("");
      setScopeWorkspaceId("");
      setReadOnly(false);
      setFreshToken(created.token ?? null);
      void queryClient.invalidateQueries({ queryKey: ["me", "tokens"] });
    },
  });
  const revoke = useMutation({
    mutationFn: (tokenId: string) => fetch(`/api/me/tokens/${tokenId}`, { method: "DELETE" }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["me", "tokens"] }),
  });

  return (
    <section className="mt-6 rounded-lg border p-4">
      <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-gray-500">
        API tokens
      </h2>
      <p className="mb-3 text-sm text-gray-500">
        Full-access tokens for scripts, integrations and the Simitless MCP server. Send them as{" "}
        <code className="rounded bg-gray-100 px-1 text-gray-700 dark:bg-gray-800 dark:text-gray-200">
          Authorization: Bearer sim_…
        </code>
      </p>
      {freshToken && (
        <p className="mb-3 rounded-lg border border-green-300 bg-green-50 px-3 py-2 font-mono text-xs">
          {freshToken}
          <span className="ml-2 font-sans text-green-700">
            — copy it now, it will not be shown again
          </span>
        </p>
      )}
      <ul className="mb-3 divide-y text-sm">
        {(tokens.data ?? []).map((token) => (
          <li key={token.id} className="flex items-center justify-between py-2">
            <span>
              {token.name}
              {token.workspaceId && (
                <span className="ml-2 rounded bg-blue-50 px-1.5 py-0.5 text-xs text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                  {workspaces.data?.find((candidate) => candidate.id === token.workspaceId)?.name ??
                    "one workspace"}
                </span>
              )}
              {token.readOnly && (
                <span className="ml-1 rounded bg-amber-50 px-1.5 py-0.5 text-xs text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                  read-only
                </span>
              )}
              <span className="ml-2 text-xs text-gray-500 dark:text-gray-400">
                created {new Date(token.createdAt).toLocaleDateString()}
                {token.lastUsedAt
                  ? ` · last used ${new Date(token.lastUsedAt).toLocaleString()}`
                  : " · never used"}
              </span>
            </span>
            <button
              className="text-red-600 dark:text-red-400 hover:underline"
              type="button"
              onClick={() => revoke.mutate(token.id)}
            >
              Revoke
            </button>
          </li>
        ))}
        {tokens.data?.length === 0 && (
          <li className="py-2 text-gray-500 dark:text-gray-400">No tokens yet.</li>
        )}
      </ul>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          create.mutate();
        }}
      >
        <input
          className="rounded-lg border px-3 py-1.5 text-sm"
          placeholder="Token name (e.g. mcp-laptop)"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <select
          className="rounded-lg border px-2 py-1.5 text-sm"
          title="Workspace scope"
          value={scopeWorkspaceId}
          onChange={(event) => setScopeWorkspaceId(event.target.value)}
        >
          <option value="">All workspaces</option>
          {(workspaces.data ?? []).map((workspace) => (
            <option key={workspace.id} value={workspace.id}>
              Only {workspace.name}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-1.5 text-sm text-gray-600">
          <input
            type="checkbox"
            checked={readOnly}
            onChange={(event) => setReadOnly(event.target.checked)}
          />
          read-only
        </label>
        <button
          className="rounded-lg bg-gray-800 px-3 py-1.5 text-sm text-white disabled:opacity-50"
          disabled={create.isPending}
          type="submit"
        >
          Create token
        </button>
        {create.isError && <span className="text-sm text-red-600">{create.error.message}</span>}
      </form>
    </section>
  );
}

/** Active sessions with per-device revoke (B22, legacy "log out other clients"). */
function SessionsSection({ currentToken }: { currentToken?: string }) {
  const queryClient = useQueryClient();
  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ["me", "sessions"] });
  const sessions = useQuery({
    queryKey: ["me", "sessions"],
    queryFn: async () => {
      const result = await listSessions();
      if (result.error) throw new Error(result.error.message ?? "could not load sessions");
      return result.data ?? [];
    },
  });
  const revoke = useMutation({
    mutationFn: (token: string) => revokeSession({ token }),
    onSuccess: invalidate,
  });
  const revokeOthers = useMutation({
    mutationFn: () => revokeOtherSessions(),
    onSuccess: invalidate,
  });
  const rows = [...(sessions.data ?? [])].sort(
    (a, b) => Number(b.token === currentToken) - Number(a.token === currentToken),
  );
  return (
    <section className="mt-6 rounded-lg border p-4">
      <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-gray-500">
        Active sessions
      </h2>
      <p className="mb-3 text-sm text-gray-500">
        Everywhere your account is signed in. Revoke anything you don't recognise.
      </p>
      <ul className="mb-3 divide-y text-sm">
        {rows.map((session) => {
          const current = session.token === currentToken;
          return (
            <li key={session.id} className="flex items-center justify-between gap-2 py-2">
              <span>
                {deviceLabel(session.userAgent)}
                {current && (
                  <span className="ml-2 rounded-full bg-green-50 px-2 py-0.5 text-xs text-green-700">
                    this device
                  </span>
                )}
                <span className="ml-2 text-xs text-gray-500 dark:text-gray-400">
                  {session.ipAddress || "unknown IP"} · signed in{" "}
                  {new Date(session.createdAt).toLocaleString()}
                </span>
              </span>
              {!current && (
                <button
                  className="text-red-600 dark:text-red-400 hover:underline"
                  type="button"
                  disabled={revoke.isPending}
                  onClick={() => revoke.mutate(session.token)}
                >
                  Revoke
                </button>
              )}
            </li>
          );
        })}
        {sessions.data?.length === 0 && (
          <li className="py-2 text-gray-500 dark:text-gray-400">No sessions.</li>
        )}
      </ul>
      {(sessions.data?.length ?? 0) > 1 && (
        <button
          className="rounded-lg border px-3 py-1.5 text-sm disabled:opacity-50"
          type="button"
          disabled={revokeOthers.isPending}
          onClick={() => revokeOthers.mutate()}
        >
          Sign out all other sessions
        </button>
      )}
      {sessions.isError && (
        <p className="text-sm text-red-600">{(sessions.error as Error).message}</p>
      )}
    </section>
  );
}

/** Secondary emails with verification + promote-to-primary (B22, legacy multi-email). */
function SecondaryEmails() {
  const queryClient = useQueryClient();
  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ["me", "emails"] });
  const [newEmail, setNewEmail] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const emails = useQuery({ queryKey: ["me", "emails"], queryFn: api.meEmails });
  // Adding an address and promoting one decide where password resets go, so
  // the server wants a fresh proof first (P-S3); asking up front turns what
  // would be a 403 into the same prompt the export links use.
  const stepUp = useStepUpGate("identity");
  const add = useMutation({
    mutationFn: () => api.addMeEmail(newEmail.trim()),
    onSuccess: () => {
      setNewEmail("");
      setNotice("Added — check that inbox for the verification link.");
      invalidate();
    },
  });
  const remove = useMutation({ mutationFn: api.removeMeEmail, onSuccess: invalidate });
  const resend = useMutation({
    mutationFn: api.resendMeEmail,
    onSuccess: () => setNotice("Verification email sent again."),
  });
  const makePrimary = useMutation({
    mutationFn: api.makePrimaryEmail,
    // The primary lives in the session user — reload to refresh everything.
    onSuccess: () => window.location.reload(),
  });
  const error = add.error ?? remove.error ?? resend.error ?? makePrimary.error;
  return (
    <div className="mt-3 border-t pt-3">
      <ul className="divide-y text-sm">
        {(emails.data ?? []).map((row) => (
          <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span>
              {row.email}{" "}
              {row.verifiedAt ? (
                <span className="rounded-full bg-green-50 px-2 py-0.5 text-xs text-green-700">
                  verified
                </span>
              ) : (
                <>
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-700">
                    pending
                  </span>
                  <button
                    className="ml-2 text-blue-600 hover:underline"
                    type="button"
                    disabled={resend.isPending}
                    onClick={() => resend.mutate(row.id)}
                  >
                    resend
                  </button>
                </>
              )}
            </span>
            <span className="flex items-center gap-3">
              {row.verifiedAt && (
                <button
                  className="text-blue-600 hover:underline"
                  type="button"
                  disabled={makePrimary.isPending}
                  onClick={() => stepUp.ensure(() => makePrimary.mutate(row.id))}
                >
                  Make primary
                </button>
              )}
              <button
                className="text-red-600 dark:text-red-400 hover:underline"
                type="button"
                onClick={() => remove.mutate(row.id)}
              >
                Remove
              </button>
            </span>
          </li>
        ))}
      </ul>
      <form
        className="mt-2 flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setNotice(null);
          stepUp.ensure(() => add.mutate());
        }}
      >
        <input
          className="rounded-lg border px-3 py-1.5 text-sm"
          type="email"
          required
          placeholder="Add another email address"
          value={newEmail}
          onChange={(event) => setNewEmail(event.target.value)}
        />
        <button
          className="rounded-lg border px-3 py-1.5 text-sm disabled:opacity-50"
          disabled={add.isPending}
          type="submit"
        >
          Add email
        </button>
      </form>
      {notice && <p className="mt-2 text-sm text-gray-500">{notice}</p>}
      {error && <p className="mt-2 text-sm text-red-600">{(error as Error).message}</p>}
      {stepUp.dialog}
    </div>
  );
}

/** Guest → real account upgrade (M31): signing up links via the anonymous plugin. */
function ClaimAccountSection() {
  const t = useT();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // B160 — the guest banner's link lands here: brought into view, with the
  // cursor already in the first field, so "keep my work" is one click and
  // then typing rather than a hunt down the page.
  const emailInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (window.location.hash !== "#claim") return;
    emailInput.current?.scrollIntoView({ block: "center" });
    emailInput.current?.focus();
  }, []);
  return (
    <section id="claim" className="mb-6 rounded-lg border border-blue-200 bg-blue-50/40 p-4">
      <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-gray-500">
        {t("account.claimTitle")}
      </h2>
      <p className="mb-3 text-sm text-gray-600">{t("account.claimBody")}</p>
      <form
        className="flex max-w-sm flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setError(null);
          setPending(true);
          void signUp.email({ email, password, name: email.split("@")[0] ?? "" }).then((result) => {
            setPending(false);
            if (result.error) setError(result.error.message ?? "claim failed");
            else window.location.reload();
          });
        }}
      >
        <input
          ref={emailInput}
          className="rounded-lg border px-3 py-1.5 text-sm"
          type="email"
          required
          placeholder={t("auth.email")}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <input
          className="rounded-lg border px-3 py-1.5 text-sm"
          type="password"
          required
          minLength={8}
          placeholder={t("auth.password")}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <button
          className="self-start rounded-lg bg-blue-600 px-4 py-1.5 text-sm text-white disabled:opacity-50"
          disabled={pending}
          type="submit"
        >
          {t("account.claim")}
        </button>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </form>
    </section>
  );
}

/**
 * B34 — display & accessibility preferences.
 *
 * Every control defaults to "follow my device", which is not a cop-out: the
 * reader has usually already told their operating system what they need
 * (`prefers-contrast`, a larger browser font), and asking a second time is a
 * way to get a different answer from the same person. These exist for the
 * cases the device cannot express — a date order that is a habit rather than a
 * locale, or a contrast need on a machine that is not theirs.
 */
function DisplayPreferences() {
  const queryClient = useQueryClient();
  const prefs = useQuery({ queryKey: ["me", "prefs"], queryFn: api.mePrefs });
  const current: DisplayPrefs = prefs.data?.displayPrefs ?? {};
  const save = useMutation({
    mutationFn: (next: DisplayPrefsUpdate) => api.setMePrefs({ displayPrefs: next }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["me", "prefs"] }),
  });
  const set = <K extends keyof DisplayPrefs>(key: K, value: DisplayPrefs[K]) =>
    save.mutate(withPref(current, key, value));

  // A live sample rather than a rule stated in words: "31/12/2026" tells you
  // what you are choosing faster than "day, month, year" does, and it is
  // rendered by the same function the rest of the app uses, so it cannot drift
  // from what the setting actually does.
  const sample = new Date();
  const row = <K extends keyof DisplayPrefs>(
    key: K,
    testId: string,
    label: string,
    hint: string,
    options: [DisplayPrefs[K] & string, string][],
  ) => (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <label className="w-40 shrink-0 text-gray-600" htmlFor={testId}>
        {label}
      </label>
      <select
        className="rounded-lg border px-2 py-1 text-sm"
        id={testId}
        data-testid={testId}
        value={(current[key] as string | undefined) ?? "auto"}
        onChange={(event) => set(key, event.target.value as DisplayPrefs[K])}
      >
        <option value="auto">{options[0]?.[1]}</option>
        {options.slice(1).map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
      <span className="text-xs text-gray-500">{hint}</span>
    </div>
  );

  return (
    <section className="mb-6 rounded-lg border p-4">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
        Display &amp; accessibility
      </h2>
      <div className="flex flex-col gap-3">
        {row(
          "dateOrder",
          "pref-date-order",
          "Date order",
          formatDate(sample, dateFormatOf(current)),
          [
            ["auto", "follow my language"],
            ["dmy", "day / month / year"],
            ["mdy", "month / day / year"],
            ["ymd", "year / month / day"],
          ],
        )}
        {row(
          "dateMonth",
          "pref-date-month",
          "Month",
          "Some languages keep their own order whatever you pick above.",
          [
            ["auto", "follow my language"],
            ["numeric", "in digits"],
            ["written", "written out"],
          ],
        )}
        {row(
          "contrast",
          "pref-contrast",
          "Contrast",
          "“Follow my device” uses your system’s contrast setting.",
          [
            ["auto", "follow my device"],
            ["more", "higher contrast"],
          ],
        )}
        {row(
          "textSize",
          "pref-text-size",
          "Text size",
          "Adds to your browser’s own size rather than replacing it.",
          [
            ["auto", "normal"],
            ["large", "large"],
            ["larger", "larger"],
          ],
        )}
      </div>
      <p className="mt-3 text-xs text-gray-500">
        These follow your account, so they come with you to another computer. Light and dark stay
        per device — a bright office and a dark room are genuinely different places.
      </p>
    </section>
  );
}

/** Profile settings: display name, password change, email verification. */
/**
 * B32 — recent activity on this account.
 *
 * The log already existed and only platform admins could read it, which is
 * backwards for the person it is about. "Was that me?" is a question you ask
 * about your own account, and it belongs next to the session list: sessions
 * say who is signed in, this says what has been done.
 */
function ActivitySection() {
  const t = useT();
  const prefs = useQuery({ queryKey: ["me", "prefs"], queryFn: api.mePrefs });
  const dateFormat = dateFormatOf((prefs.data?.displayPrefs ?? {}) as DisplayPrefs);
  const activity = useQuery({ queryKey: ["me", "activity"], queryFn: () => api.myActivity() });
  const rows = activity.data ?? [];

  return (
    <section className="mt-8">
      <h2 className="mb-2 font-semibold text-sm uppercase tracking-wide">Recent activity</h2>
      <p className="mb-3 text-gray-500 text-sm">
        What has been done with this account, newest first.
      </p>
      {activity.isLoading && <p className="text-gray-500 dark:text-gray-400 text-sm">Loading…</p>}
      {activity.isError && <p className="text-red-600 text-sm">{activity.error.message}</p>}
      {activity.isSuccess && rows.length === 0 && (
        <p className="rounded-lg border border-dashed p-6 text-center text-gray-500 text-sm">
          Nothing recorded yet.
        </p>
      )}
      {rows.length > 0 && (
        <ul className="divide-y rounded-lg border text-sm" data-testid="activity-list">
          {rows.map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-baseline justify-between gap-2 px-3 py-2"
            >
              <span>
                <code className="text-xs">{row.kind}</code>
                {row.workspaceId && (
                  <span className="ml-2 text-gray-500">
                    {/* An action outlives its workspace; say so rather than
                        showing a blank where a name used to be. */}
                    in {row.workspaceName ?? "(deleted workspace)"}
                  </span>
                )}
                {/* B142 — done through a customer's own domain, where the
                    session is one that domain's owner could have collected.
                    Said on the row, since "was that me?" is what this list
                    is read to answer. */}
                {row.viaDomain && (
                  <span
                    className="ml-2 text-gray-500 dark:text-gray-400"
                    data-testid="activity-via"
                  >
                    {t("audit.via", { domain: row.viaDomain })}
                  </span>
                )}
              </span>
              <span className="text-gray-500 dark:text-gray-400 text-xs">
                {formatDate(new Date(row.at), dateFormat, { withTime: true })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * B55 — the second factor: enrol, arm, and the recovery codes.
 *
 * Three states, and the middle one is the point. Enrolling produces a secret
 * and a QR code but does **not** start challenging anyone: the account is only
 * armed once the person has typed a code the secret produced, which is the
 * proof that they can do it again tomorrow. Skipping that step is how somebody
 * scans a code into an app they then delete, and locks themselves out of their
 * own account.
 *
 * Both enabling and disabling ask for the password. Enabling is the odd one —
 * an intruder turning protection *on* would be a strange attack — but Better
 * Auth requires it for both, and it is the right shape anyway: the recovery
 * codes it hands back are a credential, and a credential should not fall out
 * of a session somebody left open in a café.
 */
function TwoFactorSection({ enabled }: { enabled: boolean }) {
  const t = useT();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [uri, setUri] = useState<string | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);

  async function start(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setPending(true);
    const result = await twoFactorApi.enable({ password });
    setPending(false);
    setPassword("");
    if (result.error) {
      setError(result.error.message ?? t("account.twoFactorFailed"));
      return;
    }
    // 1.7 answers with a tagged union, because a deployment can enrol a
    // second factor by emailed code instead. This one is configured for TOTP
    // and nothing else, so anything but `totp` means the server was
    // reconfigured underneath this screen — show nothing rather than guess.
    const enrolment = result.data?.method === "totp" ? result.data : null;
    setUri(enrolment?.totpURI ?? null);
    setCodes(enrolment?.backupCodes ?? null);
  }

  async function arm(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setPending(true);
    // `verifyTotp` is what flips `twoFactorEnabled`: until it succeeds the
    // enrolment is a row nobody is being challenged against.
    const result = await twoFactorApi.verifyTotp({ code });
    setPending(false);
    setCode("");
    if (result.error) {
      setError(result.error.message ?? t("account.twoFactorBadCode"));
      return;
    }
    setUri(null);
    setNotice(t("account.twoFactorOn"));
  }

  async function disable(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setPending(true);
    const result = await twoFactorApi.disable({ password });
    setPending(false);
    setPassword("");
    if (result.error) {
      setError(result.error.message ?? t("account.twoFactorFailed"));
      return;
    }
    setCodes(null);
    setNotice(t("account.twoFactorOff"));
  }

  return (
    <section className="mt-6 rounded-lg border p-4" data-testid="two-factor-section">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
        {t("account.twoFactor")}
      </h2>
      <p className="mb-3 max-w-lg text-sm text-gray-600">{t("account.twoFactorBody")}</p>

      {enabled ? (
        <form className="flex max-w-sm flex-col gap-2" onSubmit={disable}>
          <p className="text-sm font-medium text-green-700" data-testid="two-factor-status">
            {t("account.twoFactorEnabled")}
          </p>
          <input
            className="rounded-lg border px-3 py-1.5 text-sm"
            type="password"
            required
            placeholder={t("account.currentPassword")}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <button
            className="self-start rounded-lg border border-red-300 px-3 py-1.5 text-sm text-red-700 disabled:opacity-50"
            disabled={pending}
            type="submit"
            data-testid="two-factor-disable"
          >
            {t("account.twoFactorTurnOff")}
          </button>
        </form>
      ) : uri ? (
        <form className="flex max-w-sm flex-col gap-2" onSubmit={arm}>
          {/* The raw URI as well as the QR: a desktop password manager takes
              the text, and a phone camera takes the picture. */}
          <p className="text-sm text-gray-600">{t("account.twoFactorScan")}</p>
          <code
            className="block break-all rounded bg-gray-50 p-2 text-xs"
            data-testid="two-factor-uri"
          >
            {uri}
          </code>
          <input
            className="rounded-lg border px-3 py-1.5 text-sm"
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder={t("account.twoFactorCode")}
            value={code}
            onChange={(event) => setCode(event.target.value)}
            data-testid="two-factor-code"
          />
          <button
            className="self-start rounded-lg bg-gray-800 px-3 py-1.5 text-sm text-white disabled:opacity-50"
            disabled={pending}
            type="submit"
            data-testid="two-factor-arm"
          >
            {t("account.twoFactorConfirm")}
          </button>
        </form>
      ) : (
        <form className="flex max-w-sm flex-col gap-2" onSubmit={start}>
          <input
            className="rounded-lg border px-3 py-1.5 text-sm"
            type="password"
            required
            placeholder={t("account.currentPassword")}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <button
            className="self-start rounded-lg bg-gray-800 px-3 py-1.5 text-sm text-white disabled:opacity-50"
            disabled={pending}
            type="submit"
            data-testid="two-factor-enable"
          >
            {t("account.twoFactorTurnOn")}
          </button>
        </form>
      )}

      {/* Shown once, at enrolment, and never again — they are hashed the
          moment they are issued, so this is the only chance to keep them. */}
      {codes && (
        <div className="mt-3 max-w-sm rounded border border-amber-300 bg-amber-50 p-3">
          <p className="mb-2 text-sm font-medium text-amber-900">
            {t("account.twoFactorCodesTitle")}
          </p>
          <p className="mb-2 text-xs text-amber-800">{t("account.twoFactorCodesBody")}</p>
          <code className="block whitespace-pre-wrap text-xs" data-testid="two-factor-codes">
            {codes.join("\n")}
          </code>
        </div>
      )}
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      {notice && <p className="mt-2 text-sm text-green-700">{notice}</p>}
    </section>
  );
}

/**
 * B56 — passkeys: the credentials this account can sign in with.
 *
 * Several rows, not a switch. A passkey lives in one authenticator — a
 * laptop's secure enclave, a phone, a USB key — so "do you have a passkey" is
 * the wrong question and "which devices can open this account" is the right
 * one. Somebody with exactly one, on a phone they then drop in a canal, has
 * an account they can only reach by password reset; the list makes that
 * visible instead of leaving it to be discovered.
 *
 * Nothing here asks for the password, unlike the two-factor section above.
 * Enrolling already demands the authenticator's own user verification, and
 * deleting one leaves every other way in untouched.
 */
function PasskeysSection() {
  const t = useT();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ["me", "passkeys"] });
  const passkeys = useQuery({
    queryKey: ["me", "passkeys"],
    queryFn: async () => {
      const result = await passkeyApi.listUserPasskeys();
      if (result.error) throw new Error(result.error.message ?? "could not load passkeys");
      return result.data ?? [];
    },
  });

  const add = useMutation({
    mutationFn: async () => {
      setError("");
      setNotice("");
      // The browser runs the ceremony; a cancelled prompt comes back as an
      // error rather than a throw, and is not worth shouting about — the
      // person just changed their mind.
      const result = await passkeyApi.addPasskey({ name: name.trim() || undefined });
      if (result.error) throw new Error(result.error.message ?? t("account.passkeyFailed"));
    },
    onSuccess: () => {
      setName("");
      setNotice(t("account.passkeyAdded"));
      invalidate();
    },
    onError: (cause: Error) => setError(cause.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => passkeyApi.deletePasskey({ id }),
    onSuccess: invalidate,
  });

  const rows = passkeys.data ?? [];
  return (
    <section className="mt-6 rounded-lg border p-4" data-testid="passkeys-section">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
        {t("account.passkeys")}
      </h2>
      <p className="mb-3 max-w-lg text-sm text-gray-600">{t("account.passkeysBody")}</p>

      <ul className="mb-3 divide-y text-sm" data-testid="passkey-list">
        {rows.map((row) => (
          <li key={row.id} className="flex items-center justify-between gap-2 py-2">
            <span>
              {row.name || t("account.passkeyUnnamed")}
              {/* Synced or not is the fact that decides whether losing the
                  device loses the key, so it is the one badge worth the room. */}
              <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                {row.backedUp ? t("account.passkeySynced") : t("account.passkeyThisDevice")}
              </span>
              <span className="ml-2 text-xs text-gray-500 dark:text-gray-400">
                {new Date(row.createdAt).toLocaleDateString()}
              </span>
            </span>
            <button
              className="text-red-600 dark:text-red-400 hover:underline disabled:opacity-50"
              type="button"
              disabled={remove.isPending}
              onClick={() => remove.mutate(row.id)}
              data-testid={`passkey-remove-${row.id}`}
            >
              {t("account.passkeyRemove")}
            </button>
          </li>
        ))}
        {rows.length === 0 && (
          <li className="py-2 text-gray-500 dark:text-gray-400" data-testid="passkey-none">
            {t("account.passkeyNone")}
          </li>
        )}
      </ul>

      {/* One passkey is a single point of failure, and the moment to say so is
          while somebody is looking at their list of one — not in a help page
          they will read after losing the device. */}
      {rows.length === 1 && (
        <p className="mb-3 max-w-lg text-xs text-amber-700" data-testid="passkey-only-one">
          {t("account.passkeyOnlyOne")}
        </p>
      )}

      <form
        className="flex max-w-sm flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          add.mutate();
        }}
      >
        <input
          className="rounded-lg border px-3 py-1.5 text-sm"
          placeholder={t("account.passkeyName")}
          value={name}
          onChange={(event) => setName(event.target.value)}
          data-testid="passkey-name"
        />
        <button
          className="self-start rounded-lg bg-gray-800 px-3 py-1.5 text-sm text-white disabled:opacity-50"
          disabled={add.isPending}
          type="submit"
          data-testid="passkey-add"
        >
          {t("account.passkeyAdd")}
        </button>
      </form>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      {notice && (
        <p className="mt-2 text-sm text-green-700" data-testid="passkey-notice">
          {notice}
        </p>
      )}
    </section>
  );
}

/**
 * B58 — the browsers this account has signed in from.
 *
 * Beside the sessions list rather than inside it, because they answer
 * different questions: a session is a way in that is open right now, and a
 * device is a browser that has been trusted enough not to warn about. Ending
 * a session does not make its browser a stranger again, and forgetting a
 * device does not sign anybody out — conflating the two would make both
 * buttons lie.
 */
function DevicesSection() {
  const t = useT();
  const queryClient = useQueryClient();
  const devices = useQuery({ queryKey: ["me", "devices"], queryFn: api.devices });
  const forget = useMutation({
    mutationFn: (id: string) => api.forgetDevice(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["me", "devices"] }),
  });
  const rows = devices.data ?? [];

  return (
    <section className="mt-6 rounded-lg border p-4" data-testid="devices-section">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
        {t("account.devices")}
      </h2>
      <p className="mb-3 max-w-lg text-sm text-gray-600">{t("account.devicesBody")}</p>
      <ul className="divide-y text-sm" data-testid="device-list">
        {rows.map((row) => (
          <li key={row.id} className="flex items-center justify-between gap-2 py-2">
            <span>
              {row.label}
              <span className="ml-2 text-xs text-gray-500 dark:text-gray-400">
                {row.network ?? t("account.deviceUnknownNetwork")} ·{" "}
                {new Date(row.lastSeenAt).toLocaleString()}
              </span>
            </span>
            <button
              className="text-red-600 dark:text-red-400 hover:underline disabled:opacity-50"
              type="button"
              disabled={forget.isPending}
              onClick={() => forget.mutate(row.id)}
              data-testid={`device-forget-${row.id}`}
            >
              {t("account.deviceForget")}
            </button>
          </li>
        ))}
        {rows.length === 0 && (
          <li className="py-2 text-gray-500 dark:text-gray-400" data-testid="device-none">
            {t("account.deviceNone")}
          </li>
        )}
      </ul>
    </section>
  );
}

export default function AccountPage() {
  const session = useSession();
  const queryClient = useQueryClient();
  const t = useT();
  const user = session.data?.user;
  const [deletePassword, setDeletePassword] = useState("");
  /** B32 exit feedback: optional, and never a condition of leaving. */
  const [exitFeedback, setExitFeedback] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const prefs = useQuery({ queryKey: ["me", "prefs"], queryFn: api.mePrefs });
  const setPrefs = useMutation({
    mutationFn: (emailPrefs: { notifications?: boolean; product?: boolean }) =>
      api.setMePrefs({ emailPrefs }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["me", "prefs"] }),
  });

  // M37 phase 0. `termsMeta` is where a deployment says whether it collects at
  // all; when it does not, the whole section stays away rather than offering a
  // switch that governs nothing.
  const collects = useQuery({ queryKey: ["terms-meta"], queryFn: api.termsMeta });
  const setResearch = useMutation({
    mutationFn: (schemaTelemetry: boolean) => api.setMePrefs({ schemaTelemetry }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["me", "prefs"] }),
  });

  // Extended profile (legacy `profile.*`): edited locally, saved via setMePrefs.
  const [profileDraft, setProfileDraft] = useState<UserProfile | null>(null);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const profile = profileDraft ?? prefs.data?.profile ?? {};
  const saveProfile = useMutation({
    mutationFn: () => api.setMePrefs({ profile }),
    onSuccess: () => {
      setProfileNotice("Saved");
      void queryClient.invalidateQueries({ queryKey: ["me", "prefs"] });
    },
  });

  const [name, setName] = useState<string | null>(null);
  const [nameNotice, setNameNotice] = useState<string | null>(null);
  const [avatarNotice, setAvatarNotice] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordNotice, setPasswordNotice] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (!user) return <p className="text-gray-500 dark:text-gray-400">{t("shell.loading")}</p>;
  const isAnonymous = (user as { isAnonymous?: boolean | null }).isAnonymous === true;

  async function saveName(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    const result = await updateUser({ name: (name ?? user?.name ?? "").trim() });
    setPending(false);
    setNameNotice(
      result.error ? (result.error.message ?? "update failed") : t("account.nameSaved"),
    );
  }

  async function savePassword(event: React.FormEvent) {
    event.preventDefault();
    setPasswordError(null);
    setPasswordNotice(null);
    setPending(true);
    const result = await changePassword({
      currentPassword,
      newPassword,
      revokeOtherSessions: true,
    });
    setPending(false);
    if (result.error) setPasswordError(result.error.message ?? "change failed");
    else {
      setPasswordNotice(t("account.passwordChanged"));
      setCurrentPassword("");
      setNewPassword("");
    }
  }

  async function onAvatarFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setAvatarNotice(null);
    try {
      const image = await imageToAvatarDataUri(file);
      const result = await updateUser({ image });
      setAvatarNotice(result.error ? (result.error.message ?? "upload failed") : "Photo saved");
    } catch (error) {
      setAvatarNotice(error instanceof Error ? error.message : "upload failed");
    }
  }

  async function removeAvatar() {
    setAvatarNotice(null);
    const result = await updateUser({ image: null });
    setAvatarNotice(result.error ? (result.error.message ?? "remove failed") : "Photo removed");
  }

  async function resendVerification() {
    if (!user) return;
    setPending(true);
    const result = await sendVerificationEmail({ email: user.email });
    setPending(false);
    setVerifyNotice(
      result.error ? (result.error.message ?? "send failed") : t("account.verificationSent"),
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-6 text-xl font-semibold">{t("account.title")}</h1>

      {isAnonymous && <ClaimAccountSection />}

      <section className="mb-6 rounded-lg border p-4">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
          {t("account.profile")}
        </h2>
        {/* Avatar (B22, B72): an upload, or initials. The legacy chain had
            Gravatar between the two; it sent colleagues' addresses to a third
            party and was removed. */}
        <div className="mb-4 flex items-center gap-3">
          <Avatar name={user.name} email={user.email} image={user.image} size={64} />
          <div className="flex flex-col gap-0.5 text-sm">
            <label className="cursor-pointer text-blue-600 hover:underline">
              Upload photo
              <input type="file" accept="image/*" className="hidden" onChange={onAvatarFile} />
            </label>
            {user.image && (
              <button
                className="text-left text-red-600 dark:text-red-400 hover:underline"
                type="button"
                onClick={() => void removeAvatar()}
              >
                Remove photo
              </button>
            )}
            <span className="text-xs text-gray-500 dark:text-gray-400">
              Without a photo, your initials are shown.
            </span>
            {avatarNotice && <span className="text-xs text-gray-500">{avatarNotice}</span>}
          </div>
        </div>
        <form className="flex flex-wrap items-center gap-2" onSubmit={saveName}>
          <input
            className="rounded-lg border px-3 py-1.5 text-sm"
            // The heading above says "Profile" and the button says "Save
            // name"; neither is attached to the field, so a screen reader
            // reaches an unnamed box. This screen is English-only by B69's
            // lock, so the label is too.
            aria-label="Your display name"
            value={name ?? user.name ?? ""}
            onChange={(event) => setName(event.target.value)}
          />
          <button
            className="rounded-lg bg-gray-800 px-3 py-1.5 text-sm text-white disabled:opacity-50"
            disabled={pending}
            type="submit"
          >
            {t("account.saveName")}
          </button>
          {nameNotice && <span className="text-sm text-gray-500">{nameNotice}</span>}
        </form>

        {/* Extended profile (legacy profile.*): phone, position, employer, bio. */}
        <form
          className="mt-4 grid max-w-lg grid-cols-1 gap-2 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            saveProfile.mutate();
          }}
        >
          {(
            [
              ["position", "Position"],
              ["employer", "Employer"],
              ["phone", "Phone"],
            ] as const
          ).map(([key, label]) => (
            <input
              key={key}
              className="rounded-lg border px-3 py-1.5 text-sm"
              placeholder={label}
              value={profile[key] ?? ""}
              onChange={(event) => {
                setProfileNotice(null);
                setProfileDraft({ ...profile, [key]: event.target.value });
              }}
            />
          ))}
          <textarea
            className="rounded-lg border px-3 py-1.5 text-sm sm:col-span-2"
            placeholder="Bio"
            rows={2}
            value={profile.bio ?? ""}
            onChange={(event) => {
              setProfileNotice(null);
              setProfileDraft({ ...profile, bio: event.target.value });
            }}
          />
          <div className="flex items-center gap-2 sm:col-span-2">
            <button
              className="rounded-lg border px-3 py-1.5 text-sm disabled:opacity-50"
              disabled={saveProfile.isPending || profileDraft === null}
              type="submit"
            >
              Save details
            </button>
            {profileNotice && <span className="text-sm text-gray-500">{profileNotice}</span>}
          </div>
        </form>
      </section>

      <DisplayPreferences />

      <section className="mb-6 rounded-lg border p-4">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
          {t("account.email")}
        </h2>
        <p className="text-sm">
          {user.email}{" "}
          {user.emailVerified ? (
            <span className="rounded-full bg-green-50 px-2 py-0.5 text-xs text-green-700">
              {t("account.verified")}
            </span>
          ) : (
            <>
              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-700">
                {t("account.notVerified")}
              </span>
              <button
                className="ml-2 text-blue-600 hover:underline"
                type="button"
                disabled={pending}
                onClick={() => void resendVerification()}
              >
                {t("account.resendVerification")}
              </button>
            </>
          )}
        </p>
        {verifyNotice && <p className="mt-2 text-sm text-gray-500">{verifyNotice}</p>}
        {!isAnonymous && <SecondaryEmails />}
      </section>

      <section className="rounded-lg border p-4">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
          {t("account.changePassword")}
        </h2>
        <form className="flex max-w-sm flex-col gap-2" onSubmit={savePassword}>
          <input
            className="rounded-lg border px-3 py-1.5 text-sm"
            type="password"
            required
            placeholder={t("account.currentPassword")}
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
          />
          <input
            className="rounded-lg border px-3 py-1.5 text-sm"
            type="password"
            required
            minLength={8}
            placeholder={t("auth.newPassword")}
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
          />
          <button
            className="self-start rounded-lg bg-gray-800 px-3 py-1.5 text-sm text-white disabled:opacity-50"
            disabled={pending}
            type="submit"
          >
            {t("account.changePassword")}
          </button>
          {passwordError && <p className="text-sm text-red-600">{passwordError}</p>}
          {passwordNotice && <p className="text-sm text-green-700">{passwordNotice}</p>}
        </form>
      </section>

      {!isAnonymous && (
        <TwoFactorSection
          enabled={
            (session.data?.user as { twoFactorEnabled?: boolean } | undefined)?.twoFactorEnabled ===
            true
          }
        />
      )}

      {!isAnonymous && <PasskeysSection />}

      {!isAnonymous && <DevicesSection />}

      <SessionsSection currentToken={session.data?.session.token} />

      <ActivitySection />
      <ApiTokensSection />

      <section className="mt-6 rounded-lg border p-4">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
          Email preferences
        </h2>
        <div className="flex flex-col gap-2 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={prefs.data?.emailPrefs.notifications !== false}
              onChange={(event) => setPrefs.mutate({ notifications: event.target.checked })}
            />
            Notification emails (mentions, invitations accepted, activity)
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={prefs.data?.emailPrefs.product !== false}
              onChange={(event) => setPrefs.mutate({ product: event.target.checked })}
            />
            Product news & announcements
          </label>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Security emails (password reset, verification) are always delivered.
          </p>
        </div>
      </section>

      {collects.data?.schemaTelemetry && (
        <section className="mt-6 rounded-lg border p-4">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
            {t("research.title")}
          </h2>
          <div className="flex flex-col gap-2 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                data-testid="research-toggle"
                checked={prefs.data?.schemaTelemetry === true}
                onChange={(event) => setResearch.mutate(event.target.checked)}
              />
              {t("research.consent")}
            </label>
            <p className="text-xs text-gray-500 dark:text-gray-400">{t("research.consentHint")}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400">{t("research.accountHint")}</p>
            {/* Explicit `null` — never answered — rather than a decline. Worth
                saying out loud, because an unticked box looks the same either
                way and only one of the two is a decision this person made. */}
            {prefs.data?.schemaTelemetry === null && (
              <p className="text-xs text-gray-500 dark:text-gray-400">{t("research.unanswered")}</p>
            )}
          </div>
        </section>
      )}

      <section className="mt-6 rounded-lg border border-red-200 p-4">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-red-600 dark:text-red-400">
          Danger zone
        </h2>
        <p className="mb-3 text-sm text-gray-500">
          Deleting your account removes workspaces where you are the only member. If you are the
          last owner of a shared workspace, transfer ownership first.
        </p>
        <form
          className="flex max-w-sm flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!window.confirm("Really delete your account? This cannot be undone.")) return;
            setDeleteError(null);
            // Send the note BEFORE deleting: afterwards there is no session to
            // send it with. And never let it block the deletion — somebody who
            // has asked to leave must leave, whatever the mail server thinks.
            const note = exitFeedback.trim();
            const sent = note
              ? api.sendFeedback({ message: note, kind: "exit" }).catch(() => undefined)
              : Promise.resolve();
            void sent
              .then(() => deleteUser({ password: deletePassword }))
              .then((result) => {
                if (!result) return;
                if (result.error) setDeleteError(result.error.message ?? "deletion failed");
                else queryClient.clear();
              });
          }}
        >
          <textarea
            className="w-full rounded-lg border px-3 py-1.5 text-sm"
            rows={2}
            placeholder="If you like: why are you leaving? (optional)"
            value={exitFeedback}
            data-testid="exit-feedback"
            onChange={(event) => setExitFeedback(event.target.value)}
          />
          <input
            className="rounded-lg border px-3 py-1.5 text-sm"
            type="password"
            required
            placeholder={t("account.currentPassword")}
            value={deletePassword}
            data-testid="delete-password"
            onChange={(event) => setDeletePassword(event.target.value)}
          />
          <button
            className="rounded-lg border border-red-300 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50"
            type="submit"
          >
            Delete my account
          </button>
        </form>
        {deleteError && <p className="mt-2 text-sm text-red-600">{deleteError}</p>}
      </section>
      {/* Where legacy's account drawer said it: the last thing on the page. */}
      <BuildStamp className="mt-10 text-center" />
    </div>
  );
}
