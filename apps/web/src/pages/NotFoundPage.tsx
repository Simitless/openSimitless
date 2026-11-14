import { Link } from "@tanstack/react-router";
import { useT } from "../i18n";

/**
 * An address that leads nowhere — or somewhere this account cannot see.
 *
 * One page for both, deliberately. "That workspace exists but you are not in
 * it" confirms to a stranger that a name is taken and is worth guessing
 * around; the reader who does belong and mistyped is no worse off being told
 * the three things that could be wrong.
 *
 * It used to be worse than unhelpful: an unknown route printed the router's
 * bare "Not Found", and an unknown *workspace* rendered the workspace screen
 * anyway — empty, titled "Workspace", with working Create buttons that then
 * failed. Somebody following a stale link was invited to start building in a
 * place that did not exist.
 */
export default function NotFoundPage() {
  const t = useT();
  return (
    <div className="mx-auto max-w-xl py-16 text-center" data-testid="not-found">
      <h1 className="text-xl font-semibold">{t("notFound.title")}</h1>
      <p className="mt-3 text-gray-600 dark:text-gray-300">{t("notFound.body")}</p>
      <Link className="mt-6 inline-block text-blue-600 hover:underline" to="/">
        {t("notFound.home")}
      </Link>
    </div>
  );
}
