/**
 * Icon library (legacy parity). An entity (workspace / app) icon can be, in
 * priority order:
 *   1. an uploaded custom image  — its URL, stored separately (settings.iconUrl
 *      / config.iconUrl), since it doesn't fit the 16-char `icon` column;
 *   2. a ready-made placeholder  — an `img:<cat>/<n>` reference into the bundled
 *      set (a visual head-start without designing one);
 *   3. an emoji                  — a plain string, as before.
 * `EntityIcon` renders whichever is set; `IconPicker` lets a user choose.
 */
import { useRef, useState } from "react";
import { api } from "./api";
import { remSize } from "./units";

export const PLACEHOLDER_CATEGORIES = {
  workspace: 6,
  app: 6,
} as const;

export type PlaceholderCategory = keyof typeof PLACEHOLDER_CATEGORIES;

/** The `img:<cat>/<n>` references available for a category. */
export function placeholderRefs(category: PlaceholderCategory): string[] {
  return Array.from(
    { length: PLACEHOLDER_CATEGORIES[category] },
    (_, i) => `img:${category}/${i + 1}`,
  );
}

/** If `icon` is an `img:<cat>/<n>` reference, its bundled URL; otherwise null. */
export function placeholderIconUrl(icon: string | null | undefined): string | null {
  if (!icon) return null;
  const match = /^img:([a-z]+)\/(\d+)$/.exec(icon);
  if (!match) return null;
  return `/placeholder-icons/${match[1]}-${match[2]}.webp`;
}

/**
 * Render an entity icon: an uploaded image, a bundled placeholder, or an emoji.
 */
export function EntityIcon({
  icon,
  imageUrl,
  size = 20,
  className = "",
}: {
  icon?: string | null;
  imageUrl?: string | null;
  size?: number;
  className?: string;
}) {
  const url = imageUrl || placeholderIconUrl(icon);
  if (url) {
    return (
      <img
        src={url}
        alt=""
        className={`inline-block shrink-0 rounded object-cover align-text-bottom ${className}`}
        style={{ width: remSize(size), height: remSize(size) }}
      />
    );
  }
  if (!icon) return null;
  return (
    <span className={className} style={{ fontSize: remSize(size * 0.9), lineHeight: 1 }}>
      {icon}
    </span>
  );
}

export interface IconValue {
  /** Emoji or `img:` placeholder ref. */
  icon: string | null;
  /** Uploaded custom image URL (wins over `icon`). */
  imageUrl: string | null;
}

/**
 * Pick an entity icon: upload a custom image, choose a ready-made placeholder,
 * or type an emoji. Uploads go through the workspace file store.
 *
 * `appId` says whose icon this is, and is absent for a workspace's own: it
 * decides where the image is stored, so an app's branding sits under the app
 * rather than loose beside every other workspace-level upload.
 */
export function IconPicker({
  category,
  workspaceId,
  appId,
  value,
  onChange,
  disabled = false,
}: {
  category: PlaceholderCategory;
  workspaceId: string;
  appId?: string;
  value: IconValue;
  onChange: (next: IconValue) => void;
  disabled?: boolean;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(file: File) {
    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file.");
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const uploaded = await api.uploadFile(workspaceId, file, appId ? { appId } : undefined);
      onChange({ icon: null, imageUrl: uploaded.url });
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "upload failed");
    } finally {
      setUploading(false);
    }
  }

  const emojiValue = value.imageUrl || placeholderIconUrl(value.icon) ? "" : (value.icon ?? "");
  const hasSelection = !!(value.icon || value.imageUrl);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="grid size-12 shrink-0 place-items-center rounded-lg border bg-gray-50 dark:bg-gray-800">
          <EntityIcon icon={value.icon} imageUrl={value.imageUrl} size={40} />
        </span>
        {placeholderRefs(category).map((ref) => {
          const selected = !value.imageUrl && value.icon === ref;
          return (
            <button
              key={ref}
              type="button"
              disabled={disabled}
              title="Use this icon"
              onClick={() => onChange({ icon: ref, imageUrl: null })}
              className={`rounded-lg border p-1 hover:border-blue-400 disabled:opacity-50 ${
                selected ? "border-blue-500 ring-2 ring-blue-200" : ""
              }`}
            >
              <img
                src={placeholderIconUrl(ref)!}
                alt=""
                className="size-9 rounded object-contain"
              />
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <button
          type="button"
          className="rounded-lg border px-3 py-1 hover:bg-gray-50 disabled:opacity-50 dark:hover:bg-gray-800"
          disabled={disabled || uploading}
          onClick={() => fileInput.current?.click()}
        >
          {uploading ? "Uploading…" : "⬆ Upload your own"}
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void handleFile(file);
            event.target.value = "";
          }}
        />
        <span className="text-gray-300 dark:text-gray-600">·</span>
        <input
          className="w-14 rounded-lg border px-2 py-1 text-center disabled:bg-gray-50"
          placeholder="🙂"
          title="…or type an emoji"
          disabled={disabled}
          value={emojiValue}
          onChange={(event) => onChange({ icon: event.target.value || null, imageUrl: null })}
        />
        <span className="text-gray-500 dark:text-gray-400">emoji</span>
        {hasSelection && (
          <button
            type="button"
            className="text-xs text-gray-500 dark:text-gray-400 hover:underline"
            disabled={disabled}
            onClick={() => onChange({ icon: null, imageUrl: null })}
          >
            clear
          </button>
        )}
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
