import JsBarcode from "jsbarcode";
import { useEffect, useRef } from "react";
import { defineClientPlugin } from "@simitless/plugin-sdk/client";

function Barcode({ value, height }: { value: string; height: number }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!ref.current || !value) return;
    try {
      JsBarcode(ref.current, value, {
        format: "CODE128",
        height,
        displayValue: true,
        fontSize: 10,
        margin: 2,
      });
    } catch {
      /* invalid content for the format — leave empty */
    }
  }, [value, height]);
  return <svg ref={ref} />;
}

export default defineClientPlugin({
  name: "@simitless/field-barcode",
  fieldTypes: [
    {
      kind: "barcode",
      Input: ({ value, onChange, autoFocus }) => (
        <span className="flex items-center gap-2">
          <input
            className="w-40 rounded border px-2 py-1 font-mono text-sm"
            type="text"
            autoFocus={autoFocus}
            value={typeof value === "string" ? value : ""}
            onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
          />
          {typeof value === "string" && value && <Barcode value={value} height={24} />}
        </span>
      ),
      Cell: ({ value }) =>
        typeof value === "string" && value ? <Barcode value={value} height={28} /> : <span />,
    },
  ],
});
