import { useState } from "react";
import {
  changePassword,
  sendVerificationEmail,
  updateUser,
  useSession,
} from "../auth-client";

/** Profile settings: display name, password change, email verification. */
export default function AccountPage() {
  const session = useSession();
  const user = session.data?.user;

  const [name, setName] = useState<string | null>(null);
  const [nameNotice, setNameNotice] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordNotice, setPasswordNotice] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (!user) return <p className="text-gray-400">Loading…</p>;

  async function saveName(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    const result = await updateUser({ name: (name ?? user?.name ?? "").trim() });
    setPending(false);
    setNameNotice(result.error ? (result.error.message ?? "update failed") : "Name updated.");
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
      setPasswordNotice("Password changed. Other sessions were signed out.");
      setCurrentPassword("");
      setNewPassword("");
    }
  }

  async function resendVerification() {
    if (!user) return;
    setPending(true);
    const result = await sendVerificationEmail({ email: user.email });
    setPending(false);
    setVerifyNotice(
      result.error ? (result.error.message ?? "send failed") : "Verification email sent.",
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h2 className="mb-6 text-xl font-semibold">Account settings</h2>

      <section className="mb-6 rounded-lg border p-4">
        <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
          Profile
        </h3>
        <form className="flex flex-wrap items-center gap-2" onSubmit={saveName}>
          <input
            className="rounded-lg border px-3 py-1.5 text-sm"
            value={name ?? user.name ?? ""}
            onChange={(event) => setName(event.target.value)}
          />
          <button
            className="rounded-lg bg-gray-800 px-3 py-1.5 text-sm text-white disabled:opacity-50"
            disabled={pending}
            type="submit"
          >
            Save name
          </button>
          {nameNotice && <span className="text-sm text-gray-500">{nameNotice}</span>}
        </form>
      </section>

      <section className="mb-6 rounded-lg border p-4">
        <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
          Email
        </h3>
        <p className="text-sm">
          {user.email}{" "}
          {user.emailVerified ? (
            <span className="rounded-full bg-green-50 px-2 py-0.5 text-xs text-green-700">
              verified
            </span>
          ) : (
            <>
              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-700">
                not verified
              </span>
              <button
                className="ml-2 text-blue-600 hover:underline"
                type="button"
                disabled={pending}
                onClick={() => void resendVerification()}
              >
                Resend verification email
              </button>
            </>
          )}
        </p>
        {verifyNotice && <p className="mt-2 text-sm text-gray-500">{verifyNotice}</p>}
      </section>

      <section className="rounded-lg border p-4">
        <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
          Change password
        </h3>
        <form className="flex max-w-sm flex-col gap-2" onSubmit={savePassword}>
          <input
            className="rounded-lg border px-3 py-1.5 text-sm"
            type="password"
            required
            placeholder="Current password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
          />
          <input
            className="rounded-lg border px-3 py-1.5 text-sm"
            type="password"
            required
            minLength={8}
            placeholder="New password (min. 8 characters)"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
          />
          <button
            className="self-start rounded-lg bg-gray-800 px-3 py-1.5 text-sm text-white disabled:opacity-50"
            disabled={pending}
            type="submit"
          >
            Change password
          </button>
          {passwordError && <p className="text-sm text-red-600">{passwordError}</p>}
          {passwordNotice && <p className="text-sm text-green-700">{passwordNotice}</p>}
        </form>
      </section>
    </div>
  );
}
