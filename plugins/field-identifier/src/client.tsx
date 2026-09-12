import type { FieldConfig } from "@simitless/plugin-sdk";
import {
  defineClientPlugin,
  type FieldConfigEditorProps,
  type FieldTypeClientPlugin,
  HelpTip,
} from "@simitless/plugin-sdk/client";
import JsBarcode from "jsbarcode";
import { useEffect, useRef } from "react";

/** B30 (legacy default barcode + opts.nobar): CODE128 of the identifier. */
function IdentifierBarcode({ value }: { value: string }) {
  const svgRef = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!svgRef.current) return;
    try {
      JsBarcode(svgRef.current, value, {
        format: "CODE128",
        height: 24,
        width: 1,
        displayValue: false,
        margin: 0,
      });
    } catch {
      /* a value CODE128 cannot encode: the text above still identifies it */
    }
  }, [value]);
  return <svg ref={svgRef} aria-hidden className="mt-0.5 block" />;
}

/**
 * B30 — identifier settings: random (default) or sequential numbering.
 *
 * Sequential mode covers legacy globalIncr/numIncr/upIncr declaratively:
 * legacy inferred "INV-0042 → INV-0043" from the previous value's shape;
 * here the maker states prefix + padding + start, and the server allocates
 * from an atomic counter (so no duplicate numbers under concurrency, and
 * deleting the highest record never re-issues its number).
 */
function SettingsEditor({ config, onChange }: FieldConfigEditorProps) {
  const c = config as FieldConfig;
  const prefix = typeof c.prefix === "string" ? String(c.prefix) : "";
  const sequence = c.sequence === true;
  const start = typeof c.start === "number" ? c.start : "";
  const pad = typeof c.pad === "number" ? c.pad : "";
  const set = (patch: Record<string, unknown>) => {
    const next: Record<string, unknown> = { ...config, ...patch };
    // Absent keys rather than stored falsy noise.
    for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key];
    onChange(next);
  };
  const preview = sequence
    ? `${prefix}${String(typeof c.start === "number" ? c.start : 1).padStart(
        typeof c.pad === "number" ? Math.max(0, Math.trunc(c.pad)) : 0,
        "0",
      )}`
    : null;
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <label className="flex items-center gap-1">
        <span className="text-gray-500">Prefix</span>
        <input
          className="w-24 rounded border px-2 py-0.5"
          type="text"
          placeholder="e.g. INV-"
          value={prefix}
          onChange={(event) => set({ prefix: event.target.value || undefined })}
        />
      </label>
      <span className="flex items-center gap-1">
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={c.barcode === true}
            onChange={(event) => set({ barcode: event.target.checked || undefined })}
          />
          barcode
        </label>
        <HelpTip label="Help about barcode">Render a CODE128 barcode under the value.</HelpTip>
      </span>
      <span className="flex items-center gap-1">
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            data-testid="identifier-sequence"
            checked={sequence}
            onChange={(event) => set({ sequence: event.target.checked || undefined })}
          />
          sequential
        </label>
        <HelpTip label="Help about sequential numbering">
          Number records 1, 2, 3… in creation order instead of generating a random code — for
          invoice numbers, membership ids and other accounting-style identifiers. Allocated when the
          record is saved.
        </HelpTip>
      </span>
      {sequence && (
        <>
          <label className="flex items-center gap-1">
            <span className="text-gray-500">Start at</span>
            <input
              className="w-20 rounded border px-2 py-0.5 text-right"
              type="number"
              min={0}
              placeholder="1"
              value={start}
              onChange={(event) =>
                set({
                  start: Number.isFinite(event.target.valueAsNumber)
                    ? event.target.valueAsNumber
                    : undefined,
                })
              }
            />
          </label>
          <span className="flex items-center gap-1">
            <label className="flex items-center gap-1">
              <span className="text-gray-500">Digits</span>
              <input
                className="w-16 rounded border px-2 py-0.5 text-right"
                type="number"
                min={0}
                max={30}
                placeholder="0"
                value={pad}
                onChange={(event) =>
                  set({
                    pad: Number.isFinite(event.target.valueAsNumber)
                      ? event.target.valueAsNumber
                      : undefined,
                  })
                }
              />
            </label>
            <HelpTip label="Help about digits">
              Zero-pad the number to this many digits: 4 → 0001, 0002…
            </HelpTip>
          </span>
          <span className="flex items-center gap-1">
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={c.perParent === true}
                onChange={(event) => set({ perParent: event.target.checked || undefined })}
              />
              per parent
            </label>
            <HelpTip label="Help about per-parent numbering">
              Each parent record numbers its own sub-records from 1, instead of one series for the
              whole table. Only meaningful on a sub-table.
            </HelpTip>
          </span>
          {preview !== null && (
            <span className="flex items-center gap-1">
              <span className="font-mono text-xs text-gray-500 dark:text-gray-400">
                → {preview}
              </span>
              <HelpTip label="Help about the preview">
                The first value this field will hand out.
              </HelpTip>
            </span>
          )}
        </>
      )}
    </div>
  );
}

function identifierKind(kind: string): FieldTypeClientPlugin {
  return {
    kind,
    ConfigEditor: SettingsEditor,
    Input: ({ value, onChange }) => (
      <input
        className="w-40 rounded border px-2 py-1 font-mono text-sm"
        type="text"
        placeholder="(auto-generated)"
        value={typeof value === "string" ? value : ""}
        onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
      />
    ),
    Cell: ({ value, config }) =>
      typeof value === "string" && value !== "" ? (
        <span className="inline-block">
          <span className="font-mono text-sm text-gray-600">{value}</span>
          {config.barcode === true && <IdentifierBarcode value={value} />}
        </span>
      ) : (
        <span />
      ),
  };
}

export default defineClientPlugin({
  name: "@simitless/field-identifier",
  fieldTypes: [identifierKind("identicode"), identifierKind("identitext")],
});
