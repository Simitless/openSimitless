import { useState } from "react";
import {
  defineClientPlugin,
  type FieldInputProps,
  type FieldTypeClientPlugin,
} from "@simitless/plugin-sdk/client";
import { asLatLng } from "./index";

function CoordsInput({ value, onChange, autoFocus, context }: FieldInputProps) {
  const coords = asLatLng(value ?? null);
  const [query, setQuery] = useState("");
  const [candidates, setCandidates] = useState<{ lat: number; lng: number; label: string }[]>([]);
  const [searching, setSearching] = useState(false);
  const set = (part: "lat" | "lng") => (event: React.ChangeEvent<HTMLInputElement>) => {
    const parsed = event.target.valueAsNumber;
    onChange({
      lat: coords?.lat ?? 0,
      lng: coords?.lng ?? 0,
      [part]: Number.isFinite(parsed) ? parsed : 0,
    });
  };
  const search = () => {
    if (!context?.geocode || query.trim().length < 3) return;
    setSearching(true);
    void context
      .geocode(query.trim())
      .then(setCandidates)
      .catch(() => setCandidates([]))
      .finally(() => setSearching(false));
  };
  return (
    <span className="text-sm">
      <span className="flex items-center gap-1">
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
        {context?.geocode && (
          <>
            <input
              className="w-36 rounded border px-2 py-1"
              placeholder="address…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  search();
                }
              }}
            />
            <button
              className="rounded border px-2 py-1 disabled:opacity-50"
              type="button"
              disabled={searching}
              title="find coordinates for this address"
              onClick={search}
            >
              {searching ? "…" : "🔍"}
            </button>
          </>
        )}
      </span>
      {candidates.length > 0 && (
        <ul className="mt-1 max-w-md rounded border bg-white text-xs shadow">
          {candidates.map((candidate) => (
            <li key={`${candidate.lat},${candidate.lng}`}>
              <button
                className="block w-full truncate px-2 py-1 text-left hover:bg-gray-50"
                type="button"
                onClick={() => {
                  onChange({ lat: candidate.lat, lng: candidate.lng });
                  setCandidates([]);
                  setQuery("");
                }}
              >
                {candidate.label}
              </button>
            </li>
          ))}
        </ul>
      )}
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

// Legacy gps stats: fill rate + bounding box + centroid.
function GeoStats({ values, total }: { values: unknown[]; total: number }) {
  const coords = values
    .map((value) => (value ?? null) as { lat?: unknown; lng?: unknown } | null)
    .filter(
      (candidate): candidate is { lat: number; lng: number } =>
        candidate !== null &&
        typeof candidate.lat === "number" &&
        typeof candidate.lng === "number",
    );
  if (coords.length === 0) return <span className="text-xs text-gray-400">no locations</span>;
  const lats = coords.map((c) => c.lat);
  const lngs = coords.map((c) => c.lng);
  const round = (n: number) => Math.round(n * 10_000) / 10_000;
  const centerLat = round(lats.reduce((a, b) => a + b, 0) / coords.length);
  const centerLng = round(lngs.reduce((a, b) => a + b, 0) / coords.length);
  return (
    <div className="text-xs">
      <p className="tabular-nums text-gray-600">
        {coords.length}/{total} located · center {centerLat}, {centerLng}
      </p>
      <p className="tabular-nums text-gray-500">
        lat {round(Math.min(...lats))} … {round(Math.max(...lats))} · lng{" "}
        {round(Math.min(...lngs))} … {round(Math.max(...lngs))}
      </p>
    </div>
  );
}

const latlng: FieldTypeClientPlugin = {
  kind: "latlng",
  Input: CoordsInput,
  Cell: TextCell,
  Stats: GeoStats,
};
const latlngmap: FieldTypeClientPlugin = {
  kind: "latlngmap",
  Input: CoordsInput,
  Cell: MapCell,
  Stats: GeoStats,
};

export default defineClientPlugin({
  name: "@simitless/field-geo",
  fieldTypes: [latlng, latlngmap],
});
