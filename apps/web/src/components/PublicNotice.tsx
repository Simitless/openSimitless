/**
 * What a stranger meets when a public link does not resolve.
 *
 * The four public readers — a shared perspective, a published page, a public
 * create form, an app portal — all end here when the token is revoked,
 * mistyped or simply never existed, and until the 2026-08-14 sweep they did
 * not agree on what that looked like. The create form said a sentence,
 * centred. The share and the published page printed the server's own error
 * string in red in the top-left corner: "share not found", lower-case, no
 * page around it, nowhere to go. That is an implementation detail on a
 * customer's screen, and it reads as a broken product rather than as a link
 * that has been taken down.
 *
 * One component, one voice. Deliberately says nothing about *why* — a
 * revoked share, an unpublished page and a wrong address are the same fact to
 * the person holding the link, and distinguishing them would answer a
 * question they did not ask (and, for the guessed address, one they should
 * not be answered).
 *
 * English only, like every other string on these pages: the public surfaces
 * are not through the dictionaries yet (B48 took the maker's screens).
 */
export default function PublicNotice({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto mt-24 max-w-md px-4 text-center" data-testid="public-notice">
      <p className="text-gray-500">{children}</p>
    </div>
  );
}
