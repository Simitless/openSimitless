import JsBarcode from "jsbarcode";
import QRCode from "qrcode";
import { useEffect, useRef, useState } from "react";
import type { FieldConfig } from "@simitless/plugin-sdk";
import {
  defineClientPlugin,
  type FieldConfigEditorProps,
  useAutofocusRef,
} from "@simitless/plugin-sdk/client";

type Format = "CODE128" | "EAN13" | "QR";

function formatOf(config: FieldConfig): Format {
  const format = config.format;
  return format === "EAN13" || format === "QR" ? format : "CODE128";
}

function Barcode({ value, height, format }: { value: string; height: number; format: Format }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!value) return;
    try {
      if (format === "QR") {
        if (canvasRef.current)
          void QRCode.toCanvas(canvasRef.current, value, { width: height * 2, margin: 1 });
      } else if (svgRef.current) {
        JsBarcode(svgRef.current, value, {
          format,
          height,
          displayValue: true,
          fontSize: 10,
          margin: 2,
        });
      }
    } catch {
      /* invalid content for the format — leave empty */
    }
  }, [value, height, format]);

  return format === "QR" ? <canvas ref={canvasRef} /> : <svg ref={svgRef} />;
}

/** Camera scanning via zxing; loaded lazily so the camera stack only ships when used. */
function ScanButton({ onScan }: { onScan: (text: string) => void }) {
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const stopRef = useRef<(() => void) | null>(null);

  useEffect(() => () => stopRef.current?.(), []);

  const start = async () => {
    setError(null);
    setScanning(true);
    try {
      const { BrowserMultiFormatReader } = await import("@zxing/browser");
      const reader = new BrowserMultiFormatReader();
      const controls = await reader.decodeFromVideoDevice(
        undefined,
        videoRef.current ?? undefined,
        (result) => {
          if (result) {
            onScan(result.getText());
            controls.stop();
            stopRef.current = null;
            setScanning(false);
          }
        },
      );
      stopRef.current = () => controls.stop();
    } catch (scanError) {
      setError(scanError instanceof Error ? scanError.message : "camera unavailable");
      setScanning(false);
    }
  };

  return (
    <span className="flex items-center gap-2">
      {!scanning ? (
        <button
          type="button"
          className="rounded border px-2 py-0.5 text-sm hover:bg-gray-50"
          onClick={() => void start()}
        >
          📷 Scan
        </button>
      ) : (
        <button
          type="button"
          className="rounded border px-2 py-0.5 text-sm text-red-600"
          onClick={() => {
            stopRef.current?.();
            stopRef.current = null;
            setScanning(false);
          }}
        >
          Stop
        </button>
      )}
      {/* biome-ignore lint/a11y/useMediaCaption: live camera viewfinder (getUserMedia), not pre-recorded content — no dialogue/audio track exists to caption */}
      <video ref={videoRef} className={scanning ? "h-24 rounded border" : "hidden"} />
      {error && <span className="text-xs text-red-600 dark:text-red-400">{error}</span>}
    </span>
  );
}

export default defineClientPlugin({
  name: "@simitless/field-barcode",
  fieldTypes: [
    {
      kind: "barcode",
      ConfigEditor: ({ config, onChange }: FieldConfigEditorProps) => (
        <label className="flex items-center gap-2 text-sm">
          <span className="text-gray-500">Format</span>
          <select
            className="rounded border px-2 py-1"
            value={formatOf(config)}
            onChange={(event) => onChange({ ...config, format: event.target.value })}
          >
            <option value="CODE128">CODE128</option>
            <option value="EAN13">EAN-13</option>
            <option value="QR">QR code</option>
          </select>
        </label>
      ),
      Input: ({ value, onChange, config, autoFocus }) => (
        <span className="flex flex-wrap items-center gap-2">
          <input
            className="w-40 rounded border px-2 py-1 font-mono text-sm"
            type="text"
            ref={useAutofocusRef<HTMLInputElement>(autoFocus)}
            value={typeof value === "string" ? value : ""}
            onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
          />
          <ScanButton onScan={(text) => onChange(text)} />
          {typeof value === "string" && value && (
            <Barcode value={value} height={24} format={formatOf(config)} />
          )}
        </span>
      ),
      Cell: ({ value, config }) =>
        typeof value === "string" && value ? (
          <Barcode value={value} height={28} format={formatOf(config)} />
        ) : (
          <span />
        ),
    },
  ],
});
