import { useQuery } from "@tanstack/react-query";
import { fieldsForView } from "../shownFields";
import { useParams } from "@tanstack/react-router";
import { api, type TypeNode } from "../api";
import AppTheme from "../components/AppTheme";
import PublicNotice from "../components/PublicNotice";
import { buildCellContext } from "../fieldContext";
import { useI18n, useT } from "../i18n";
import { clientRegistry } from "../plugins";
import { usePageMeta } from "../seo";

/**
 * Public read-only perspective (legacy publications). Reached by share
 * token, rendered without a session — no editing affordances.
 *
 * `?embed=1` (set by the iframe snippet `EmbedSnippet` generates) drops the
 * full-page max-width/padding and the "Powered by Simitless" footer, which
 * only make sense at document scale — a maker embedding this in a narrow
 * iframe on their own site doesn't want either.
 */
export default function PublicPerspectivePage() {
  const { token } = useParams({ from: "/p/$token" });
  const { language } = useI18n();
  const t = useT();
  const embed =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("embed") === "1";
  const bundle = useQuery({
    queryKey: ["public", token],
    queryFn: () => api.publicPerspective(token),
    retry: false,
  });
  usePageMeta(
    bundle.data ? `${bundle.data.name || bundle.data.tableName} — Simitless` : null,
    "A read-only view shared from a Simitless application.",
    language,
  );

  if (bundle.isLoading)
    return <p className="p-8 text-gray-500 dark:text-gray-400">{t("share.loading")}</p>;
  if (bundle.isError || !bundle.data) return <PublicNotice>{t("share.viewGone")}</PublicNotice>;

  const { name, tableName, viewKind, whiteLabel, look, config, entries, refs, users } = bundle.data;
  // B108 — a published view shows what the view shows inside the app: not
  // the helper fields. Tidying, as everywhere: their values are still in the
  // bundle this page was drawn from, and a field that must not reach the
  // public needs a read ACL, not this.
  const fields = fieldsForView(bundle.data.fields, config);
  const cellContext = buildCellContext(refs, users);
  const renderCell = (field: TypeNode, value: unknown) => {
    const fieldType = clientRegistry.getFieldType(field.kind);
    if (!fieldType) return <span className="text-gray-500 dark:text-gray-400">({field.kind})</span>;
    const Cell = fieldType.Cell;
    return <Cell value={value} config={field.config} context={cellContext} />;
  };
  const view = clientRegistry.getView(viewKind);
  const noop = () => {};

  return (
    <div className={embed ? "px-3 py-3 font-sans" : "mx-auto max-w-5xl px-6 py-8 font-sans"}>
      <AppTheme look={look} />
      <header className="mb-6 flex items-baseline justify-between">
        <div>
          <h1 className="text-xl font-semibold">{name}</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {t("share.readOnly", { table: tableName })}
          </p>
        </div>
        {/* B32 (legacy `wl`): embeds already drop this, and an app that has
            asked to be unbranded drops it on its own public pages too. */}
        {!embed && !whiteLabel && (
          <span className="text-xs text-gray-300">{t("share.poweredBy")}</span>
        )}
      </header>

      {viewKind === "table" || !view ? (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left">
              <tr>
                {fields.map((field) => (
                  <th key={field.id} className="px-3 py-2 font-medium">
                    {field.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {entries.map((entry) => (
                <tr key={entry.id}>
                  {fields.map((field) => (
                    <td key={field.id} className="px-3 py-2">
                      {renderCell(field, entry.data[field.id])}
                    </td>
                  ))}
                </tr>
              ))}
              {entries.length === 0 && (
                <tr>
                  <td
                    className="px-3 py-4 text-gray-500 dark:text-gray-400"
                    colSpan={fields.length || 1}
                  >
                    {t("share.noEntries")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <view.View
          entries={entries}
          fields={fields}
          config={config}
          renderCell={(field, value) => renderCell(field as TypeNode, value)}
          onEdit={noop}
          onDelete={noop}
        />
      )}
    </div>
  );
}
