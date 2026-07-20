import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { resetPassword } from "../auth-client";

/** Landing page of the password-reset email (?token=… from Better Auth). */
export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState(false);
  const token = new URLSearchParams(window.location.search).get("token");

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

  if (!token)
    return (
      <div className="mx-auto mt-24 max-w-sm rounded-xl border p-8 font-sans">
        <p className="text-red-600">This reset link is invalid or incomplete.</p>
      </div>
    );

  return (
    <div className="mx-auto mt-24 max-w-sm rounded-xl border p-8 font-sans">
      <h1 className="mb-1 text-2xl font-bold">Choose a new password</h1>
      {done ? (
        <>
          <p className="mb-4 mt-4 text-sm text-green-700">
            Your password has been updated. You can sign in with it now.
          </p>
          <button
            className="rounded-lg bg-blue-600 px-4 py-2 text-white"
            type="button"
            onClick={() => void navigate({ to: "/" })}
          >
            Go to sign in
          </button>
        </>
      ) : (
        <form className="mt-4 flex flex-col gap-3" onSubmit={submit}>
          <input
            className="rounded-lg border px-3 py-2"
            type="password"
            required
            minLength={8}
            placeholder="New password (min. 8 characters)"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <button
            className="rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
            disabled={pending}
            type="submit"
          >
            Set new password
          </button>
          {error && <p className="text-sm text-red-600">{error}</p>}
        </form>
      )}
    </div>
  );
}
