import { useState } from "react";
import { requestPasswordReset, signIn, signUp } from "./auth-client";

export default function AuthForm() {
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setPending(true);
    if (mode === "forgot") {
      const result = await requestPasswordReset({
        email,
        redirectTo: `${window.location.origin}/reset-password`,
      });
      setPending(false);
      if (result.error) setError(result.error.message ?? "request failed");
      else setNotice("If that address has an account, a reset link is on its way.");
      return;
    }
    const result =
      mode === "signup"
        ? await signUp.email({ email, password, name: name || email.split("@")[0] || "" })
        : await signIn.email({ email, password });
    setPending(false);
    if (result.error) setError(result.error.message ?? "authentication failed");
    // On success useSession() re-renders the app; nothing else to do.
  }

  return (
    <div className="mx-auto mt-24 max-w-sm rounded-xl border p-8 font-sans">
      <h1 className="mb-1 text-2xl font-bold">Simitless</h1>
      <p className="mb-6 text-sm text-gray-500">
        {mode === "signin" && "Sign in to your account"}
        {mode === "signup" && "Create your account"}
        {mode === "forgot" && "Reset your password"}
      </p>

      <form className="flex flex-col gap-3" onSubmit={submit}>
        {mode === "signup" && (
          <input
            className="rounded-lg border px-3 py-2"
            placeholder="Name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        )}
        <input
          className="rounded-lg border px-3 py-2"
          type="email"
          required
          placeholder="Email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        {mode !== "forgot" && (
          <input
            className="rounded-lg border px-3 py-2"
            type="password"
            required
            minLength={8}
            placeholder="Password (min. 8 characters)"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        )}
        <button
          className="rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
          disabled={pending}
          type="submit"
        >
          {mode === "signin" && "Sign in"}
          {mode === "signup" && "Create account"}
          {mode === "forgot" && "Send reset link"}
        </button>
      </form>

      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      {notice && <p className="mt-3 text-sm text-green-700">{notice}</p>}

      <div className="mt-6 flex flex-col gap-1 text-sm">
        <button
          className="text-left text-blue-600 hover:underline"
          type="button"
          onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
        >
          {mode === "signin" ? "No account yet? Create one" : "Already have an account? Sign in"}
        </button>
        {mode === "signin" && (
          <button
            className="text-left text-blue-600 hover:underline"
            type="button"
            onClick={() => setMode("forgot")}
          >
            Forgot your password?
          </button>
        )}
      </div>
    </div>
  );
}
