-- M44 P3: pluggable app main views (legacy AppViewsConfig).
-- main_view: {kind, config} — the app's landing arrangement.
-- NULL = the default "lists" view.
ALTER TABLE applications ADD COLUMN IF NOT EXISTS main_view jsonb;
