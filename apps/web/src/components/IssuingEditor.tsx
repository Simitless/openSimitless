import { HelpTip } from "@simitless/plugin-sdk/client";
import type { TypeNode } from "../api";
import { useT } from "../i18n";
import { exampleNumber, type Issuing } from "../issuing";

/** B179 — the rule of a table whose records are issued. */
export default function IssuingEditor({
  fields,
  value,
  onChange,
}: {
  fields: TypeNode[];
  value: Issuing | null;
  onChange: (rule: Issuing | undefined) => void;
}) {
  const t = useT();
  const texts = fields.filter((field) => field.kind === "text");
  if (texts.length === 0) return null;
  const control = "rounded-lg border px-2 py-1";
  const set = (patch: Partial<Issuing>) => value && onChange({ ...value, ...patch });
  // Saved when the box is left, as the closed period above it is.
  const numberBox = (key: "pad" | "start", label: string, otherwise: number, max: number) => (
    <label className="flex items-center gap-1">
      {label}
      <input
        key={value?.[key]}
        type="number"
        className={`${control} w-24`}
        min={1}
        max={max}
        defaultValue={value?.[key] ?? otherwise}
        onBlur={(event) => {
          const typed = Math.trunc(Number(event.target.value));
          set({ [key]: typed >= 1 && typed <= max ? typed : otherwise });
        }}
      />
    </label>
  );
  return (
    <div className="mt-3 text-sm text-gray-500" data-testid="issuing">
      <span className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
        {t("issue.rule")}
        <HelpTip label={t("issue.ruleHelp")}>{t("issue.ruleProse")}</HelpTip>
      </span>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1">
          {t("issue.numberIn")}
          <select
            className={control}
            value={value?.numberFieldId ?? ""}
            onChange={(event) => {
              const numberFieldId = event.target.value;
              onChange(numberFieldId ? { ...value, numberFieldId } : undefined);
            }}
          >
            <option value="">{t("issue.never")}</option>
            {texts.map((field) => (
              <option key={field.id} value={field.id}>
                {field.name}
              </option>
            ))}
          </select>
        </label>
        {value && (
          <>
            <label className="flex items-center gap-1">
              {t("issue.dateIn")}
              <select
                className={control}
                value={value.dateFieldId ?? ""}
                onChange={(event) => set({ dateFieldId: event.target.value || undefined })}
              >
                <option value="">—</option>
                {fields
                  .filter((field) => field.kind === "date")
                  .map((field) => (
                    <option key={field.id} value={field.id}>
                      {field.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="flex items-center gap-1">
              {t("issue.prefix")}
              <input
                key={value.prefix}
                className={`${control} w-28`}
                maxLength={40}
                placeholder="F{year}-"
                defaultValue={value.prefix ?? ""}
                onBlur={(event) => set({ prefix: event.target.value })}
              />
            </label>
            {numberBox("pad", t("issue.digits"), 4, 12)}
            {numberBox("start", t("issue.first"), 1, 1_000_000_000)}
            <span>
              → <strong>{exampleNumber(value, new Date().getFullYear())}</strong>
            </span>
          </>
        )}
      </div>
      {value && (
        <fieldset className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
          <legend>{t("issue.open")}</legend>
          {fields
            .filter((field) => field.id !== value.numberFieldId && field.id !== value.dateFieldId)
            .map((field) => (
              <label key={field.id} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={value.open?.includes(field.id) ?? false}
                  onChange={(event) =>
                    set({
                      open: event.target.checked
                        ? [...(value.open ?? []), field.id]
                        : (value.open ?? []).filter((id) => id !== field.id),
                    })
                  }
                />
                {field.name}
              </label>
            ))}
        </fieldset>
      )}
    </div>
  );
}
