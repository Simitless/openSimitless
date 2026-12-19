import { Link, useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useSession } from "../auth-client";
import { SIGN_IN_HREF } from "../frontDoor";
import BuildStamp from "./BuildStamp";
import Wordmark from "./Wordmark";

/**
 * Header/footer chrome for the public marketing pages (M32): the landing
 * page's siblings — the template catalogue and each template's demo — so a
 * visitor can move between them and into the app.
 */
export default function PublicShell({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const signedIn = Boolean(useSession().data);
  return (
    <div className="min-h-screen font-sans">
      {/* Wraps, and the links stay on one line each: wordmark + Templates +
        Marketplace + the sign-in button come to 418px, which pushed a phone
        sideways by 28px on every public page. Found by the 2026-08-14 walk. */}
      <header className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-y-2 px-6 py-5">
        <Link to="/welcome">
          <Wordmark />
        </Link>
        <div className="flex items-center gap-2 text-sm">
          <Link
            to="/templates"
            className="rounded-lg px-3 py-1.5 text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
          >
            Templates
          </Link>
          <Link
            to="/marketplace"
            className="rounded-lg px-3 py-1.5 text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
          >
            Marketplace
          </Link>
          <button
            type="button"
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-white hover:bg-blue-700"
            onClick={() =>
              void (signedIn ? navigate({ to: "/" }) : navigate({ href: SIGN_IN_HREF }))
            }
          >
            {signedIn ? "My workspaces" : "Sign in"}
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-6">{children}</main>
      <footer className="mx-auto max-w-5xl px-6 py-10 text-center text-sm text-gray-500 dark:text-gray-400">
        <Link to="/welcome">
          <Wordmark size={20} />
        </Link>{" "}
        · Open-source no-code data platform (AGPL-3.0).
        <BuildStamp className="mt-2" />
      </footer>
    </div>
  );
}
