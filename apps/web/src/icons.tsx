/**
 * Placeholder icon library (legacy parity): a small set of ready-made,
 * custom-designed icons users can pick for a workspace or app instead of
 * choosing their own — a visual head-start. Icons are bundled static assets;
 * a stored icon value is either an emoji (as before) or an `img:<cat>/<n>`
 * reference into this set.
 */

export const PLACEHOLDER_CATEGORIES = {
  workspace: 6,
  app: 6,
} as const;

export type PlaceholderCategory = keyof typeof PLACEHOLDER_CATEGORIES;

/** The `img:<cat>/<n>` references available for a category. */
export function placeholderRefs(category: PlaceholderCategory): string[] {
  return Array.from({ length: PLACEHOLDER_CATEGORIES[category] }, (_, i) => `img:${category}/${i + 1}`);
}

/** If `icon` is an `img:<cat>/<n>` reference, its bundled URL; otherwise null. */
export function placeholderIconUrl(icon: string | null | undefined): string | null {
  if (!icon) return null;
  const match = /^img:([a-z]+)\/(\d+)$/.exec(icon);
  if (!match) return null;
  return `/placeholder-icons/${match[1]}-${match[2]}.webp`;
}

/** Render a stored icon value — a bundled placeholder image or an emoji/text. */
export function EntityIcon({
  icon,
  size = 20,
  className = "",
}: {
  icon: string | null | undefined;
  size?: number;
  className?: string;
}) {
  const url = placeholderIconUrl(icon);
  if (url) {
    return (
      <img
        src={url}
        alt=""
        width={size}
        height={size}
        className={`inline-block shrink-0 rounded object-contain align-text-bottom ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }
  if (!icon) return null;
  return (
    <span className={className} style={{ fontSize: size * 0.9, lineHeight: 1 }}>
      {icon}
    </span>
  );
}

/**
 * Pick an icon for a workspace/app: a grid of the category's placeholder
 * images plus a free-text field for an emoji (or a cleared value).
 */
export function IconPicker({
  category,
  value,
  onChange,
  disabled = false,
}: {
  category: PlaceholderCategory;
  value: string | null | undefined;
  onChange: (icon: string | null) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {placeholderRefs(category).map((ref) => {
          const selected = value === ref;
          return (
            <button
              key={ref}
              type="button"
              disabled={disabled}
              title="Use this icon"
              onClick={() => onChange(ref)}
              className={`rounded-lg border p-1 hover:border-blue-400 disabled:opacity-50 ${
                selected ? "border-blue-500 ring-2 ring-blue-200" : ""
              }`}
            >
              <img
                src={placeholderIconUrl(ref)!}
                alt=""
                className="size-10 rounded object-contain"
              />
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-2 text-sm">
        <input
          className="w-16 rounded-lg border px-2 py-1 text-center disabled:bg-gray-50"
          placeholder="🙂"
          title="…or type an emoji"
          disabled={disabled}
          value={placeholderIconUrl(value) ? "" : (value ?? "")}
          onChange={(event) => onChange(event.target.value || null)}
        />
        <span className="text-gray-400">or type an emoji</span>
        {value && (
          <button
            type="button"
            className="text-xs text-gray-400 hover:underline"
            disabled={disabled}
            onClick={() => onChange(null)}
          >
            clear
          </button>
        )}
      </div>
    </div>
  );
}
