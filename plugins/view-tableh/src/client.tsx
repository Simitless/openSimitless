import { defineClientPlugin, type ViewProps } from "@simitless/plugin-sdk/client";

/** Transposed table (legacy tableh): fields as rows, entries as columns. */
function TablehView({ entries, fields, renderCell, onEdit }: ViewProps) {
  const shown = entries.slice(0, 12); // columns get unwieldy beyond this
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="bg-gray-50">
          <tr>
            <th className="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">
              Field
            </th>
            {shown.map((entry, index) => (
              <th key={entry.id} className="px-3 py-2 text-left font-medium">
                <button
                  type="button"
                  className="text-blue-600 hover:underline"
                  onClick={() => onEdit(entry.id)}
                >
                  #{index + 1}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {fields.map((field) => (
            <tr key={field.id}>
              <td className="whitespace-nowrap px-3 py-2 font-medium text-gray-500">
                {field.name}
              </td>
              {shown.map((entry) => (
                <td key={entry.id} className="px-3 py-2">
                  {renderCell(field, entry.data[field.id])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {entries.length > shown.length && (
        <p className="px-3 py-2 text-xs text-gray-500 dark:text-gray-400">
          Showing first {shown.length} of {entries.length} entries.
        </p>
      )}
    </div>
  );
}

export default defineClientPlugin({
  name: "@simitless/view-tableh",
  views: [{ kind: "tableh", name: "Table (transposed)", View: TablehView }],
});
