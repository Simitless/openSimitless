import { Link } from "@tanstack/react-router";
import { useT } from "../i18n";

/**
 * B160 — a guest is told, on every page, that the work is theirs to keep.
 *
 * "Try this template free" makes a guest session, and the demo page promises
 * "claim it later and keep everything". Until this, the app never said how:
 * the header read "Anonymous", and the only claim form sat on the Account page
 * behind it. A visitor who did not guess that had no way to keep what they
 * had built, and a guest who signs out cannot come back to it.
 *
 * Not dismissible, deliberately. Closing it would hide the one way to keep
 * the work from somebody who has not yet understood they need it, and it is a
 * single line. It goes the moment the account is claimed, because the session
 * stops being a guest's.
 */
export default function GuestBanner({ guest }: { guest: boolean }) {
  const t = useT();
  if (!guest) return null;
  return (
    <div
      className="border-b bg-blue-50 px-4 py-2 text-center text-sm text-blue-900 dark:bg-blue-950 dark:text-blue-100"
      data-testid="guest-banner"
    >
      {t("guest.banner")}{" "}
      <Link to="/account" hash="claim" className="mx-1 font-semibold underline">
        {t("guest.keep")}
      </Link>
    </div>
  );
}
