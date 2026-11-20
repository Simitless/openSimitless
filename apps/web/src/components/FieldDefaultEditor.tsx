import { dynamicDefaultsOf, isDynamicDefault } from "@simitless/plugin-sdk";
import { type TranslationKey, useT } from "../i18n";

/**
 * What a field starts as on a new record: a value the maker types, or one
 * worked out when the record is made (packages/plugin-sdk dynamicDefaults).
 *
 * Both live in `config.defaultValue`, so this is one control with two faces
 * rather than two settings that could disagree. Kinds with nothing to work
 * out get the plain box they always had.
 */
const DYNAMIC_LABEL: Record<string, TranslationKey> = {
  today: "schema.defaultToday",
  now: "schema.defaultNow",
  yesterday: "schema.defaultYesterday",
  tomorrow: "schema.defaultTomorrow",
  current: "schema.defaultCurrentUser",
};

/**
 * What a dynamic default is called on this kind of field. The same word can
 * need different ones: "now" on a date & time is a moment, and on a period it
 * is half an hour beginning then (B104).
 */
const labelFor = (kind: string, name: string): TranslationKey =>
  kind === "startend" && name === "now"
    ? "schema.defaultHalfHour"
    : (DYNAMIC_LABEL[name] ?? "schema.defaultFixed");

/**
 * A fixed user would have to be typed as an id, which nobody can, and a fixed
 * period as two instants in braces. Those kinds get "no default" where the
 * others get "a fixed value".
 */
const TYPABLE = (kind: string) =>
  kind !== "userselect" && kind !== "userstags" && kind !== "startend";

export default function FieldDefaultEditor({
  kind,
  value,
  onChange,
}: {
  kind: string;
  value: unknown;
  onChange: (next: string | undefined) => void;
}) {
  const t = useT();
  const dynamic = dynamicDefaultsOf(kind);
  const chosen = isDynamicDefault(kind, value) ? value : "";
  const typable = TYPABLE(kind);
  const fixed = typeof value === "string" || typeof value === "number" ? String(value) : "";
  const box = (
    <input
      className="mt-0.5 w-full rounded-lg border px-3 py-1.5"
      data-testid="field-default"
      // A date's fixed default is picked, not spelled.
      type={kind === "date" ? "date" : "text"}
      // Named here rather than by a wrapping label: beside the picker it is
      // "a fixed value", alone it is the default itself.
      aria-label={t(dynamic.length > 0 ? "schema.defaultFixed" : "schema.fieldDefault")}
      value={chosen ? "" : fixed}
      onChange={(event) => onChange(event.target.value || undefined)}
    />
  );
  if (dynamic.length === 0) {
    return (
      <div className="sm:col-span-2">
        <span className="text-gray-500" aria-hidden="true">
          {t("schema.fieldDefault")}
        </span>
        {box}
      </div>
    );
  }
  return (
    <div className="sm:col-span-2">
      <label className="block">
        <span className="text-gray-500">{t("schema.fieldDefault")}</span>
        <select
          className="mt-0.5 w-full rounded-lg border px-3 py-1.5"
          data-testid="field-default-dynamic"
          value={chosen}
          onChange={(event) => onChange(event.target.value || undefined)}
        >
          <option value="">{t(typable ? "schema.defaultFixed" : "schema.defaultNone")}</option>
          {dynamic.map((name) => (
            <option key={name} value={name}>
              {t(labelFor(kind, name))}
            </option>
          ))}
        </select>
      </label>
      {typable && !chosen && box}
    </div>
  );
}
