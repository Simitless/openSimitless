import {
  type AppTheme,
  isLightEnough,
  mainOf,
  READY_THEMES,
  THEME_CHOICES,
  THEME_FONTS,
  type ThemeFont,
  themeOf,
} from "@simitless/plugin-sdk/theme";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { type Application, api } from "../api";
import { FONTS, loadReadyFonts, mix, themeVariables } from "../appTheme";
import { useT } from "../i18n";
import { setThemeDraft } from "./AppTheme";

interface Chosen {
  main: string;
  theme: AppTheme;
}

/**
 * A small live piece of an app in a theme.
 *
 * Drawn from the theme's variables and with none of the screens' utilities:
 * those follow the reader's dark mode, and this has to show either.
 */
function ThemePiece({ main, theme, dark = false }: Chosen & { dark?: boolean }) {
  const t = useT();
  const edge = "var(--theme-line-width) solid";
  return (
    <span
      aria-hidden="true"
      className="block h-full overflow-hidden text-left"
      style={{
        ...themeVariables(theme, main, dark),
        background: "var(--theme-page)",
        color: "var(--theme-text)",
        fontFamily: "var(--font-sans)",
        fontSize: "calc(var(--theme-size) * 0.65)",
        padding: "calc(var(--spacing) * 2.5)",
      }}
    >
      <span
        style={{
          display: "block",
          fontFamily: "var(--theme-title-font)",
          fontSize: "1.35em",
          fontWeight: 600,
          color: "var(--theme-link)",
          marginBottom: "calc(var(--spacing) * 1.5)",
        }}
      >
        {t("theme.sampleTitle")}
      </span>
      <span
        style={{
          display: "block",
          background: "var(--theme-panel)",
          border: `${edge} var(--theme-line)`,
          borderRadius: "var(--radius-lg)",
          boxShadow: "var(--theme-shadow)",
          padding: "calc(var(--spacing) * 2)",
        }}
      >
        <span style={{ display: "block" }}>{t("theme.sampleText")}</span>
        <span style={{ display: "block", color: "var(--theme-muted)" }}>
          {t("theme.sampleNote")}
        </span>
        <span
          style={{
            display: "flex",
            gap: "calc(var(--spacing) * 1.5)",
            marginTop: "var(--spacing)",
          }}
        >
          <span
            style={{
              background: "var(--theme-main)",
              color: "var(--theme-on-main)",
              borderRadius: "var(--radius-lg)",
              padding: "var(--spacing) calc(var(--spacing) * 2)",
            }}
          >
            {t("theme.sampleButton")}
          </span>
          <span
            style={{
              background: "var(--color-indigo-50)",
              color: "var(--theme-accent-link)",
              borderRadius: "var(--theme-corner)",
              padding: "var(--spacing) calc(var(--spacing) * 1.5)",
            }}
          >
            {t("theme.sampleTag")}
          </span>
        </span>
      </span>
    </span>
  );
}

/** The nearest background to the one asked for that a theme can have. */
function lightened(color: string): string {
  for (let step = 0; step < 20; step++) {
    const tried = mix(color, "#ffffff", step / 20);
    if (isLightEnough(tried)) return tried;
  }
  return "#ffffff";
}

function ColorChoice({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex items-center gap-2">
      <input
        type="color"
        className="h-7 w-10 shrink-0 rounded border"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {label}
    </label>
  );
}

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-gray-500 dark:text-gray-400">{label}</span>
      <select
        className="rounded-lg border px-2 py-1.5"
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-1 font-medium">{title}</legend>
      <div className="grid grid-cols-2 gap-2">{children}</div>
    </fieldset>
  );
}

function Builder({ chosen, onChange }: { chosen: Chosen; onChange: (next: Chosen) => void }) {
  const t = useT();
  const { main, theme } = chosen;
  const [lightenedOne, setLightenedOne] = useState(false);
  const set = (patch: Partial<AppTheme>) => onChange({ main, theme: { ...theme, ...patch } });
  const ground = (key: "page" | "panel") => (asked: string) => {
    const color = lightened(asked);
    setLightenedOne(color !== asked);
    set({ [key]: color });
  };
  const fonts = THEME_FONTS.map((value) => ({
    value,
    label:
      FONTS[value].label ??
      t(`theme.font.${value as Extract<ThemeFont, "system" | "serif" | "mono">}`),
  }));

  return (
    <div className="flex flex-col gap-4" data-testid="theme-builder">
      <div className="grid grid-cols-2 gap-2">
        {[false, true].map((dark) => (
          <figure key={String(dark)}>
            <span className="block overflow-hidden rounded-lg border">
              <ThemePiece {...chosen} dark={dark} />
            </span>
            <figcaption className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {t(dark ? "theme.inDark" : "theme.inLight")}
            </figcaption>
          </figure>
        ))}
      </div>
      <Group title={t("theme.colours")}>
        <ColorChoice
          label={t("theme.main")}
          value={main}
          onChange={(color) => onChange({ main: color, theme })}
        />
        <ColorChoice
          label={t("theme.accent")}
          value={theme.accent}
          onChange={(accent) => set({ accent })}
        />
        <ColorChoice label={t("theme.page")} value={theme.page} onChange={ground("page")} />
        <ColorChoice label={t("theme.panel")} value={theme.panel} onChange={ground("panel")} />
        <ColorChoice
          label={t("theme.text")}
          value={theme.text}
          onChange={(text) => set({ text })}
        />
        <p className="col-span-2 text-xs text-gray-500 dark:text-gray-400">
          {t("theme.readable")}
          {lightenedOne && <strong role="status"> {t("theme.lightened")}</strong>}
        </p>
      </Group>
      <Group title={t("theme.borders")}>
        <Choice
          label={t("theme.border")}
          value={theme.border}
          options={THEME_CHOICES.border.map((value) => ({
            value,
            label: t(`theme.border.${value}`),
          }))}
          onChange={(border) => set({ border })}
        />
        {theme.border !== "none" && (
          <>
            <Choice
              label={t("theme.borderWidth")}
              value={theme.borderWidth}
              options={THEME_CHOICES.borderWidth.map((value) => ({
                value,
                label: t(`theme.borderWidth.${value}`),
              }))}
              onChange={(borderWidth) => set({ borderWidth })}
            />
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={theme.borderColor !== null}
                onChange={(event) => set({ borderColor: event.target.checked ? main : null })}
              />
              {t("theme.ownBorderColor")}
            </label>
            {theme.borderColor && (
              <ColorChoice
                label={t("theme.borderColor")}
                value={theme.borderColor}
                onChange={(borderColor) => set({ borderColor })}
              />
            )}
          </>
        )}
      </Group>
      <Group title={t("theme.shapes")}>
        <Choice
          label={t("theme.corners")}
          value={theme.corners}
          options={THEME_CHOICES.corners.map((value) => ({
            value,
            label: t(`theme.corners.${value}`),
          }))}
          onChange={(corners) => set({ corners })}
        />
        <Choice
          label={t("theme.depth")}
          value={theme.depth}
          options={THEME_CHOICES.depth.map((value) => ({
            value,
            label: t(`theme.depth.${value}`),
          }))}
          onChange={(depth) => set({ depth })}
        />
        <Choice
          label={t("theme.spacing")}
          value={theme.spacing}
          options={THEME_CHOICES.spacing.map((value) => ({
            value,
            label: t(`theme.spacing.${value}`),
          }))}
          onChange={(spacing) => set({ spacing })}
        />
      </Group>
      <Group title={t("theme.letters")}>
        <Choice
          label={t("theme.fontText")}
          value={theme.font}
          options={fonts}
          onChange={(font) => set({ font })}
        />
        <Choice
          label={t("theme.fontTitle")}
          value={theme.titleFont}
          options={fonts}
          onChange={(titleFont) => set({ titleFont })}
        />
        <Choice
          label={t("theme.size")}
          value={theme.size}
          options={THEME_CHOICES.size.map((value) => ({ value, label: t(`theme.size.${value}`) }))}
          onChange={(size) => set({ size })}
        />
      </Group>
    </div>
  );
}

/**
 * B180 — what an app looks like: a ready-made theme, or one built from it.
 *
 * The app behind the drawer wears what is being chosen at once, and nobody
 * else sees it until it is saved. Leaving without saving puts it back.
 */
export default function ThemeSection({
  workspaceId,
  application,
}: {
  workspaceId: string;
  application: Application;
}) {
  const t = useT();
  const queryClient = useQueryClient();
  const saved = themeOf(application.config);
  const [draft, setDraft] = useState<Chosen | null>(null);
  const [building, setBuilding] = useState(false);
  const [open, setOpen] = useState(false);
  const chosen = draft ?? (saved && { main: mainOf(application.config), theme: saved });

  useEffect(() => {
    setThemeDraft(draft && { appId: application.id, ...draft });
    document.documentElement.classList.toggle("choosing-theme", draft !== null);
  }, [draft, application.id]);
  useEffect(
    () => () => {
      setThemeDraft(null);
      document.documentElement.classList.remove("choosing-theme");
    },
    [],
  );
  useEffect(() => {
    if (open) loadReadyFonts();
  }, [open]);

  const save = useMutation({
    mutationFn: (next: Chosen | null) =>
      api.updateApplication(workspaceId, application.id, {
        // The main colour stays when a theme is taken off: it was the app's
        // brand colour before there were themes, and is again.
        config: next ? { brandColor: next.main, theme: next.theme } : { theme: null },
      }),
    // Waited for, so that the app does not show its old look in between.
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["applications", workspaceId] });
      setDraft(null);
      setBuilding(false);
    },
  });
  const isChosen = (one: Chosen) => JSON.stringify(one) === JSON.stringify(chosen);

  return (
    <div className="rounded-lg border p-3 text-sm" data-testid="theme-section">
      <div className="flex items-center justify-between gap-2">
        <p className="font-medium text-gray-600 dark:text-gray-300">{t("theme.title")}</p>
        <button
          type="button"
          className="text-blue-600 hover:underline"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {t(open ? "theme.close" : "theme.choose")}
        </button>
      </div>
      <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t("theme.hint")}</p>
      {open && (
        <div className="mt-3 flex flex-col gap-4">
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {READY_THEMES.map(({ name, ...one }) => (
              <li key={name}>
                <button
                  type="button"
                  className={`flex h-full w-full flex-col overflow-hidden rounded-lg border text-left hover:border-blue-400 ${
                    isChosen(one) ? "ring-2 ring-blue-500" : ""
                  }`}
                  aria-pressed={isChosen(one)}
                  onClick={() => setDraft(one)}
                >
                  <span className="block w-full flex-1">
                    <ThemePiece {...one} />
                  </span>
                  <span className="block px-2 py-1">{name}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className="text-blue-600 hover:underline"
              aria-expanded={building}
              onClick={() => {
                if (!chosen)
                  setDraft({
                    main: mainOf(application.config),
                    theme: (READY_THEMES[0] as (typeof READY_THEMES)[number]).theme,
                  });
                setBuilding(!building);
              }}
            >
              {t(building ? "theme.buildClose" : "theme.build")}
            </button>
            {saved && (
              <button
                type="button"
                className="text-gray-500 hover:underline dark:text-gray-400"
                disabled={save.isPending}
                onClick={() => save.mutate(null)}
              >
                {t("theme.remove")}
              </button>
            )}
          </div>
          {building && chosen && <Builder chosen={chosen} onChange={setDraft} />}
          {draft && (
            <div className="sticky bottom-0 flex flex-wrap items-center gap-2 rounded-lg border bg-white p-2 dark:bg-gray-900">
              <span className="mr-auto text-xs text-gray-500 dark:text-gray-400">
                {t("theme.onlyYou")}
              </span>
              <button
                type="button"
                className="rounded-lg border px-3 py-1.5"
                onClick={() => setDraft(null)}
              >
                {t("theme.cancel")}
              </button>
              <button
                type="button"
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-white disabled:opacity-50"
                disabled={save.isPending}
                onClick={() => save.mutate(draft)}
              >
                {t("theme.save")}
              </button>
            </div>
          )}
          {save.isError && (
            <p role="alert" className="text-red-600">
              {save.error.message}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
