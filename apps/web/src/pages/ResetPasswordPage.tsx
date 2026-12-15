import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { api } from "../api";
import { resetPassword } from "../auth-client";
import { useHostKind } from "../components/HandoverDoor";
import { hostOf } from "../confinement";
import { SIGN_IN_HREF } from "../frontDoor";
import { useT } from "../i18n";

/** Landing page of the password-reset email (?token=… from Better Auth). */
export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const t = useT();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState(false);
  const token = new URLSearchParams(window.location.search).get("token");
  const host = useHostKind();
  const meta = useQuery({ queryKey: ["auth-meta"], queryFn: api.authMeta });

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!token) return;
    setError(null);
    setPending(true);
    const result = await resetPassword({ newPassword: password, token });
    setPending(false);
    if (result.error) setError(result.error.message ?? "reset failed");
    else setDone(true);
  }

  /**
   * B135 — a reset link lands on the platform's host (P-S9), so this page is
   * only ever on a custom domain when somebody has moved the address there
   * by hand. It still must not ask: a new password is a password, and none
   * is typed on a hostname its tenant controls. The server would refuse it
   * anyway (`auth/passwordHost.ts`); this says where to go instead, with the
   * same link.
   */
  if (host === undefined) {
    return <p className="p-8 text-gray-500 dark:text-gray-400">{t("shell.loading")}</p>;
  }
  if (host === "custom") {
    const platformUrl = meta.data?.platformUrl ?? "";
    const platform = hostOf(platformUrl);
    return (
      <div
        className="mx-auto mt-24 max-w-sm rounded-xl border p-8 font-sans"
        data-testid="reset-elsewhere"
      >
        <h1 className="mb-1 text-2xl font-bold">{t("auth.newPasswordTitle")}</h1>
        <p className="mb-4 mt-4 text-sm text-gray-600 dark:text-gray-300">
          {t("auth.resetElsewhere", { platform })}
        </p>
        {platformUrl && (
          <a
            className="inline-block rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
            href={`${platformUrl.replace(/\/$/, "")}/reset-password${window.location.search}`}
          >
            {t("auth.resetElsewhereLink", { platform })}
          </a>
        )}
      </div>
    );
  }

  if (!token)
    return (
      <div className="mx-auto mt-24 max-w-sm rounded-xl border p-8 font-sans">
        <p className="text-red-600">{t("auth.invalidResetLink")}</p>
      </div>
    );

  return (
    <div className="mx-auto mt-24 max-w-sm rounded-xl border p-8 font-sans">
      <h1 className="mb-1 text-2xl font-bold">{t("auth.newPasswordTitle")}</h1>
      {done ? (
        <>
          <p className="mb-4 mt-4 text-sm text-green-700">{t("auth.resetDone")}</p>
          <button
            className="rounded-lg bg-blue-600 px-4 py-2 text-white"
            type="button"
            onClick={() => void navigate({ href: SIGN_IN_HREF })}
          >
            {t("auth.goToSignIn")}
          </button>
        </>
      ) : (
        <form className="mt-4 flex flex-col gap-3" onSubmit={submit}>
          <input
            className="rounded-lg border px-3 py-2"
            type="password"
            required
            minLength={8}
            placeholder={t("auth.newPassword")}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <button
            className="rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
            disabled={pending}
            type="submit"
          >
            {t("auth.setNewPassword")}
          </button>
          {error && <p className="text-sm text-red-600">{error}</p>}
        </form>
      )}
    </div>
  );
}
