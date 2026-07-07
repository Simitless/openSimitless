import {
  defineClientPlugin,
  type FieldInputProps,
  type FieldTypeClientPlugin,
} from "@simitless/plugin-sdk/client";
import { asLatLng } from "./index";

function CoordsInput({ value, onChange, autoFocus }: FieldInputProps) {
  const coords = asLatLng(value ?? null);
  const set = (part: "lat" | "lng") => (event: React.ChangeEvent<HTMLInputElement>) => {
    const parsed = event.target.valueAsNumber;
    onChange({
      lat: coords?.lat ?? 0,
      lng: coords?.lng ?? 0,
      [part]: Number.isFinite(parsed) ? parsed : 0,
    });
  };
  return (
    <span className="flex items-center gap-1 text-sm">
      <input
        className="w-24 rounded border px-2 py-1 text-right"
        type="number"
        step="any"
        placeholder="lat"
        autoFocus={autoFocus}
        value={coords?.lat ?? ""}
        onChange={set("lat")}
      />
      ,
      <input
        className="w-24 rounded border px-2 py-1 text-right"
        type="number"
        step="any"
        placeholder="lng"
        value={coords?.lng ?? ""}
        onChange={set("lng")}
      />
    </span>
  );
}

function TextCell({ value }: { value: unknown }) {
  const coords = asLatLng((value ?? null) as never);
  return (
    <span className="tabular-nums text-sm">
      {coords ? `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}` : ""}
    </span>
  );
}

/** OSM embed preview; interactive Leaflet editing is a later enhancement. */
function MapCell({ value }: { value: unknown }) {
  const coords = asLatLng((value ?? null) as never);
  if (!coords) return <span />;
  const delta = 0.005;
  const bbox = [
    coords.lng - delta,
    coords.lat - delta,
    coords.lng + delta,
    coords.lat + delta,
  ].join(",");
  return (
    <a
      href={`https://www.openstreetmap.org/?mlat=${coords.lat}&mlon=${coords.lng}#map=15/${coords.lat}/${coords.lng}`}
      target="_blank"
      rel="noreferrer"
      className="block"
      title={`${coords.lat}, ${coords.lng}`}
    >
      <iframe
        className="pointer-events-none h-24 w-40 rounded border"
        loading="lazy"
        src={`https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${coords.lat},${coords.lng}`}
        title="map"
      />
    </a>
  );
}

const latlng: FieldTypeClientPlugin = { kind: "latlng", Input: CoordsInput, Cell: TextCell };
const latlngmap: FieldTypeClientPlugin = { kind: "latlngmap", Input: CoordsInput, Cell: MapCell };

export default defineClientPlugin({
  name: "@simitless/field-geo",
  fieldTypes: [latlng, latlngmap],
});
