import { getLicence, LICENCE_GROUP_LABELS, LICENCES, type LicenceGroup } from "../licences";

/** Grouped <select> over the licence catalogue. `value`/onChange use the id. */
export function LicencePicker({
  value,
  onChange,
  allowInherit = false,
  inheritLabel = "— inherit —",
  id,
}: {
  value: string | null;
  onChange: (id: string | null) => void;
  allowInherit?: boolean;
  inheritLabel?: string;
  /** Pairs this control with a `<label htmlFor>` elsewhere. */
  id?: string;
}) {
  const groups: LicenceGroup[] = ["open", "free", "custom"];
  return (
    <select
      id={id}
      className="rounded-lg border px-2 py-1 text-sm"
      value={value ?? ""}
      onChange={(event) => onChange(event.target.value || null)}
    >
      <option value="">{allowInherit ? inheritLabel : "— none —"}</option>
      {groups.map((group) => (
        <optgroup key={group} label={LICENCE_GROUP_LABELS[group]}>
          {LICENCES.filter((licence) => licence.group === group).map((licence) => (
            <option key={licence.id} value={licence.id}>
              {licence.label}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

/** Compact licence indicator: label linking to the deed, or plain text. */
export function LicenceBadge({
  id,
  className,
}: {
  id: string | null | undefined;
  className?: string;
}) {
  const licence = getLicence(id);
  if (!licence) return null;
  const base = "text-xs text-gray-500";
  return licence.url ? (
    <a
      className={`${base} hover:underline ${className ?? ""}`}
      href={licence.url}
      target="_blank"
      rel="noreferrer"
      title="Data licence"
    >
      © {licence.label}
    </a>
  ) : (
    <span className={`${base} ${className ?? ""}`} title="Data licence">
      © {licence.label}
    </span>
  );
}
